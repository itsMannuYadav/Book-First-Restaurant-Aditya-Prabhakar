/**
 * The offer on an owner's first payment. One at a time, and it gets smaller:
 *
 *   48 hours after the menu first goes live   a month free
 *   the rest of the free trial                20% off the first month
 *   3 days after the trial                    10% off the first month
 *
 * The deadlines are real. The server works the offer out again when the owner
 * pays, and nothing here restarts a clock that has run out.
 */
import { ADD_ON_KEYS, TRIAL_DAYS, trialUnused } from "@/constants/plan";
import { OCCASIONS, occasionWindows, type OccasionId } from "@/lib/menu/occasions";
import type { AddOnStates, OwnerModules } from "@/types";

export const LAUNCH_HOURS = 48;
export const TRIAL_PERCENT = 20;
export const GRACE_PERCENT = 10;
export const GRACE_DAYS = 3;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type OfferKind = "launch" | "trial" | "grace";

export interface Offer {
  kind: OfferKind;
  /** null: open until the owner starts their free trial. */
  endsAt: string | null;
  /** Extra months on top of the ones paid for. */
  bonusMonths: number;
  /** Off a first monthly payment. The 6-month plan already has a month free. */
  percent: number;
}

export function ownerOffer(
  owner: {
    addOns: AddOnStates;
    modules: OwnerModules;
    /** When their first menu went live. */
    liveAt?: string | null;
    /** They have paid us before, in any way. */
    hasPaid?: boolean;
  },
  nowMs: number = Date.now(),
): Offer | null {
  const states = ADD_ON_KEYS.map((key) => owner.addOns[key]);
  if (owner.hasPaid || states.some((state) => state?.paidUntil)) return null;

  const launchEnds = owner.liveAt ? Date.parse(owner.liveAt) + LAUNCH_HOURS * HOUR : 0;
  if (launchEnds > nowMs) return { kind: "launch", endsAt: new Date(launchEnds).toISOString(), bonusMonths: 1, percent: 0 };

  // The first trial to end sets the deadline, so trying another add-on later
  // doesn't bring an old offer back.
  const trialEnds = Math.min(...states.map((state) => (state?.trialEndsAt ? Date.parse(state.trialEndsAt) : Infinity)));
  if (trialEnds === Infinity) {
    // Never tried: paying starts the free trial too, so it counts as paying in it.
    const canTry = ADD_ON_KEYS.some((key) => trialUnused(owner.addOns[key], owner.modules[key]));
    return canTry ? { kind: "trial", endsAt: null, bonusMonths: 0, percent: TRIAL_PERCENT } : null;
  }
  if (trialEnds > nowMs) return { kind: "trial", endsAt: new Date(trialEnds).toISOString(), bonusMonths: 0, percent: TRIAL_PERCENT };
  const graceEnds = trialEnds + GRACE_DAYS * DAY;
  if (graceEnds > nowMs) return { kind: "grace", endsAt: new Date(graceEnds).toISOString(), bonusMonths: 0, percent: GRACE_PERCENT };
  return null;
}

/** Festivals that lend the launch offer their name, for the week up to the day. */
const NAMED: readonly OccasionId[] = ["newyear", "harvest", "republic", "valentine", "holi", "independence", "diwali"];

/** Only a name: the deal and its deadline stay the same. */
export function offerFestival(date: string): string | null {
  const today = Date.parse(date);
  const year = Number(date.slice(0, 4));
  const on = [...occasionWindows(year), ...occasionWindows(year + 1)].find((w) => {
    const ahead = (Date.parse(w.day) - today) / DAY;
    return NAMED.includes(w.id) && ahead >= 0 && ahead <= 6;
  });
  if (!on) return null;
  return on.id === "harvest" ? "Makar Sankranti" : OCCASIONS[on.id].name;
}

/** As the public pages put it. */
export const OFFER_RULES = [
  `Pay within ${LAUNCH_HOURS} hours of your first menu going live, and you get one more month free. Pay for 1 month, get 2.`,
  `After that, pay for your first month before your first ${TRIAL_DAYS}-day free trial ends, and it is ${TRIAL_PERCENT}% less.`,
  `Pay within ${GRACE_DAYS} days after that trial ends, and it is ${GRACE_PERCENT}% less.`,
] as const;
