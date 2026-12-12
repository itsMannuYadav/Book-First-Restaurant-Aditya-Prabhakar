/**
 * Google review links. Owners paste whatever Google gives them ("Ask for
 * reviews" short link, a Maps link, or a Place ID); we accept only Google
 * hosts so a menu can never send guests somewhere else.
 *
 * Every guest is offered the same plain link. Asking only happy guests
 * ("review gating") breaks Google's review policy, so we never filter.
 */

export const MAX_REVIEW_URL = 500;

const PLACE_ID = /^ChIJ[A-Za-z0-9_-]{10,}$/;

function isGoogleHost(host: string, path: string): boolean {
  if (host === "g.page" || host === "maps.app.goo.gl") return true;
  if (host === "goo.gl") return path.startsWith("/maps");
  if (host === "search.google.com") return path.startsWith("/local/");
  // google.com / google.co.in / … — Maps paths only.
  if (/^(www\.)?google\.[a-z.]{2,6}$/.test(host)) return path.startsWith("/maps");
  return false;
}

/** Canonical https URL for a Google review link, or null if it isn't one. */
export function parseGoogleReviewUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > MAX_REVIEW_URL) return null;

  if (PLACE_ID.test(text)) {
    return `https://search.google.com/local/writereview?placeid=${text}`;
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!isGoogleHost(host, url.pathname)) return null;
  url.protocol = "https:";
  url.hash = "";
  return url.toString();
}
