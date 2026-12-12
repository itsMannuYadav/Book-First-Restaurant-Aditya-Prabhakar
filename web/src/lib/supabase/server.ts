import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  readServiceRoleKey,
} from "@/lib/supabase/env";

export { isServerConfigured } from "@/lib/supabase/env";

let serviceClient: SupabaseClient | null = null;

/**
 * Service-role client for API routes. Bypasses row level security — only use
 * it after the route has checked who is calling.
 */
export function getServiceClient(): SupabaseClient {
  if (serviceClient) return serviceClient;
  const key = readServiceRoleKey();
  if (!SUPABASE_URL || !key) {
    throw new Error(
      "Supabase server access is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  serviceClient = createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return serviceClient;
}

/** Verifies a user's access token with Supabase Auth and returns the user. */
export async function verifyAccessToken(token: string): Promise<User> {
  const client = SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : getServiceClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    throw new Error(error?.message || "Invalid or expired auth token.");
  }
  return data.user;
}

/** Bearer token from an Authorization header, or null. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() || null;
}
