/**
 * Pricing: the QR menu is free forever; everything else is a paid add-on the
 * owner drops into a basket, Blinkit-style. They pay only for what they pick.
 * Prices are in rupees per month. Keep this the single source for the landing
 * page, the owner Plan page and the server.
 */

import type { AddOnKey, AddOnState, AddOnStates, OwnerModules } from "@/types";

export type { AddOnKey };

export type BillingCycle = "monthly" | "halfyear";

export interface AddOn {
  key: AddOnKey;
  name: string;
  tagline: string;
  /** Rupees per month. */
  monthly: number;
  features: string[];
}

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
    name: "Table ordering",
    tagline: "Guests order from the table, the kitchen hears it instantly.",
    monthly: 299,
    features: [
      "QR ordering from every table",
      "Take orders at the table, takeaway and delivery",
      "Live orders board with a ringing alert",
      "Kitchen tickets (KOT) on any thermal printer",
      "Every table with its running total, call-waiter button",
    ],
  },
  billing: {
    key: "billing",
    name: "GST billing",
    tagline: "GST invoices with a UPI QR the guest can scan to pay.",
    monthly: 199,
    features: [
      "GST bills with CGST / SGST",
      "UPI QR with the amount filled in",
      "One bill per table, 58 / 80 mm receipts",
      "Customer list and loyalty card",
      "Daily sales report and Excel export for your accountant",
      "Print or share a PDF invoice",
    ],
  },
  staff: {
    key: "staff",
    name: "Staff logins",
    tagline: "Give waiters and cashiers their own PIN — not your password.",
    monthly: 99,
    features: [
      "Up to 15 staff on shared phones or tablets",
      "Simple PIN login, no email needed",
      "Manager, cashier and waiter / kitchen roles",
      "Remove access in one tap",
    ],
  },
};

export const ADD_ON_KEYS: AddOnKey[] = ["orders", "billing", "staff"];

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

export function quoteBasket(
  keys: readonly AddOnKey[],
  cycle: BillingCycle,
  offer: { percent: number; bonusMonths: number } | null = null,
): BasketQuote {
  const unique = Array.from(new Set(keys));
  const monthly = unique.reduce((sum, key) => sum + ADD_ONS[key].monthly, 0);
  const charged = cycle === "halfyear" ? HALF_YEAR_MONTHS_CHARGED : 1;
  const given = cycle === "halfyear" ? HALF_YEAR_MONTHS : 1;
  const months = given + (offer?.bonusMonths ?? 0);
  const subtotal = monthly * charged;
  const full = monthly * months;
  const rate = basketDiscountRate(unique.length);
  const discount = Math.round(subtotal * rate);
  const offerDiscount = cycle === "monthly" && offer ? Math.round(((subtotal - discount) * offer.percent) / 100) : 0;
  const total = subtotal - discount - offerDiscount;
  const nextRate = basketDiscountRate(unique.length + 1);
  return {
    count: unique.length,
    subtotal,
    discount,
    total,
    perMonth: Math.round(total / given),
    nextDiscountRate:
      unique.length < ADD_ON_KEYS.length && nextRate > rate ? nextRate : null,
    offerDiscount,
    months,
    freeMonths: months - charged,
    full,
    saved: full - total,
    percentOff: full ? Math.floor(((full - total) * 100) / full) : 0,
  };
}

/** What paying for 6 months now saves against paying for the same time month by month. */
export function halfYearSaving(keys: readonly AddOnKey[], offer: { percent: number; bonusMonths: number } | null = null): number {
  const first = quoteBasket(keys, "monthly", offer).total;
  const later = quoteBasket(keys, "monthly").total;
  return first + later * (HALF_YEAR_MONTHS - 1) - quoteBasket(keys, "halfyear", offer).total;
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
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + months);
  // 31 January plus a month is the end of February, not early March.
  if (until.getUTCDate() !== from.getUTCDate()) until.setUTCDate(0);
  return { from: from.toISOString(), until: until.toISOString() };
}

/**
 * What the owner can use right now. An add-on that never had a trial or a
 * payment keeps whatever the admin set (grandfathered owners). The database
 * applies the same rule in account_has_module().
 */
export function effectiveModules(
  current: OwnerModules,
  addOns: AddOnStates,
  nowMs: number = Date.now(),
): OwnerModules {
  const next = { ...current };
  for (const key of ADD_ON_KEYS) {
    const phase = addOnPhase(addOns[key], nowMs);
    if (phase !== "off") next[key] = phase !== "expired";
  }
  return next;
}
