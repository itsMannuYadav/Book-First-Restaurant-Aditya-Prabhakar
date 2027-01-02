/** The number this guest gave for bills, kept only in their own browser for next time. */
const KEY = "bf_guest_phone";

export function loadGuestPhone(): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(KEY) ?? "").slice(0, 20);
  } catch {
    return "";
  }
}

/** Empty forgets it. */
export function saveGuestPhone(phone: string): void {
  try {
    if (phone) localStorage.setItem(KEY, phone);
    else localStorage.removeItem(KEY);
  } catch {
    // private mode / quota
  }
}
