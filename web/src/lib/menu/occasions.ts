/**
 * Festival and season looks. Nobody picks these: the guest menu puts one on
 * by itself a few days before a festival and takes it off afterwards.
 *
 * Dates are IST calendar days. Festivals that follow the moon are listed by
 * year from Drik Panchang (New Delhi). Add the next years to MOVING before
 * the list runs out (a test fails when under a year is left).
 */

export type AutoThemes = "all" | "festivals" | "off";
export const AUTO_THEMES: AutoThemes[] = ["all", "festivals", "off"];

export type SeasonId = "winter" | "spring" | "summer" | "rainy" | "autumn";

export type OccasionId =
  | "newyear"
  | "harvest"
  | "republic"
  | "valentine"
  | "holi"
  | "eid"
  | "bakrid"
  | "independence"
  | "rakhi"
  | "janmashtami"
  | "ganesh"
  | "onam"
  | "navratri"
  | "dussehra"
  | "diwali"
  | "christmas";

type Occasion = {
  id: OccasionId;
  /** Shown to owners. */
  name: string;
  /** Days before and after the main day. */
  before: number;
  after: number;
  greeting: { en: string; hi: string };
};

export const OCCASIONS: Record<OccasionId, Occasion> = {
  newyear: { id: "newyear", name: "New Year", before: 3, after: 1, greeting: { en: "Happy New Year", hi: "नया साल मुबारक" } },
  harvest: { id: "harvest", name: "Sankranti, Pongal & Lohri", before: 2, after: 1, greeting: { en: "Happy Makar Sankranti", hi: "मकर संक्रांति की शुभकामनाएँ" } },
  republic: { id: "republic", name: "Republic Day", before: 2, after: 0, greeting: { en: "Happy Republic Day", hi: "गणतंत्र दिवस की शुभकामनाएँ" } },
  valentine: { id: "valentine", name: "Valentine’s Day", before: 2, after: 0, greeting: { en: "Happy Valentine’s Day", hi: "हैप्पी वैलेंटाइन डे" } },
  holi: { id: "holi", name: "Holi", before: 3, after: 1, greeting: { en: "Happy Holi", hi: "होली की शुभकामनाएँ" } },
  eid: { id: "eid", name: "Eid al-Fitr", before: 2, after: 1, greeting: { en: "Eid Mubarak", hi: "ईद मुबारक" } },
  bakrid: { id: "bakrid", name: "Eid al-Adha", before: 2, after: 1, greeting: { en: "Eid Mubarak", hi: "ईद मुबारक" } },
  independence: { id: "independence", name: "Independence Day", before: 2, after: 0, greeting: { en: "Happy Independence Day", hi: "स्वतंत्रता दिवस की शुभकामनाएँ" } },
  rakhi: { id: "rakhi", name: "Raksha Bandhan", before: 2, after: 0, greeting: { en: "Happy Raksha Bandhan", hi: "रक्षाबंधन की शुभकामनाएँ" } },
  janmashtami: { id: "janmashtami", name: "Janmashtami", before: 2, after: 0, greeting: { en: "Happy Janmashtami", hi: "जन्माष्टमी की शुभकामनाएँ" } },
  ganesh: { id: "ganesh", name: "Ganesh Chaturthi", before: 3, after: 2, greeting: { en: "Happy Ganesh Chaturthi", hi: "गणेश चतुर्थी की शुभकामनाएँ" } },
  onam: { id: "onam", name: "Onam (Kerala)", before: 3, after: 1, greeting: { en: "Happy Onam", hi: "ओणम की शुभकामनाएँ" } },
  navratri: { id: "navratri", name: "Navratri & Durga Puja", before: 2, after: 0, greeting: { en: "Happy Navratri", hi: "नवरात्रि की शुभकामनाएँ" } },
  dussehra: { id: "dussehra", name: "Dussehra", before: 0, after: 1, greeting: { en: "Happy Dussehra", hi: "दशहरा की शुभकामनाएँ" } },
  diwali: { id: "diwali", name: "Diwali", before: 3, after: 2, greeting: { en: "Happy Diwali", hi: "दीपावली की शुभकामनाएँ" } },
  christmas: { id: "christmas", name: "Christmas", before: 3, after: 1, greeting: { en: "Merry Christmas", hi: "मेरी क्रिसमस" } },
};

const FIXED: Partial<Record<OccasionId, string>> = {
  newyear: "01-01",
  harvest: "01-14",
  republic: "01-26",
  valentine: "02-14",
  independence: "08-15",
  christmas: "12-25",
};

const MOVING: Partial<Record<OccasionId, string[]>> = {
  holi: ["2027-03-22", "2028-03-11", "2029-03-01", "2030-03-20"],
  eid: ["2027-03-10", "2028-02-27", "2029-02-15", "2030-02-05"],
  bakrid: ["2027-05-17", "2028-05-05", "2029-04-24", "2030-04-14"],
  rakhi: ["2027-08-17", "2028-08-05", "2029-08-23", "2030-08-13"],
  janmashtami: ["2027-08-25", "2028-08-13", "2029-09-01", "2030-08-21"],
  ganesh: ["2027-09-04", "2028-08-23", "2029-09-11", "2030-09-01"],
  onam: ["2027-09-12", "2028-09-01", "2029-08-22", "2030-09-09"],
  // First day; the look stays on until the day before Dussehra.
  navratri: ["2027-09-30", "2028-09-19", "2029-10-08", "2030-09-28"],
  dussehra: ["2027-10-09", "2028-09-27", "2029-10-16", "2030-10-06"],
  diwali: ["2027-10-29", "2028-10-17", "2029-11-05", "2030-10-26"],
};

/** The last day the moving festivals are listed for. */
export const FESTIVALS_KNOWN_UNTIL = MOVING.diwali!.at(-1)!;

const DAY_MS = 86_400_000;
const toDay = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const toIso = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Today's date in India, as YYYY-MM-DD, whatever the phone's clock is set to. */
export const istDate = (now: number = Date.now()) =>
  new Date(now + 330 * 60_000).toISOString().slice(0, 10);

export type OccasionWindow = { id: OccasionId; day: string; from: string; to: string };

/** Dates the team corrected, as "eid-2027" → day. */
export type OccasionDays = Readonly<Record<string, string>>;

/** The main day of a festival in a year, or undefined when it isn't known. */
export function occasionDay(id: OccasionId, year: number, days: OccasionDays = {}): string | undefined {
  const fixed = FIXED[id];
  if (fixed) return `${year}-${fixed}`;
  return days[`${id}-${year}`] ?? MOVING[id]?.find((d) => d.startsWith(String(year)));
}

/** Festivals that follow the moon: the team can correct their date. */
export const isMovingOccasion = (id: OccasionId) => !FIXED[id];

/** Every festival window that touches the given year, in date order. */
export function occasionWindows(year: number, corrected: OccasionDays = {}): OccasionWindow[] {
  const out: OccasionWindow[] = [];
  for (const id of Object.keys(OCCASIONS) as OccasionId[]) {
    const { before, after } = OCCASIONS[id];
    for (const mainYear of [year, year + 1]) {
      const day = occasionDay(id, mainYear, corrected);
      if (!day) continue;
      const dussehra = id === "navratri" ? occasionDay("dussehra", mainYear, corrected) : undefined;
      const from = toIso(toDay(day) - before);
      if (Number(from.slice(0, 4)) > year) continue;
      out.push({ id, day, from, to: dussehra ? toIso(toDay(dussehra) - 1) : toIso(toDay(day) + after) });
    }
  }
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

const KERALA = /\b(kerala|kochi|cochin|ernakulam|trivandrum|thiruvananthapuram|kozhikode|calicut|thrissur|kollam|kottayam|kannur|palakkad|alappuzha|malappuram|munnar|wayanad)\b/i;
const TAMIL = /\b(tamil ?nadu|chennai|madras|coimbatore|madurai|trichy|tiruchirappalli|salem|tirunelveli|vellore|puducherry|pondicherry)\b/i;
const PUNJAB = /\b(punjab|amritsar|ludhiana|jalandhar|patiala|mohali|chandigarh|haryana|delhi|gurgaon|gurugram|noida)\b/i;
const BENGAL = /\b(west ?bengal|kolkata|calcutta|howrah|siliguri|durgapur|asansol|tripura|agartala)\b/i;

/** Some festivals are only big in one part of the country. */
const celebratedAt = (id: OccasionId, address: string) => id !== "onam" || KERALA.test(address);

export type OccasionPrefs = {
  /** What the team set for every restaurant. */
  platform?: { looksOn: boolean; mutedOccasions: readonly string[]; occasionDays: OccasionDays };
  autoThemes?: AutoThemes;
  mutedOccasions?: readonly string[];
  address?: string;
};

/** The festival look for a day, or null. On an overlap the nearest main day wins. */
export function occasionOn(date: string, prefs: OccasionPrefs = {}): OccasionId | null {
  if (prefs.autoThemes === "off" || prefs.platform?.looksOn === false) return null;
  const today = toDay(date);
  let best: { id: OccasionId; distance: number } | null = null;
  for (const w of occasionWindows(Number(date.slice(0, 4)), prefs.platform?.occasionDays)) {
    if (date < w.from || date > w.to) continue;
    if (prefs.platform?.mutedOccasions.includes(w.id)) continue;
    if (prefs.mutedOccasions?.includes(w.id) || !celebratedAt(w.id, prefs.address ?? "")) continue;
    const distance = Math.abs(toDay(w.day) - today);
    if (!best || distance < best.distance) best = { id: w.id, distance };
  }
  return best?.id ?? null;
}

/** India's seasons, near enough for a menu. */
export function seasonOn(date: string, prefs: OccasionPrefs = {}): SeasonId | null {
  if (prefs.autoThemes === "off" || prefs.autoThemes === "festivals" || prefs.platform?.looksOn === false) return null;
  const day = date.slice(5);
  if (day >= "12-01" || day < "02-15") return "winter";
  if (day < "04-01") return "spring";
  if (day < "06-15") return "summer";
  if (day < "09-16") return "rainy";
  return "autumn";
}

/** The next festivals an owner will see, starting with one that is on now. */
export function upcomingOccasions(
  date: string,
  address = "",
  limit = 4,
  platform?: OccasionPrefs["platform"],
): OccasionWindow[] {
  if (platform?.looksOn === false) return [];
  const year = Number(date.slice(0, 4));
  const seen = new Set<string>();
  return [...occasionWindows(year, platform?.occasionDays), ...occasionWindows(year + 1, platform?.occasionDays)]
    .filter((w) => w.to >= date && !platform?.mutedOccasions.includes(w.id) && celebratedAt(w.id, address) && !seen.has(w.id + w.day) && seen.add(w.id + w.day))
    .slice(0, limit);
}

export const isOccasionId = (value: unknown): value is OccasionId =>
  typeof value === "string" && Object.hasOwn(OCCASIONS, value);

/** The greeting, in the words people use where the restaurant is. */
export function occasionGreeting(id: OccasionId, lang: string, address = ""): string {
  if (lang !== "hi") {
    if (id === "harvest" && TAMIL.test(address)) return "Happy Pongal";
    if (id === "harvest" && PUNJAB.test(address)) return "Happy Lohri & Makar Sankranti";
    if (id === "navratri" && BENGAL.test(address)) return "Shubho Durga Puja";
  }
  return lang === "hi" ? OCCASIONS[id].greeting.hi : OCCASIONS[id].greeting.en;
}

export const parseAutoThemes = (value: unknown): AutoThemes =>
  value === "festivals" || value === "off" ? value : "all";

export const parseMutedOccasions = (value: unknown): OccasionId[] =>
  Array.isArray(value) ? value.filter(isOccasionId) : [];
