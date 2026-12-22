import { money } from "@/features/pos/lib/pos";
import { csv } from "@/features/reports/lib/report";
import { t } from "@/lib/i18n/owner";
import { formatWhatsApp, normalizeWhatsApp, whatsappLink } from "@/lib/menu/whatsapp";

export type Loyalty = {
  active: boolean;
  /** Visits needed; the reward is for the bill after them. */
  visits: number;
  kind: "amount" | "percent";
  value: number;
  /** A smaller bill is not a visit. */
  minBill: number;
};

/** What the counter sees after typing a guest's whole number. */
export type GuestCard = {
  phone: string;
  name: string;
  note: string;
  /** Agreed to get offers. */
  offers: boolean;
  visits: number;
  /** Visits since the last reward. */
  stamps: number;
  loyalty: Loyalty | null;
};

export type Customer = Omit<GuestCard, "loyalty"> & {
  spent: number;
  firstDay: string;
  lastDay: string;
  rewards: number;
};

export type CustomerList = { loyalty: Loyalty | null; people: Customer[]; rewards: { count: number; value: number } };
export type CustomerDetail = {
  bills: Array<{ id: string; label: string; total: number; reward: boolean; at: string }>;
  dishes: Array<{ name: string; count: number }>;
};

/** Typed to get past the question, not anyone's number. */
const MADE_UP = /^(91)?(?:(\d)\2{9}|1234567890|9876543210)$/;

/** Digits with the country code, or "" when it isn't a phone number. Same rules as phone_key() in the database. */
export function phoneKey(text: string): string {
  const digits = normalizeWhatsApp(text) ?? "";
  return MADE_UP.test(digits) ? "" : digits;
}

export const rewardReady = (stamps: number, loyalty: Loyalty | null) => Boolean(loyalty?.active) && stamps >= loyalty!.visits;

export const rewardText = (loyalty: Pick<Loyalty, "kind" | "value">, currency: string) =>
  loyalty.kind === "percent" ? t("{n}% off", { n: loyalty.value }) : t("{amount} off", { amount: money(currency, loyalty.value) });

/** "2 of 5 visits", with one visit written as one. */
export const stampsText = (stamps: number, total: number) =>
  total === 1 ? t("Loyalty card: {n} of 1 visit", { n: stamps }) : t("Loyalty card: {n} of {total} visits", { n: stamps, total });

export const FILTERS = ["all", "regular", "away", "ready"] as const;
export type Filter = (typeof FILTERS)[number];
export const REGULAR_VISITS = 3;
export const AWAY_DAYS = 30;

export const daysSince = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);

export function matches(person: Customer, filter: Filter, loyalty: Loyalty | null, today: string): boolean {
  if (filter === "regular") return person.visits >= REGULAR_VISITS;
  // Someone who came once was never a regular to win back.
  if (filter === "away") return person.visits > 1 && daysSince(person.lastDay, today) > AWAY_DAYS;
  if (filter === "ready") return rewardReady(person.stamps, loyalty);
  return true;
}

export function search(people: Customer[], query: string): Customer[] {
  const words = query.trim().toLowerCase();
  if (!words) return people;
  const digits = words.replace(/\D/g, "");
  return people.filter((p) => p.name.toLowerCase().includes(words) || (digits.length > 2 && p.phone.includes(digits)));
}

export function customersCsv(people: Customer[]): string {
  // No "+" first: a spreadsheet would read it as a sum.
  return csv([
    ["Name", "Phone", "Visits", "Spent", "First visit", "Last visit", "Agreed to offers", "Note"],
    ...people.map((p) => [p.name, formatWhatsApp(p.phone).slice(1), p.visits, p.spent, p.firstDay, p.lastDay, p.offers ? "yes" : "no", p.note]),
  ]);
}

/** A friendly hello the owner can change in WhatsApp before sending. In English, like the bill. */
export function helloUrl(person: Pick<Customer, "phone" | "name" | "stamps">, restaurant: string, loyalty: Loyalty | null, currency: string): string {
  const reward = loyalty && rewardReady(person.stamps, loyalty)
    ? `You have a reward waiting: ${loyalty.kind === "percent" ? `${loyalty.value}%` : money(currency, loyalty.value)} off your next bill.`
    : "We would love to see you again.";
  return whatsappLink(person.phone, `Hi${person.name ? ` ${person.name}` : ""}, this is ${restaurant}. ${reward}\n\nReply STOP if you don't want messages from us.`);
}

/** One line under the bill, so the guest knows where they stand. */
export function stampLine(card: GuestCard | null, currency: string): string {
  if (!card?.loyalty) return "";
  const { visits, kind, value } = card.loyalty;
  const reward = `${kind === "percent" ? `${value}%` : money(currency, value)} off`;
  return rewardReady(card.stamps, card.loyalty) ? `You get ${reward} on your next visit!` : `Loyalty card: ${card.stamps} of ${visits} ${visits === 1 ? "visit" : "visits"}. Then you get ${reward}.`;
}
