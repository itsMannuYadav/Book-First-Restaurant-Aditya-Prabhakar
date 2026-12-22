/** Where our own dish photos live (public/dishes). */
export const LIBRARY_PREFIX = "/dishes/";

/** True for photos from our library, false for the owner's own uploads. */
export function isLibraryPhoto(url: string | null | undefined): boolean {
  return Boolean(url?.startsWith(LIBRARY_PREFIX));
}

/**
 * Stored photo links may only be https or our own library. Anything else
 * (javascript:, data:, http:) is dropped before it reaches a page.
 */
export function safeImageUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (!url || url.length > 2048) return undefined;
  if (/^\/dishes\/[a-z0-9-]+\.webp$/.test(url)) return url;
  try {
    return new URL(url).protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}
