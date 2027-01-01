/** A full web address from what someone pasted, or "" when it isn't one. */
export function menuLink(text: string): string {
  const typed = text.trim();
  if (!typed || /\s/.test(typed)) return "";
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    return /^https?:$/.test(url.protocol) && /^[^.]+(\.[^.]+)+$/.test(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}
