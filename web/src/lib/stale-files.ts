/** After a new release, a page left open asks for files that are gone. */
export function isStaleFiles(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /ChunkLoadError|Loading (CSS )?chunk|Failed to load chunk|dynamically imported module|Importing a module script failed/i.test(text);
}

const KEY = "mymenu:reloaded";

/** Loads the new release. At most once a minute, so it can never go round and round. */
export function reloadForNewFiles(error: unknown): boolean {
  if (!isStaleFiles(error)) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Without storage we can't tell whether we already tried.
    return false;
  }
  window.location.reload();
  return true;
}
