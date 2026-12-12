/**
 * Supabase settings. NEXT_PUBLIC_* values are inlined into the browser bundle,
 * so they must be read with literal `process.env.X` expressions.
 *
 *   NEXT_PUBLIC_SUPABASE_URL       — Project Settings → API → Project URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY  — Project Settings → API → anon / publishable key
 *   SUPABASE_SERVICE_ROLE_KEY      — Project Settings → API → service_role / secret key
 *                                    (server only — never prefix with NEXT_PUBLIC_)
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

/** Public bucket that holds restaurant logos (created by the SQL migration). */
export const STORAGE_BUCKET = "restaurant-assets";

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** Server-only: service-role key used by API routes (orders, admin, billing). */
export function readServiceRoleKey(): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return key ? key : null;
}

/** True when API routes can talk to the database with full rights. */
export function isServerConfigured(): boolean {
  return isSupabaseConfigured() && readServiceRoleKey() !== null;
}

export function serverEnvDiagnostics() {
  return {
    hasSupabaseUrl: Boolean(SUPABASE_URL),
    hasAnonKey: Boolean(SUPABASE_ANON_KEY),
    hasServiceRoleKey: readServiceRoleKey() !== null,
    hasAdminEmails: Boolean(
      process.env.ADMIN_EMAILS?.trim() ||
        process.env.NEXT_PUBLIC_ADMIN_EMAILS?.trim(),
    ),
    serverConfigured: isServerConfigured(),
    nodeEnv: process.env.NODE_ENV ?? null,
  };
}
