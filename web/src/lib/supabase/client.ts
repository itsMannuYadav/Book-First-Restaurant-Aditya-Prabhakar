import { createClient, isAuthRetryableFetchError, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

export { isSupabaseConfigured } from "@/lib/supabase/env";

let browserClient: SupabaseClient | null = null;

const LIMIT_MS = 30_000;

/**
 * A signed-in owner whose token can't be renewed right now would be asked for
 * as a stranger, and a stranger's answer is an empty list: no restaurant, no
 * orders. Failing says what really happened, and can be tried again.
 * Guest menus are public, so those may still be read.
 */
export function asksAsStranger(url: string, headers: Headers, signedIn: boolean, pathname: string): boolean {
  if (!signedIn || pathname.startsWith("/m/") || !url.includes("/rest/v1/")) return false;
  const bearer = headers.get("Authorization");
  return !bearer || bearer === `Bearer ${SUPABASE_ANON_KEY}`;
}

/** Requests lost on dead Wi-Fi end by themselves. Uploads may take their time. */
function fetchWithLimit(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (asksAsStranger(url, new Headers(init?.headers), storedSessionUser() !== null, window.location.pathname)) {
    return Promise.reject(new TypeError("Failed to fetch"));
  }
  if (init?.signal || url.includes("/storage/")) return fetch(input, init);
  return fetch(input, { ...init, signal: AbortSignal.timeout(LIMIT_MS) });
}

/** Browser Supabase client (keeps the session in localStorage). Null until configured. */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (browserClient) return browserClient;
  browserClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Implicit flow: email-confirmation links work even when opened on a
      // different device/browser than the one used to sign up.
      flowType: "implicit",
    },
    global: { fetch: fetchWithLimit },
  });
  return browserClient;
}

/**
 * Current access token, or null when signed out. Throws when the token ran out
 * and can't be renewed for lack of internet: that is not the same as signed out.
 */
export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) throw error;
  return data.session?.access_token ?? null;
}

/**
 * The person signed in on this device according to its own storage. Supabase
 * reports "signed out" when a token ran out while offline, but keeps the
 * session here until the server really refuses it.
 */
export function storedSessionUser(): User | null {
  try {
    const key = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
    const session = JSON.parse(window.localStorage.getItem(key) ?? "null") as Partial<Session> | null;
    return session?.refresh_token && session.user?.id ? session.user : null;
  } catch {
    return null;
  }
}
