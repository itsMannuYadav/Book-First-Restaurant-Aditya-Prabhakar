import { addOnPhase, TRIAL_DAYS } from "@/constants/plan";
import type { AddOnStates } from "@/types";

/** What one message costs us, in rupees with GST. An estimate: Meta's own bill is the truth. */
export const MESSAGE_COST = 0.14;

/** A restaurant sending this many in a day is pointed out to our team. */
export const BUSY_DAY = 100;

/**
 * Bills we send to guests on WhatsApp for the restaurant. Meta charges us about
 * 14 paise with GST for each one in India. A pack message is 25 paise at launch
 * and 50 paise (`later`) after it.
 */
export const FREE_PER_MONTH = 100;

export const MESSAGE_PACKS = [
  { messages: 500, price: 125, later: 250 },
  { messages: 1000, price: 250, later: 500 },
] as const;

export type PackSize = (typeof MESSAGE_PACKS)[number]["messages"];

/** Say so when this few are left. */
export const LOW_MESSAGES = 20;

const KEYS = ["orders", "billing"] as const;

/** While ordering or billing is on trial, paid for or given. Stops when the trial ends, and comes back with a plan. */
export const messagesIncluded = (addOns: AddOnStates, nowMs = Date.now()) =>
  KEYS.some((key) => ["trial", "paid", "manual"].includes(addOnPhase(addOns[key], nowMs)));

/** When the trial they are in began: its free messages are given once, even over two months. */
export function trialSince(addOns: AddOnStates, nowMs = Date.now()): string | null {
  const starts = KEYS.filter((key) => addOnPhase(addOns[key], nowMs) === "trial").map((key) => Date.parse(addOns[key]!.trialEndsAt!) - TRIAL_DAYS * 86_400_000);
  return starts.length ? new Date(Math.min(...starts)).toISOString() : null;
}

/** One restaurant owner's sending, for our team. */
export type MessageUse = { owner_uid: string; email: string | null; name: string | null; today: number; yesterday: number; month: number; free: number; pack: number; failed: number; bought: number };

export type GuestMessages = {
  /** Ordering or billing is on. */
  included: boolean;
  /** Without GST billing there is no bill to send. */
  canBill: boolean;
  free: number;
  pack: number;
  /** Sent this month, without the ones that failed. */
  month: number;
  /** Rupees spent on packs so far. */
  spent: number;
  history: Array<{ id: string; at: string; phoneEnd: string; source: "free" | "pack"; state: "sent" | "delivered" | "failed" }>;
};
