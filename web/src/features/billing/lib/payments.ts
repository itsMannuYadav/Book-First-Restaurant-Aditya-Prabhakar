import { round2 } from "@/features/billing/lib/bill-calcs";
import type { Bill, BillPayment, PaymentMode } from "@/types";

export const MAX_PAYMENTS = 20;

export const paymentsTotal = (payments: BillPayment[]) => round2(payments.reduce((sum, p) => sum + p.amount, 0));

/** How a paid bill was paid, one entry per way of paying. */
export function paymentsOf(bill: Pick<Bill, "payments" | "paymentMode" | "total">): BillPayment[] {
  if (!bill.payments?.length) return [{ mode: bill.paymentMode ?? "other", amount: bill.total }];
  const byMode = new Map<PaymentMode, number>();
  for (const { mode, amount } of bill.payments) byMode.set(mode, round2((byMode.get(mode) ?? 0) + amount));
  return [...byMode].map(([mode, amount]) => ({ mode, amount }));
}

/** What the server keeps: the largest way of paying, and the parts when there are several. */
export function paidWith(payments: BillPayment[]): { paymentMode: PaymentMode; payments?: BillPayment[] } {
  const total = paymentsTotal(payments);
  const ways = paymentsOf({ payments, total });
  const main = ways.reduce((a, b) => (b.amount > a.amount ? b : a));
  return { paymentMode: main.mode, ...(payments.length > 1 ? { payments } : {}) };
}

/** Equal shares that add up exactly. Whole rupees when the total is whole: 100 in 3 is 34, 33, 33. */
export function equalShares(total: number, people: number): number[] {
  const unit = Number.isInteger(total) ? 1 : 100;
  const units = Math.round(total * unit);
  const each = Math.floor(units / people);
  return Array.from({ length: people }, (_, i) => (each + (i < units - each * people ? 1 : 0)) / unit);
}

export type PaymentRow = { mode: PaymentMode; amount: string; /** Typed by a person, so it isn't recalculated. */ fixed?: boolean };

/** Shares what is left between the rows nobody typed an amount into. */
export function balanceRows(rows: PaymentRow[], total: number): PaymentRow[] {
  const typed = round2(rows.reduce((sum, row) => sum + (row.fixed ? Number(row.amount) || 0 : 0), 0));
  const free = rows.filter((row) => !row.fixed).length;
  if (!free) return rows;
  const shares = equalShares(Math.max(round2(total - typed), 0), free);
  return rows.map((row) => (row.fixed ? row : { ...row, amount: String(shares.shift()) }));
}
