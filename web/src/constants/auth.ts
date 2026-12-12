/** Session hint cookie. Read by `proxy.ts` (edge) and set by /api/auth/session. */
export const SESSION_COOKIE = "__session";

/** The hint cookie lives 14 days; it's refreshed on every token refresh. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;
