"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isAdminEmail } from "@/lib/admin/emails";
import { getSupabase, isSupabaseConfigured, storedSessionUser } from "@/lib/supabase/client";
import { loadWithCopy } from "@/lib/offline/cached";
import { isOnline } from "@/lib/offline/connection";
import { kvForget } from "@/lib/offline/db";
import { useRetry } from "@/lib/hooks/use-retry";
import {
  ensureWorkspace,
  signInOwner,
  signInWithGoogle,
  signOutOwner,
  signUpOwner,
  toAppUser,
  type AppUser,
  type SignUpResult,
} from "@/lib/supabase/auth";
import { clearSessionCookie, syncSessionCookie } from "@/lib/supabase/session";
import { getUserProfile } from "@/lib/supabase/users";
import { DEFAULT_MODULES, moduleHome } from "@/constants/modules";
import { staffHome } from "@/constants/staff";
import { getStaffSession, type StaffSession } from "@/lib/supabase/staff";
import type { LoginInput, SignupInput } from "@/lib/validators/forms";
import type { ModuleKey, OwnerModules, UserProfile } from "@/types";

type AuthContextValue = {
  user: AppUser | null;
  profile: UserProfile | null;
  /** True until the session and (for a signed-in user) the profile are known. */
  loading: boolean;
  configured: boolean;
  isAdmin: boolean;
  /** Signed in with a staff PIN rather than as the owner. */
  isStaff: boolean;
  staff: StaffSession | null;
  /** The profile couldn't be loaded; it is being tried again. */
  profileFailed: boolean;
  /** Owner module access (defaults to `core` until the profile loads). */
  modules: OwnerModules;
  hasModule: (key: ModuleKey) => boolean;
  /** Route this owner should land on ( `/billing` for billing-only ). */
  homePath: string;
  /** Came from the "forgot password" email and still has to choose a new one. */
  recovering: boolean;
  recovered: () => void;
  refreshProfile: () => Promise<void>;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: SignupInput) => Promise<SignUpResult>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

/** Staff have no users row; give the dashboard the profile shape it expects. */
function staffProfile(session: StaffSession): UserProfile {
  return {
    uid: session.uid,
    email: "",
    displayName: session.name,
    role: "staff",
    accountStatus: session.active ? "active" : "suspended",
    suspendReason: session.active ? undefined : "Your staff login was switched off by the owner.",
    modules: session.modules,
    modulePreset: "custom",
    addOns: {},
    createdAt: "",
    updatedAt: "",
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sameUser(a: AppUser | null, b: AppUser | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.uid === b.uid && a.email === b.email && a.displayName === b.displayName && a.staff === b.staff && a.provider === b.provider;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [staff, setStaff] = useState<StaffSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  /** uid whose profile has been resolved (loaded, created, or failed). */
  const [profileFor, setProfileFor] = useState<string | null>(null);
  /** uid whose profile couldn't be loaded at all. */
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const recovered = useCallback(() => setRecovering(false), []);
  const configured = isSupabaseConfigured();
  const lastToken = useRef<string | null>(null);
  /** So a slow answer never lands on the next person's screen. */
  const currentUid = useRef<string | null>(null);

  const loadProfile = useCallback(async (uid: string, isStaffLogin: boolean, freshOnly = false) => {
    try {
      await loadWithCopy(
        `me:${uid}`,
        async (): Promise<{ profile: UserProfile | null; staff: StaffSession | null }> => {
          if (isStaffLogin) {
            // Staff never get an owner workspace.
            const session = await getStaffSession(uid);
            return { staff: session, profile: session ? staffProfile(session) : null };
          }
          // First visit after Google sign-in or email confirmation: no profile
          // yet, so set up the workspace on the server.
          const own = await getUserProfile(uid);
          if (!own) return { staff: null, profile: await ensureWorkspace(uid) };
          // Signed up while new accounts still waited for our approval.
          if (own.accountStatus === "pending") return { staff: null, profile: (await ensureWorkspace(uid).catch(() => null)) ?? own };
          return { staff: null, profile: own };
        },
        (next) => {
          setStaff(next.staff);
          setProfile(next.profile);
          setFailedFor(null);
        },
        { stale: () => currentUid.current !== uid, freshOnly },
      );
    } catch {
      // A failed refresh leaves what is already on screen.
      if (freshOnly || currentUid.current !== uid) return;
      setProfile(null);
      setStaff(null);
      setFailedFor(uid);
    } finally {
      setProfileFor(uid);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    await loadProfile(user.uid, user.staff, true);
  }, [user, loadProfile]);

  const profileFailed = user !== null && failedFor === user.uid;
  useRetry(profileFailed, refreshProfile);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setSessionLoading(false));
      return;
    }

    const show = (next: AppUser | null) => {
      setUser((prev) => (sameUser(prev, next) ? prev : next));
      setSessionLoading(false);
    };
    // Renewing an old token without internet takes Supabase half a minute.
    const offlineStart = window.setTimeout(
      () => {
        const stored = storedSessionUser();
        if (stored) show(toAppUser(stored));
      },
      navigator.onLine && isOnline() ? 3_000 : 0,
    );

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      window.clearTimeout(offlineStart);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
      // Not signed out, only unable to renew the token right now.
      const stored = !session && event !== "SIGNED_OUT" ? storedSessionUser() : null;
      if (stored) {
        show(toAppUser(stored));
        return;
      }
      show(session?.user ? toAppUser(session.user) : null);

      // Keep the server-readable session cookie in step for `proxy.ts`.
      // (Plain fetch, not a Supabase call — safe inside this callback.)
      const token = session?.access_token ?? null;
      if (token && token !== lastToken.current) {
        lastToken.current = token;
        void syncSessionCookie(token);
      } else if (!token && lastToken.current !== null) {
        lastToken.current = null;
        void clearSessionCookie();
      }
    });

    return () => {
      window.clearTimeout(offlineStart);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    currentUid.current = user?.uid ?? null;
    if (!user) {
      queueMicrotask(() => {
        setProfile(null);
        setStaff(null);
        setProfileFor(null);
        setFailedFor(null);
      });
      return;
    }
    void loadProfile(user.uid, user.staff);
  }, [user, loadProfile]);

  const signIn = useCallback(async (input: LoginInput) => {
    await signInOwner(input);
  }, []);

  const signUp = useCallback(async (input: SignupInput) => {
    return signUpOwner(input);
  }, []);

  const signInGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    const uid = currentUid.current;
    await signOutOwner();
    if (uid) await kvForget(uid);
    setProfile(null);
    setStaff(null);
  }, []);

  const loading =
    sessionLoading || (user !== null && profileFor !== user.uid);

  const isAdmin =
    Boolean(profile?.role === "admin") || isAdminEmail(user?.email);

  const modules = profile?.modules ?? DEFAULT_MODULES;
  const hasModule = useCallback(
    (key: ModuleKey) => modules[key] === true,
    [modules],
  );
  const isStaff = staff !== null;
  const homePath = useMemo(
    () => (staff ? staffHome(staff.role, modules) : moduleHome(modules)),
    [staff, modules],
  );

  const value = useMemo(
    () => ({
      user,
      profile,
      loading,
      configured,
      isAdmin,
      isStaff,
      staff,
      profileFailed,
      recovering,
      recovered,
      modules,
      hasModule,
      homePath,
      refreshProfile,
      signIn,
      signUp,
      signInGoogle,
      signOut,
    }),
    [
      user,
      profile,
      loading,
      configured,
      isAdmin,
      isStaff,
      staff,
      profileFailed,
      recovering,
      recovered,
      modules,
      hasModule,
      homePath,
      refreshProfile,
      signIn,
      signUp,
      signInGoogle,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
