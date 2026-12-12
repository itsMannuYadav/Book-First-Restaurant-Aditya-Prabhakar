/**
 * WhatsApp click-to-chat (wa.me). Numbers are stored as digits with the
 * country code, e.g. "919876543210". No API account is needed: the link
 * opens a chat with the restaurant in the guest's own WhatsApp.
 */

/** Default country code when an owner types a bare 10-digit Indian number. */
const DEFAULT_COUNTRY_CODE = "91";

/** Digits-only E.164 number, or null if it can't be a WhatsApp number. */
export function normalizeWhatsApp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/[^\d]/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  // 0-prefixed local number (098765 43210) → drop the trunk 0.
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10 && !trimmed.startsWith("+")) {
    digits = DEFAULT_COUNTRY_CODE + digits;
  }
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

/** "+91 98765 43210" for Indian numbers, "+<digits>" otherwise. */
export function formatWhatsApp(digits: string): string {
  if (digits.startsWith("91") && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

export function whatsappLink(digits: string, message?: string): string {
  const text = message?.trim();
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
