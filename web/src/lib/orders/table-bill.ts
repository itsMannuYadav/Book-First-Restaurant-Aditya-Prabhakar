import { computeTotals } from "@/features/billing/lib/bill-calcs";
import { isOpenOrder } from "@/features/pos/lib/tabs";
import type { Bill, GuestBill, GuestTableBill, OwnerOrderView } from "@/types";

/** Several rounds of the same dish are one line. */
function merged(orders: Pick<OwnerOrderView, "items">[]): GuestBill["lines"] {
  const lines = new Map<string, GuestBill["lines"][number]>();
  for (const item of orders.flatMap((o) => o.items)) {
    const key = `${item.id}\n${item.name}\n${item.detail ?? ""}\n${item.price}`;
    const line = lines.get(key);
    if (line) line.quantity += item.quantity;
    else lines.set(key, { id: item.id, name: item.name, detail: item.detail, price: item.price, quantity: item.quantity });
  }
  return [...lines.values()];
}

/** What isn't on a bill yet, with the tax it will get. */
export function runningBill(orders: Pick<OwnerOrderView, "items">[], taxRate: number, currency: string): GuestBill {
  const lines = merged(orders);
  const totals = computeTotals(
    lines.map((l, i) => ({ id: String(i), name: l.name, quantity: l.quantity, unitPrice: l.price, amount: l.price * l.quantity })),
    { type: "amount", value: 0 },
    taxRate,
    currency,
  );
  return { id: "", lines, subtotal: totals.subtotal, discount: 0, tax: totals.tax.amount, roundOff: totals.roundOff, total: totals.total, paid: false };
}

/** Only what is printed on the bill anyway; never whose it is. */
function madeBill(bill: Bill): GuestBill {
  return {
    id: bill.id,
    lines: bill.lineItems.map((l) => ({ id: "", name: l.name, price: l.unitPrice, quantity: l.quantity })),
    subtotal: bill.subtotal,
    discount: bill.discount.amount,
    tax: bill.tax.amount,
    roundOff: bill.roundOff,
    total: bill.total,
    paid: bill.status === "paid",
    ...(bill.splitKey ? { part: { index: bill.splitIndex ?? 1, count: bill.splitCount ?? 1 } } : {}),
  };
}

/**
 * Which orders at the table belong to this guest's visit. After they have paid
 * it is only their own, so nobody sees the next party's food.
 */
export function visitOrders(own: OwnerOrderView, atTable: OwnerOrderView[], now: number): OwnerOrderView[] {
  if (own.closedAt || !isOpenOrder(own, true, now)) return [own];
  const others = atTable.filter((o) => o.id !== own.id && o.orderType === "dine_in" && o.tableId === own.tableId && isOpenOrder(o, true, now) && !o.closedAt);
  return [own, ...others].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function tableBill(own: OwnerOrderView, visit: OwnerOrderView[], bills: Bill[], taxRate: number): GuestTableBill {
  const made = bills
    .filter((b) => b.status === "finalized" || b.status === "paid")
    .sort((a, b) => (a.finalizedAt ?? "").localeCompare(b.finalizedAt ?? "") || (a.splitIndex ?? 0) - (b.splitIndex ?? 0));
  const running = visit.filter((o) => !o.billId && !o.closedAt && o.status !== "pending");
  return {
    tableId: own.tableId,
    tableLabel: own.tableLabel,
    currency: own.currency,
    bills: [...made.map(madeBill), ...(running.length ? [runningBill(running, taxRate, own.currency)] : [])],
    waiting: visit.some((o) => o.status === "pending"),
  };
}
