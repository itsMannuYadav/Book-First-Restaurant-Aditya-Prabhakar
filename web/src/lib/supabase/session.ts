/**
 * Keeps the server-readable session cookie in step with the client auth state,
 * so `proxy.ts` can do optimistic module redirects. Best-effort: failures are
 * swallowed because the client `ModuleGuard` + database policies are the real
 * enforcement.
 */
export async function syncSessionCookie(accessToken: string): Promise<void> {
  try {
    await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken }),
      keepalive: true,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // ignore — optimistic layer only
  }
}

export async function clearSessionCookie(): Promise<void> {
  try {
    await fetch("/api/auth/session", { method: "DELETE", keepalive: true, signal: AbortSignal.timeout(4_000) });
  } catch {
    // ignore
  }
}
