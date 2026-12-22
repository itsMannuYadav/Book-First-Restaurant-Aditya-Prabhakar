/** Food apps whose orders staff can key in. A connected partner may send others. */
export const APP_CHANNELS = ["zomato", "swiggy"] as const;
export type AppChannel = (typeof APP_CHANNELS)[number];

const NAMES: Record<string, string> = { zomato: "Zomato", swiggy: "Swiggy" };

/** "zomato" → "Zomato"; an app we don't know yet still reads well. */
export function channelName(channel: string): string {
  return NAMES[channel] ?? channel.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** What everyone calls the order: the app and the end of its number, as riders say it. */
export function channelLabel(channel: string, ref: string): string {
  return `${channelName(channel)} ${ref.replace(/\s/g, "").slice(-4)}`.trim();
}

/** The same order: one of the two may be only the end of the number. */
export function sameRef(a: string, b: string): boolean {
  const [x, y] = [a, b].map((ref) => ref.replace(/\s/g, "").toUpperCase());
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.endsWith(y) || y.endsWith(x)));
}
