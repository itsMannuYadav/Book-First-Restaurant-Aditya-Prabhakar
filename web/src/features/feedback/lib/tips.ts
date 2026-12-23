import type { Tip } from "@/lib/supabase/feedback";
import { round2 } from "@/features/billing/lib/bill-calcs";

/** What each person took, most first. "" is the owner. */
export function byPerson(tips: Tip[]): Array<{ name: string; cash: number; other: number }> {
  const people = new Map<string, { name: string; cash: number; other: number }>();
  for (const tip of tips) {
    const person = people.get(tip.takenBy) ?? { name: tip.takenBy, cash: 0, other: 0 };
    person[tip.mode === "cash" ? "cash" : "other"] += tip.amount;
    people.set(tip.takenBy, person);
  }
  return [...people.values()]
    .map((p) => ({ ...p, cash: round2(p.cash), other: round2(p.other) }))
    .sort((a, b) => b.cash + b.other - a.cash - a.other || a.name.localeCompare(b.name));
}
