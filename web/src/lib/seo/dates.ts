/** "2027-01-01" as "1 January 2027", the same on the server and in the browser. */
export function longDate(day: string, locale = "en-IN"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}
