/** "3 Jan", or "3 Jan 2028" when the year isn't obvious. */
export const formatDate = (iso: string, withYear = false): string =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) }).format(new Date(iso));
