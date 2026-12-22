const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** The calendar day in India, "2026-12-24", whatever clock the device uses. */
export function istDay(when: string | Date): string {
  return IST.format(new Date(when));
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** First moment of the first day, and of the day after the last. */
export function istBounds(from: string, to: string): { start: string; end: string } {
  const at = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
  return { start: at(from), end: at(addDays(to, 1)) };
}

export function istHour(iso: string): number {
  return (new Date(iso).getUTCHours() * 60 + new Date(iso).getUTCMinutes() + 330) / 60 % 24 | 0;
}
