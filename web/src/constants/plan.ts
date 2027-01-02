/**
 * Pricing: the QR menu is free forever; everything else is a paid add-on the
 * owner drops into a basket, Blinkit-style. They pay only for what they pick.
 * Prices are in rupees per month. Keep this the single source for the landing
 * page, the owner Plan page and the server.
 */

import type { AddOnKey, AddOnState, AddOnStates, OwnerModules } from "@/types";

export type { AddOnKey };

export type BillingCycle = "monthly" | "halfyear";

/** Where an extra stands on the Plan page. Only shelves: anything can be picked from any of them. */
export type Shelf = "daily" | "grow" | "big";

export interface AddOn {
  key: AddOnKey;
  name: string;
  tagline: string;
  /** Rupees per month. */
  monthly: number;
  features: string[];
  shelf: Shelf;
  /** Doesn't work without this one. account_has_module() in the database knows the same. */
  needs?: AddOnKey;
}

export const SHELVES: Record<Shelf, { name: string; title: string; note: string }> = {
  daily: { name: "Daily work", title: "Take orders, make bills", note: "The things you use every day." },
  grow: { name: "Grow", title: "Bring guests back, stop losses", note: "Useful at any size." },
  big: { name: "Big places", title: "For a big kitchen or a second restaurant", note: "Skip this if you run one small place." },
};
export const SHELF_KEYS: Shelf[] = ["daily", "grow", "big"];

export const FREE_MENU_FEATURES = [
  "Unlimited categories & dishes with photos",
  "Designer menu themes",
  "Veg / non-veg filters & badges",
  "10 Indian languages & dish videos",
  "WhatsApp & Google review buttons",
  "Print-ready QR code",
] as const;

export const ADD_ONS: Record<AddOnKey, AddOn> = {
  orders: {
    key: "orders",
    shelf: "daily",
    name: "Table ordering",
    tagline: "Guests order from the table, the kitchen hears it instantly.",
    monthly: 299,
    features: [
      "QR ordering from every table",
      "Kitchen tickets (KOT) on any thermal printer",
      "Takeaway and delivery orders",
    ],
  },
  billing: {
    key: "billing",
    shelf: "daily",
    name: "GST billing",
    tagline: "GST bills with a UPI QR the guest can scan to pay.",
    monthly: 199,
    features: [
      "One bill per table, split if needed",
      "Works when the internet drops",
      "Today’s sales, GST totals, Excel for your accountant",
    ],
  },
  staff: {
    key: "staff",
    shelf: "daily",
    name: "Staff logins",
    tagline: "Waiters and cashiers get their own PIN, not your password.",
    monthly: 99,
    features: [
      "Up to 15 staff",
      "Manager, cashier and waiter roles",
      "Remove access in one tap",
    ],
  },
  khata: {
    key: "khata",
    shelf: "grow",
    name: "Khata and cash count",
    tagline: "Know who owes you, and if the drawer is short.",
    monthly: 99,
    needs: "billing",
    features: [
      "Credit accounts for regulars",
      "Take part payments any time",
      "Count cash at opening and closing",
    ],
  },
  customers: {
    key: "customers",
    shelf: "grow",
    name: "Customers and loyalty",
    tagline: "Know your regulars. Bring them back.",
    monthly: 129,
    needs: "billing",
    features: [
      "A customer list that fills from your bills",
      "Loyalty stamp card",
      "Who came, how often, how much",
    ],
  },
  stock: {
    key: "stock",
    shelf: "grow",
    name: "Stock",
    tagline: "Never sell a dish you have run out of.",
    monthly: 99,
    needs: "orders",
    features: [
      "Count portions, each order takes one off",
      "Sold out by itself at zero",
      "Staff see how many are left",
    ],
  },
  reports: {
    key: "reports",
    shelf: "grow",
    name: "Full reports",
    tagline: "See what sells, when, and who sold it.",
    monthly: 79,
    needs: "billing",
    features: [
      "Any dates, best dishes, sales per person",
      "What guests said about their meal",
      "The day’s numbers by email, and a Tally file",
    ],
  },
  branches: {
    key: "branches",
    shelf: "big",
    name: "Second restaurant",
    tagline: "Two restaurants in one login.",
    monthly: 349,
    features: [
      "One shared menu, own prices",
      "Sales of both, side by side",
      "₹349 for each one after that, up to 5 in all",
    ],
  },
  recipes: {
    key: "recipes",
    shelf: "big",
    name: "Recipes and food cost",
    tagline: "Know what each dish really costs you.",
    monthly: 179,
    needs: "stock",
    features: [
      "Every sale takes ingredients off",
      "Warning when something runs low",
      "Shows what went missing, in rupees",
    ],
  },
  kitchen: {
    key: "kitchen",
    shelf: "big",
    name: "Big kitchen",
    tagline: "Each station gets only its own dishes.",
    monthly: 149,
    needs: "orders",
    features: [
      "Tandoor, bar and mains tickets",
      "Starters first, mains later",
      "AC hall or terrace at its own prices",
    ],
  },
  bookings: {
    key: "bookings",
    shelf: "big",
    name: "Bookings",
    tagline: "No more booking diary at the counter.",
    monthly: 99,
    needs: "orders",
    features: [
      "Booked tables on your table screen",
      "A waiting list for busy nights",
    ],
  },
  online: {
    key: "online",
    shelf: "big",
    name: "Guests pay online",
    tagline: "They pay from their phone and leave.",
    monthly: 99,
    needs: "billing",
    features: [
      "Straight into your own Razorpay",
      "The bill marks itself paid",
    ],
  },
};

/** In the order the Plan page shows them: an extra always comes after what it needs. */
export const ADD_ON_KEYS = Object.keys(ADD_ONS) as AddOnKey[];

export const shelfKeys = (shelf: Shelf): AddOnKey[] => ADD_ON_KEYS.filter((key) => ADD_ONS[key].shelf === shelf);

/** Everything this one needs to work, the first need first. */
export function needsOf(key: AddOnKey): AddOnKey[] {
  const need = ADD_ONS[key].needs;
  return need ? [...needsOf(need), need] : [];
}

/** The same extras with whatever they need, in order, each once. */
export function withNeeds(keys: readonly AddOnKey[]): AddOnKey[] {
  const all = new Set(keys.flatMap((key) => [...needsOf(key), key]));
  return ADD_ON_KEYS.filter((key) => all.has(key));
}

export const TRIAL_DAYS = 14;

/** The 6-month plan charges 5 months for 6. */
export const HALF_YEAR_MONTHS = 6;
export const HALF_YEAR_MONTHS_CHARGED = 5;

/** Basket discount by number of add-ons picked. */
export function basketDiscountRate(count: number): number {
  if (count >= 3) return 0.2;
  if (count === 2) return 0.1;
  return 0;
}

export interface BasketQuote {
  count: number;
  /** Before the basket discount, for the chosen cycle. */
  subtotal: number;
  discount: number;
  total: number;
  /** What the same basket costs per month on this cycle. */
  perMonth: number;
  /** Shown as a nudge: "add 1 more to save 20%". */
  nextDiscountRate: number | null;
  /** Off this payment from the owner's offer, already taken from `total`. */
  offerDiscount: number;
  /** Months of use this payment buys, free ones included. */
  months: number;
  freeMonths: number;
  /** The same months at each extra's own monthly price, with nothing off. */
  full: number;
  /** Off `full`, in rupees and as a whole percent (rounded down, so it is never overstated). */
  saved: number;
  percentOff: number;
}

export type FirstOffer = { percent: number; bonusMonths: number };

/** What an owner already has, when it changes what a basket costs. Worked out by basketTime(). */
export interface BasketContext {
  /** Extras they already pay for count towards the 10% and 20%. */
  have?: number;
  /** Restaurants paid for in this basket, on top of the first. */
  places?: number;
  /** Months to add or take off so that an extra ends on the shared date. */
  gaps?: Partial<Record<AddOnKey, number>>;
  /** Joins what is already paid for: this many whole months on top of the gap, whatever the cycle. */
  join?: 0 | 1;
}

/** What one extra costs for a month, times the restaurants for `branches`. */
const monthlyOf = (key: AddOnKey, places = 1) => ADD_ONS[key].monthly * (key === "branches" ? places : 1);

export function quoteBasket(
  keys: readonly AddOnKey[],
  cycle: BillingCycle,
  offer: FirstOffer | null = null,
  { have = 0, places = 1, gaps = {}, join }: BasketContext = {},
): BasketQuote {
  const unique = Array.from(new Set(keys));
  const half = cycle === "halfyear" && join === undefined;
  const bonus = join === undefined ? (offer?.bonusMonths ?? 0) : 0;
  const charged = join ?? (half ? HALF_YEAR_MONTHS_CHARGED : 1);
  const given = join ?? (half ? HALF_YEAR_MONTHS : 1);
  const months = given + bonus;
  const sum = (n: number) => unique.reduce((total, key) => total + Math.round(monthlyOf(key, places) * (n + (gaps[key] ?? 0))), 0);
  const subtotal = sum(charged);
  const full = sum(months);
  const count = unique.length + have;
  const rate = basketDiscountRate(count);
  const discount = Math.round(subtotal * rate);
  const offerDiscount = !half && join === undefined && offer ? Math.round(((subtotal - discount) * offer.percent) / 100) : 0;
  const total = subtotal - discount - offerDiscount;
  const nextRate = basketDiscountRate(count + 1);
  return {
    count,
    subtotal,
    discount,
    total,
    perMonth: Math.round(total / (given || 1)),
    nextDiscountRate: count < ADD_ON_KEYS.length && nextRate > rate ? nextRate : null,
    offerDiscount,
    months,
    freeMonths: months - charged,
    full,
    saved: full - total,
    percentOff: full ? Math.floor(((full - total) * 100) / full) : 0,
  };
}

/** What paying for 6 months now saves against paying for the same time month by month. */
export function halfYearSaving(keys: readonly AddOnKey[], offer: FirstOffer | null = null, { have, places }: BasketContext = {}): number {
  const context = { have, places };
  const first = quoteBasket(keys, "monthly", offer, context).total;
  const later = quoteBasket(keys, "monthly", null, context).total;
  return first + later * (HALF_YEAR_MONTHS - 1) - quoteBasket(keys, "halfyear", offer, context).total;
}

export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function isoOrNull(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** Read the stored `addOns` map defensively (client and Admin SDK). */
export function parseAddOns(raw: unknown): AddOnStates {
  const out: AddOnStates = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of ADD_ON_KEYS) {
    const entry = (raw as Record<string, unknown>)[key];
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    out[key] = {
      trialEndsAt: isoOrNull(e.trialEndsAt),
      paidUntil: isoOrNull(e.paidUntil),
      manual: e.manual === true,
      requestedAt: isoOrNull(e.requestedAt),
      requestedCycle:
        e.requestedCycle === "halfyear" || e.requestedCycle === "monthly"
          ? e.requestedCycle
          : null,
      ...(Number.isInteger(e.places) && (e.places as number) > 0 ? { places: e.places as number } : {}),
    };
  }
  return out;
}

export type AddOnPhase = "off" | "trial" | "paid" | "manual" | "expired";

/** Where one add-on stands right now. */
export function addOnPhase(
  state: AddOnState | undefined,
  nowMs: number = Date.now(),
): AddOnPhase {
  if (!state) return "off";
  if (state.manual) return "manual";
  if (state.paidUntil && Date.parse(state.paidUntil) > nowMs) return "paid";
  if (state.trialEndsAt && Date.parse(state.trialEndsAt) > nowMs) return "trial";
  if (state.trialEndsAt || state.paidUntil) return "expired";
  return "off";
}

export function daysLeft(iso: string | null | undefined, nowMs = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - nowMs) / 86_400_000));
}

/** An add-on this owner could still try for free: never tried, paid for or given. */
export function trialUnused(state: AddOnState | undefined, moduleOn: boolean): boolean {
  return !moduleOn && !state?.trialEndsAt && !state?.paidUntil && !state?.manual;
}

export function trialEnd(nowMs: number = Date.now()): string {
  return new Date(nowMs + TRIAL_DAYS * 86_400_000).toISOString();
}

/**
 * The time a payment made now buys. Paying early never costs an owner a day:
 * it starts after their free days (all of them, if the trial was never
 * started) or after the time already paid for. platform_paid() in the
 * database counts the same way.
 */
export function paidTime(
  state: AddOnState | undefined,
  moduleOn: boolean,
  months: number,
  nowMs: number = Date.now(),
): { from: string; until: string } {
  const trial = trialUnused(state, moduleOn) ? trialEnd(nowMs) : state?.trialEndsAt;
  const from = new Date(Math.max(nowMs, ...[trial, state?.paidUntil].map((iso) => (iso && Date.parse(iso)) || 0)));
  return { from: from.toISOString(), until: addMonths(from, months).toISOString() };
}

function addMonths(from: Date, months: number): Date {
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + months);
  // 31 January plus a month is the end of February, not early March.
  if (until.getUTCDate() !== from.getUTCDate()) until.setUTCDate(0);
  return until;
}

const DAY = 86_400_000;

/** Whole months, and the days left over as thirtieths. Negative when `to` comes first. */
function monthsBetween(from: number, to: number): number {
  if (to < from) return -monthsBetween(to, from);
  let whole = 0;
  while (addMonths(new Date(from), whole + 1).getTime() <= to) whole++;
  return whole + Math.min(Math.round((to - addMonths(new Date(from), whole).getTime()) / DAY), 30) / 30;
}

/** A paid extra can be renewed in its last week. */
export const RENEW_DAYS = 7;

export const canRenew = (state: AddOnState | undefined, nowMs = Date.now()) =>
  addOnPhase(state, nowMs) === "paid" && daysLeft(state?.paidUntil, nowMs) <= RENEW_DAYS;

/** Another restaurant, while the ones already paid for still run. */
const addsPlaces = (key: AddOnKey, state: AddOnState | undefined, nowMs: number) =>
  key === "branches" && addOnPhase(state, nowMs) === "paid" && !canRenew(state, nowMs);

export interface BasketTime extends BasketContext {
  /** The day everything in this basket ends, together with what is already paid for. */
  until: string;
  /** When each one's paid time starts. */
  starts: Partial<Record<AddOnKey, string>>;
  /** Restaurants on top of the first, once this is paid. */
  placesAfter: number;
}

/**
 * One end date for everything. A first payment gives every extra the date of
 * the last one to start, at no extra charge. Later, a new extra joins the date
 * the others have and costs only the days until then; with less than a week to
 * go it takes the next month too.
 */
export function basketTime(
  keys: readonly AddOnKey[],
  cycle: BillingCycle,
  offer: FirstOffer | null,
  owner: { addOns: AddOnStates; modules: OwnerModules; places?: number },
  nowMs: number = Date.now(),
): BasketTime {
  const { addOns, modules } = owner;
  const paid = ADD_ON_KEYS.filter((key) => addOnPhase(addOns[key], nowMs) === "paid");
  const have = ADD_ON_KEYS.filter((key) => !keys.includes(key) && ["paid", "manual"].includes(addOnPhase(addOns[key], nowMs))).length;
  const paidTill = (key: AddOnKey) => Date.parse(addOns[key]!.paidUntil!);
  const shared = Math.max(0, ...paid.map(paidTill));
  const more = keys.some((key) => addsPlaces(key, addOns[key], nowMs));
  const places = Math.max(1, owner.places ?? (more ? 1 : (addOns.branches?.places ?? 1)));
  const placesAfter = more ? (addOns.branches?.places ?? 1) + places : places;

  const starts: BasketTime["starts"] = {};
  for (const key of keys) starts[key] = paidTime(addOns[key], modules[key], 0, nowMs).from;
  const counts = (key: AddOnKey) => (addsPlaces(key, addOns[key], nowMs) ? nowMs : Date.parse(starts[key]!));
  const common = { have, places, placesAfter, starts };
  const given = (cycle === "halfyear" ? HALF_YEAR_MONTHS : 1) + (offer?.bonusMonths ?? 0);

  if (!shared) {
    const last = Math.max(nowMs, ...keys.map(counts));
    return { ...common, until: addMonths(new Date(last), given).toISOString() };
  }
  const gaps = Object.fromEntries(keys.map((key) => [key, monthsBetween(counts(key), shared)])) as BasketTime["gaps"];
  const renews = keys.some((key) => paid.includes(key) && !addsPlaces(key, addOns[key], nowMs) && shared - paidTill(key) < DAY);
  if (renews) return { ...common, gaps, until: addMonths(new Date(shared), given).toISOString() };
  const join = keys.every((key) => shared - counts(key) >= RENEW_DAYS * DAY) ? 0 : 1;
  return { ...common, gaps, join, until: addMonths(new Date(shared), join).toISOString() };
}

/**
 * What is switched on, before asking what it needs. An add-on that never had a
 * trial or a payment keeps whatever the admin set (grandfathered owners).
 */
export function switchedOn(current: OwnerModules, addOns: AddOnStates, nowMs: number = Date.now()): OwnerModules {
  const next = { ...current };
  for (const key of ADD_ON_KEYS) {
    const phase = addOnPhase(addOns[key], nowMs);
    if (phase !== "off") next[key] = phase !== "expired";
  }
  return next;
}

/**
 * What the owner can use right now: switched on, and so is everything it
 * needs. The database applies the same rule in account_has_module().
 */
export function effectiveModules(current: OwnerModules, addOns: AddOnStates, nowMs: number = Date.now()): OwnerModules {
  const on = switchedOn(current, addOns, nowMs);
  for (const key of ADD_ON_KEYS) on[key] = on[key] && needsOf(key).every((need) => on[need]);
  return on;
}

/** How many restaurants work right now, the first included. */
export function placesAllowed(modules: OwnerModules, addOns: AddOnStates): number {
  if (!modules.branches) return 1;
  const phase = addOnPhase(addOns.branches);
  // Switched on by us, or there since before this was an extra.
  if (phase === "manual" || phase === "off") return MAX_PLACES;
  return Math.min(MAX_PLACES, 1 + (addOns.branches?.places ?? 1));
}
export const MAX_PLACES = 5;

/** On without a trial clock: paid for, switched on by us, or there from before. */
export const isSettled = (key: AddOnKey, addOns: AddOnStates, modules: OwnerModules): boolean => {
  const phase = addOnPhase(addOns[key]);
  return phase === "paid" || phase === "manual" || (phase === "off" && modules[key]);
};

/** Can start free: never tried, and whatever it needs is on or can start with it. */
export const canTry = (key: AddOnKey, addOns: AddOnStates, modules: OwnerModules): boolean =>
  trialUnused(addOns[key], modules[key]) && needsOf(key).every((need) => modules[need] || trialUnused(addOns[need], modules[need]));

/** The basket with this one in it, and whatever it needs that isn't paid for. */
export function addToBasket(basket: readonly AddOnKey[], key: AddOnKey, addOns: AddOnStates, modules: OwnerModules): AddOnKey[] {
  const wanted = new Set([...basket, key, ...needsOf(key).filter((need) => !isSettled(need, addOns, modules))]);
  return ADD_ON_KEYS.filter((k) => wanted.has(k));
}

/** The basket without this one, and without what can't work without it. */
export function takeFromBasket(basket: readonly AddOnKey[], key: AddOnKey, addOns: AddOnStates, modules: OwnerModules): AddOnKey[] {
  const stays = isSettled(key, addOns, modules);
  return basket.filter((k) => k !== key && (stays || !needsOf(k).includes(key)));
}
