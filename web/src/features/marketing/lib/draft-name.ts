/** Carries the restaurant name typed on the landing page to the sign-up form. */
const KEY = "df:draft-restaurant-name";

export function saveDraftName(name: string): void {
  try {
    if (name.trim()) window.sessionStorage.setItem(KEY, name.trim());
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Storage blocked: they type it again.
  }
}

export function readDraftName(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
