import type { User } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/admin/emails";
import { requireSupabase } from "@/lib/supabase/require";
import { getAccessToken } from "@/lib/supabase/client";
import type { SignupInput, LoginInput } from "@/lib/validators/forms";
import type { UserProfile } from "@/types";

/** The slice of the signed-in user the app uses. */
export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** Signed in with a staff PIN (set by the server, users can't change it). */
  staff: boolean;
  /** How the account signs in: "email" (password), "google", … */
  provider: string | null;
}

export function toAppUser(user: User): AppUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name = [meta.restaurant_name, meta.full_name, meta.name].find(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );
  const app = (user.app_metadata ?? {}) as Record<string, unknown>;
  const staff = app.staff === true;
  return {
    uid: user.id,
    // Staff logins use a made-up address; never show it.
    email: staff ? null : (user.email ?? null),
    displayName: name?.trim() ?? null,
    staff,
    provider: typeof app.provider === "string" ? app.provider : null,
  };
}

let inflight: { uid: string; promise: Promise<UserProfile | null> } | null = null;

/**
 * Creates (or refreshes) the caller's profile + restaurant on the server.
 * Single-flight per user so a sign-in and the dashboard mounting at the same
 * moment can't create two restaurants.
 */
export async function ensureWorkspace(
  uid: string,
  restaurantName?: string,
): Promise<UserProfile | null> {
  if (inflight?.uid === uid) return inflight.promise;
  const promise = (async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("You must be signed in.");
    const response = await fetch("/api/auth/bootstrap", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(restaurantName ? { restaurantName } : {}),
      signal: AbortSignal.timeout(25_000),
    });
    const json = (await response.json().catch(() => ({}))) as {
      profile?: UserProfile;
      message?: string;
    };
    if (!response.ok) {
      throw new Error(
        json.message ?? `Could not set up your workspace (${response.status}).`,
      );
    }
    return json.profile ?? null;
  })();
  inflight = { uid, promise };
  try {
    return await promise;
  } finally {
    if (inflight?.promise === promise) inflight = null;
  }
}

/** They are signed in either way, and the dashboard tries again by itself. */
const laterInDashboard = (err: unknown) => console.warn("[workspace]", err);

export type SignUpResult = { needsEmailConfirmation: boolean };

export async function signUpOwner(input: SignupInput): Promise<SignUpResult> {
  const supabase = requireSupabase();

  if (isAdminEmail(input.email)) {
    throw new Error(
      "This email is reserved for the team console. Sign in instead of creating an owner account.",
    );
  }

  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { restaurant_name: input.restaurantName },
      emailRedirectTo: `${window.location.origin}/dashboard`,
    },
  });
  if (error) throw error;

  // Email confirmation is on: the workspace is created on first sign-in.
  if (!data.session || !data.user) return { needsEmailConfirmation: true };

  await ensureWorkspace(data.user.id, input.restaurantName).catch(laterInDashboard);
  return { needsEmailConfirmation: false };
}

export async function signInOwner(input: LoginInput): Promise<AppUser> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) throw error;
  await ensureWorkspace(data.user.id).catch(laterInDashboard);
  return toAppUser(data.user);
}

/**
 * Redirects to Google. After Google, Supabase sends the browser back to
 * /dashboard, where the auth provider finishes setting up the workspace.
 */
export async function signInWithGoogle(): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/dashboard`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
}

export async function signOutOwner(): Promise<void> {
  const supabase = requireSupabase();
  // Only here: the kitchen tablet and the counter stay signed in.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
}

/** Emails a link that signs the owner in, where they choose a new password. */
export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/dashboard` });
  if (error) throw error;
}

/** Sets a new password for the signed-in (email) account. */
export async function changeOwnerPassword(password: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
