import { paymentsOf } from "@/features/billing/lib/payments";
import { round2 } from "@/features/billing/lib/bill-calcs";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { channelName } from "@/lib/channels/names";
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
  /** Received for older credit: not new sales. */
  paidBack: number;
  byDay: Array<{ day: string; sales: number; bills: number }>;
  byHour: Array<{ hour: number; sales: number }>;
  dishes: Array<{ name: string; quantity: number; amount: number }>;
  /** Zomato, Swiggy: money the apps hold, so never part of `sales`. */
  apps: Array<{ channel: string; count: number; amount: number }>;
  /** Who took the orders that were billed. "" is the owner, null a guest's own phone. Before discount and tax. */
  people: Array<{ name: string | null; orders: number; amount: number }>;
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
export function buildReport(bills: Bill[], closed: OwnerOrderView[], cancelled: OwnerOrderView[] = [], appOrders: OwnerOrderView[] = [], served: OwnerOrderView[] = [], paidBack: CreditPaid[] = []): SalesReport {
  const paid = bills.filter((bill) => bill.status === "paid");
  const sum = <T,>(list: T[], pick: (row: T) => number) => round2(list.reduce((total, row) => total + pick(row), 0));
  const total = (list: Bill[]) => ({ count: list.length, amount: sum(list, (b) => b.total) });

  const byMode: SalesReport["byMode"] = { cash: 0, upi: 0, card: 0, other: 0, credit: 0 };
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

  const taken = appOrders.filter((o) => o.status === "confirmed" || o.status === "ready" || o.status === "completed");
  const apps = [...new Set(taken.map((o) => o.channel ?? ""))].map((channel) => {
    const own = taken.filter((o) => o.channel === channel);
    return { channel, count: own.length, amount: sum(own, (o) => o.total) };
  });

  const people = new Map<string | null, { orders: number; amount: number }>();
  for (const order of served) {
    const name = order.source === "guest" ? null : (order.takenBy ?? "");
    const row = people.get(name) ?? { orders: 0, amount: 0 };
    people.set(name, { orders: row.orders + 1, amount: round2(row.amount + order.total) });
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
    paidBack: sum(paidBack, (p) => p.amount),
    byDay: [...days].map(([day, row]) => ({ day, ...row })).sort((a, b) => a.day.localeCompare(b.day)),
    byHour: [...hours].map(([hour, amount]) => ({ hour, sales: amount })).sort((a, b) => a.hour - b.hour),
    dishes: [...dishes].map(([name, row]) => ({ name, ...row })).sort((a, b) => b.amount - a.amount),
    apps: apps.sort((a, b) => b.amount - a.amount),
    people: [...people].map(([name, row]) => ({ name, ...row })).sort((a, b) => b.amount - a.amount),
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

/** One row per bill, the way an accountant files GST. `branches`: names by id, for a file covering several. */
export function billsCsv(bills: Bill[], branches?: Map<string, string>): string {
  const head = [
    ...(branches ? ["Branch"] : []),
    "Bill no", "Date", "Status", "Table", "Customer", "Phone", "Customer GSTIN",
    "Items total", "Discount", "Taxable", "GST %", "CGST", "SGST", "Round off", "Total", "Paid by",
    "Cash", "UPI", "Card", "Other", "Khata",
  ];
  const rows = [...bills]
    .sort((a, b) => (branches ? a.restaurantId.localeCompare(b.restaurantId) : 0) || (a.deviceNumber ?? 0) - (b.deviceNumber ?? 0) || (a.billNumber ?? 0) - (b.billNumber ?? 0))
    .map((b) => {
      const paid = b.status === "paid" ? paymentsOf(b) : [];
      const by = (mode: PaymentMode) => paid.find((p) => p.mode === mode)?.amount ?? 0;
      return [
      ...(branches ? [branches.get(b.restaurantId) ?? ""] : []),
      b.billLabel, istDay(b.finalizedAt || b.createdAt), b.status, b.tableLabel ?? "", b.customerName ?? "", b.customerPhone ?? "",
      b.customerGstin ?? "", b.subtotal, b.discount.amount, round2(b.subtotal - b.discount.amount), b.tax.rate, b.tax.cgstAmount,
      b.tax.sgstAmount, b.roundOff, b.total, paid.map((p) => p.mode).join(" + "),
      by("cash"), by("upi"), by("card"), by("other"), by("credit"),
      ];
    });
  return csv([head, ...rows]);
}

/** One row per Zomato or Swiggy order, to tick off against what the app pays out. */
export function appOrdersCsv(orders: OwnerOrderView[]): string {
  const rows = [...orders]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((o) => [
      channelName(o.channel ?? ""), o.channelRef ?? "", istDay(o.createdAt),
      new Date(o.createdAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }),
      o.status, o.total, o.items.map((item) => `${item.quantity} x ${item.name}`).join("; "),
    ]);
  return csv([["App", "Order no", "Date", "Time", "Status", "Total", "Items"], ...rows]);
}

export function csv(rows: Array<Array<string | number>>): string {
  // The mark at the start makes Excel read ₹ and Indian names correctly.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

export function saveCsv(kind: string, from: string, to: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${kind}-${from}${to === from ? "" : `-to-${to}`}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MODE_LABEL: Record<PaymentMode, string> = { cash: "Cash", upi: "UPI", card: "Card", other: "Other", credit: "Khata" };
/** The ways worth a line: the usual three, and the rest once used. */
export const modesOf = (report: Pick<SalesReport, "byMode">) =>
  (["cash", "upi", "card", "other", "credit"] as const).filter((mode) => (mode !== "other" && mode !== "credit") || report.byMode[mode] > 0);

export const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
