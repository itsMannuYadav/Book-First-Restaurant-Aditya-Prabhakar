import { money } from "@/features/pos/lib/pos";
import { phoneKey } from "@/features/customers/lib/customers";
import { round2 } from "@/features/billing/lib/bill-calcs";
import { whatsappLink } from "@/lib/menu/whatsapp";
import type { PaymentMode } from "@/types";

/** Someone who may pay later. */
export type CreditAccount = { id: string; name: string; phone: string; /** The most they may owe; null: no limit. */ maxOwed: number | null; owed: number; lastPaid: string | null };
/** `full`: the owner or a manager. */
export type CreditState = { full: boolean; accounts: CreditAccount[] };
export type CreditEntry = {
  id: string;
  kind: "bill" | "old" | "payment";
  amount: number;
  billId: string | null;
  label: string;
  mode: Exclude<PaymentMode, "credit"> | null;
  /** "" is the owner. */
  by: string;
  at: string;
  undoneBy: string | null;
};
/** Money received for older credit, in a report. */
export type CreditPaid = { amount: number; mode: PaymentMode; at: string };

export const owedTotal = (accounts: CreditAccount[]) => round2(accounts.reduce((sum, a) => sum + a.owed, 0));

export const wouldPass = (account: CreditAccount, amount: number) => account.maxOwed !== null && round2(account.owed + amount) > account.maxOwed;

export function findAccounts(accounts: CreditAccount[], query: string): CreditAccount[] {
  const text = query.trim().toLowerCase();
  const digits = text.replace(/\D/g, "");
  if (!text) return accounts;
  return accounts.filter((a) => a.name.toLowerCase().includes(text) || (digits.length >= 3 && a.phone.replace(/\D/g, "").includes(digits)));
}

/** A polite reminder, opened in WhatsApp for the person to send. "" without a usable number. */
export function reminderUrl(account: Pick<CreditAccount, "name" | "phone" | "owed">, restaurant: string, currency: string): string {
  const to = phoneKey(account.phone);
  return to ? whatsappLink(to, `Hello ${account.name}, your account at ${restaurant} has ${money(currency, account.owed)} to pay. Thank you!`) : "";
}
