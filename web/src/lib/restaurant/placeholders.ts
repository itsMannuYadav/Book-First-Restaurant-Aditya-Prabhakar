/**
 * Sample text that earlier versions saved into every new restaurant. It was
 * never the owner's real data, so reading it back as empty keeps it off guest
 * menus, link previews and the setup checklist. The next save clears it.
 */
const LEGACY_PLACEHOLDERS = new Set([
  "Fresh flavors · Warm hospitality · Made with care",
  "Welcome to our kitchen. Update this text with your story, specialties, and what guests should try first.",
  "Add your street address here",
  "+91 98765 43210",
]);

/** Trimmed owner text, or undefined when blank or a leftover sample value. */
export function ownerText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!text || LEGACY_PLACEHOLDERS.has(text)) return undefined;
  return text;
}
