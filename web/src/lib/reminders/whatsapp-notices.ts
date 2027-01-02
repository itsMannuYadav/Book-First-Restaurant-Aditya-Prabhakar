import { ADD_ONS, ADD_ON_KEYS, formatRupees } from "@/constants/plan";
import { money } from "@/features/pos/lib/pos";
import type { AddOnKey, AddOnStates, Bill } from "@/types";

/**
 * What owners get on WhatsApp: facts about their own account, which Meta calls
 * Utility. An offer, a discount or "renew now" in any of them would make it
 * Marketing, so those go by email only. The approved words are in
 * docs/whatsapp-reminders.md; `values` fill {{1}}, {{2}}…, and `banner` is the
 * picture on top, from public/whatsapp. `link` ends the button's address.
 */
export type Notice = { template: string; values: string[]; banner?: "updates-on" | "payment-received" | "your-bill"; link?: string };

const HOUR = 3_600_000;
const LEAD = 3 * 24 * HOUR;

/** WhatsApp refuses line breaks and long gaps in a value. */
const clean = (text: string) => text.replace(/\s+/g, " ").trim();
const hello = (name: string) => clean(name) || "there";
const format = (options: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" }).format(new Date(iso));
const day = format({ day: "numeric", month: "short", year: "numeric" });
const moment = format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const names = (keys: AddOnKey[]) => (keys.length > 4 ? `your ${keys.length} extras` : new Intl.ListFormat("en-IN").format(keys.map((key) => ADD_ONS[key].name)));

export const updatesOnNotice = (name: string): Notice => ({ template: "menu_updates_on_v3", values: [hello(name)], banner: "updates-on" });

export function paymentNotice(name: string, payment: { amount: number; id: string; addOns: AddOnKey[] }, states: AddOnStates): Notice {
  const bought = payment.addOns.map((key) => {
    const until = states[key]?.paidUntil;
    return until ? `${ADD_ONS[key].name} till ${day(until)}` : ADD_ONS[key].name;
  });
  // Everything bought together ends together, so a long list needs its date once.
  const last = states[payment.addOns[0]]?.paidUntil;
  const what = bought.length > 4 ? `${bought.length} extras${last ? ` till ${day(last)}` : ""}` : bought.join(", ");
  return { template: "menu_payment_received_v3", values: [hello(name), formatRupees(payment.amount), what, payment.id], banner: "payment-received" };
}

/** A bought pack, on the same receipt. */
export const packNotice = (name: string, payment: { amount: number; id: string; messages: number }): Notice => ({
  template: "menu_payment_received_v3",
  values: [hello(name), formatRupees(payment.amount), `${payment.messages.toLocaleString("en-IN")} WhatsApp messages`, payment.id],
  banner: "payment-received",
});

/** To a guest, not an owner. Goes out from the guests' number. */
export const guestBillNotice = (bill: Bill, link: string): Notice => ({
  template: "menu_guest_bill_v1",
  values: [clean(bill.restaurantSnapshot.name) || "us", clean(bill.billLabel) || "-", money(bill.currency, bill.total), moment(bill.finalizedAt || bill.createdAt)],
  banner: "your-bill",
  link,
});

/** Trials and paid time that end in the next three days. `key` is noted so each goes out once. */
export function endingNotices(name: string, states: AddOnStates, sent: readonly string[], nowMs: number): Array<Notice & { key: string }> {
  const ending = new Map<string, { kind: "trial" | "plan"; at: string; keys: AddOnKey[] }>();
  for (const key of ADD_ON_KEYS) {
    const state = states[key];
    if (!state || state.manual) continue;
    // Paid time starts after the trial, so with both, only the later one matters.
    const kind = state.paidUntil ? "plan" : "trial";
    const at = state.paidUntil ?? state.trialEndsAt;
    if (!at) continue;
    const left = Date.parse(at) - nowMs;
    if (left <= HOUR || left > LEAD) continue;
    const id = `${kind}:${at}`;
    const group = ending.get(id) ?? { kind, at, keys: [] };
    group.keys.push(key);
    ending.set(id, group);
  }
  return [...ending]
    .filter(([key]) => !sent.includes(key))
    .map(([key, { kind, at, keys }]) => ({ key, template: kind === "plan" ? "menu_plan_ending_v3" : "menu_trial_ending_v3", values: [hello(name), names(keys), moment(at)] }));
}
