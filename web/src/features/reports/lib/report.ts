import { paymentsOf } from "@/features/billing/lib/payments";
import { round2 } from "@/features/billing/lib/bill-calcs";
import { istDay, istHour } from "@/features/reports/lib/days";
import type { Bill, OwnerOrderView, PaymentMode } from "@/types";

export type SalesReport = {
  sales: number;
  bills: number;
  average: number;
  /** Before discount and tax. */
  items: number;
  discounts: number;
  taxable: number;
  cgst: number;
  sgst: number;
  roundOff: number;
  byMode: Record<PaymentMode, number>;
  byDay: Array<{ day: string; sales: number; bills: number }>;
  byHour: Array<{ hour: number; sales: number }>;
  dishes: Array<{ name: string; quantity: number; amount: number }>;
  /** Bills given and not paid. */
  unpaid: { count: number; amount: number };
  /** What an owner checks when the cash doesn't add up. */
  voided: { count: number; amount: number };
  unbilled: { count: number; amount: number };
  /** Saved without internet, and something about it doesn't add up. */
  toCheck: Bill[];
  /** Accepted, then cancelled. */
  cancelled: { count: number; amount: number };
};

/** `bills` and `closed` are already limited to the days being reported. */
export function buildReport(bills: Bill[], closed: OwnerOrderView[], cancelled: OwnerOrderView[] = []): SalesReport {
  const paid = bills.filter((bill) => bill.status === "paid");
  const sum = <T,>(list: T[], pick: (row: T) => number) => round2(list.reduce((total, row) => total + pick(row), 0));
  const total = (list: Bill[]) => ({ count: list.length, amount: sum(list, (b) => b.total) });

  const byMode: SalesReport["byMode"] = { cash: 0, upi: 0, card: 0, other: 0 };
  const days = new Map<string, { sales: number; bills: number }>();
  const hours = new Map<number, number>();
  const dishes = new Map<string, { quantity: number; amount: number }>();
  for (const bill of paid) {
    for (const { mode, amount } of paymentsOf(bill)) byMode[mode] = round2(byMode[mode] + amount);
    const at = bill.paidAt || bill.createdAt;
    const day = days.get(istDay(at)) ?? { sales: 0, bills: 0 };
    days.set(istDay(at), { sales: round2(day.sales + bill.total), bills: day.bills + 1 });
    hours.set(istHour(at), round2((hours.get(istHour(at)) ?? 0) + bill.total));
    for (const line of bill.lineItems) {
      const dish = dishes.get(line.name) ?? { quantity: 0, amount: 0 };
      dishes.set(line.name, { quantity: round2(dish.quantity + line.quantity), amount: round2(dish.amount + line.amount) });
    }
  }

  const sales = sum(paid, (b) => b.total);
  return {
    sales,
    bills: paid.length,
    average: paid.length ? Math.round(sales / paid.length) : 0,
    items: sum(paid, (b) => b.subtotal),
    discounts: sum(paid, (b) => b.discount.amount),
    taxable: sum(paid, (b) => b.subtotal - b.discount.amount),
    cgst: sum(paid, (b) => b.tax.cgstAmount),
    sgst: sum(paid, (b) => b.tax.sgstAmount),
    roundOff: sum(paid, (b) => b.roundOff),
    byMode,
    byDay: [...days].map(([day, row]) => ({ day, ...row })).sort((a, b) => a.day.localeCompare(b.day)),
    byHour: [...hours].map(([hour, amount]) => ({ hour, sales: amount })).sort((a, b) => a.hour - b.hour),
    dishes: [...dishes].map(([name, row]) => ({ name, ...row })).sort((a, b) => b.amount - a.amount),
    unpaid: total(bills.filter((b) => b.status === "finalized")),
    voided: total(bills.filter((b) => b.status === "void")),
    toCheck: bills.filter((b) => b.status !== "draft" && b.checks),
    unbilled: { count: closed.length, amount: sum(closed, (o) => o.total) },
    cancelled: { count: cancelled.length, amount: sum(cancelled, (o) => o.total) },
  };
}

/** A cell a spreadsheet can't mistake for a formula. */
function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One row per bill, the way an accountant files GST. */
export function billsCsv(bills: Bill[]): string {
  const head = [
    "Bill no", "Date", "Status", "Table", "Customer", "Phone", "Customer GSTIN",
    "Items total", "Discount", "Taxable", "GST %", "CGST", "SGST", "Round off", "Total", "Paid by",
    "Cash", "UPI", "Card", "Other",
  ];
  const rows = [...bills]
    .sort((a, b) => (a.deviceNumber ?? 0) - (b.deviceNumber ?? 0) || (a.billNumber ?? 0) - (b.billNumber ?? 0))
    .map((b) => {
      const paid = b.status === "paid" ? paymentsOf(b) : [];
      const by = (mode: PaymentMode) => paid.find((p) => p.mode === mode)?.amount ?? 0;
      return [
      b.billLabel, istDay(b.finalizedAt || b.createdAt), b.status, b.tableLabel ?? "", b.customerName ?? "", b.customerPhone ?? "",
      b.customerGstin ?? "", b.subtotal, b.discount.amount, round2(b.subtotal - b.discount.amount), b.tax.rate, b.tax.cgstAmount,
      b.tax.sgstAmount, b.roundOff, b.total, paid.map((p) => p.mode).join(" + "),
      by("cash"), by("upi"), by("card"), by("other"),
      ];
    });
  // The mark at the start makes Excel read ₹ and Indian names correctly.
  return `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
