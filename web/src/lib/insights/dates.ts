/** IST calendar day (YYYY-MM-DD) — matches how Indian owners think of "today". */
export function istDay(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** The last `count` IST days, oldest first, ending today. */
export function lastIstDays(count: number, now: Date = new Date()): string[] {
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    days.push(istDay(new Date(now.getTime() - i * 24 * 60 * 60 * 1000)));
  }
  return days;
}
