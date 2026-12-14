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
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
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
  /** Owner module access (defaults to `core` until the profile loads). */
  modules: OwnerModules;
  hasModule: (key: ModuleKey) => boolean;
  /** Route this owner should land on ( `/billing` for billing-only ). */
  homePath: string;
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
  const configured = isSupabaseConfigured();
  const lastToken = useRef<string | null>(null);

  const loadProfile = useCallback(async (uid: string, isStaffLogin: boolean) => {
    try {
      if (isStaffLogin) {
        // Staff never get an owner workspace.
        const session = await getStaffSession(uid);
        setStaff(session);
        setProfile(session ? staffProfile(session) : null);
        return;
      }
      setStaff(null);
      let next = await getUserProfile(uid);
      // First visit after Google sign-in or email confirmation: no profile
      // yet, so set up the workspace on the server.
      if (!next) next = await ensureWorkspace(uid);
      setProfile(next);
    } catch {
      setProfile(null);
      setStaff(null);
    } finally {
      setProfileFor(uid);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    await loadProfile(user.uid, user.staff);
  }, [user, loadProfile]);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      queueMicrotask(() => setSessionLoading(false));
      return;
    }

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ? toAppUser(session.user) : null;
      setUser((prev) => (sameUser(prev, next) ? prev : next));
      setSessionLoading(false);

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

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      queueMicrotask(() => {
        setProfile(null);
        setStaff(null);
        setProfileFor(null);
      });
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the profile when the signed-in user changes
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
    await signOutOwner();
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
