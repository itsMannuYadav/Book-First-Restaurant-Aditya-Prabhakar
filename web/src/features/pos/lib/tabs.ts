import type { Bill, OwnerOrderView, RestaurantTable } from "@/types";

/** A finished, unpaid order stops holding its table after this long (a forgotten tab). */
const FORGET_AFTER_MS = 16 * 60 * 60 * 1000;

/**
 * Is this order still part of someone's visit? With billing, a dine-in order
 * stays on the table until it is paid. Without billing we can't know, so
 * serving it frees the table. Prepaid takeaway, and orders from Zomato and
 * Swiggy, stay until they are handed over.
 */
export function isOpenOrder(order: OwnerOrderView, billsTables: boolean, now: number): boolean {
  if (order.status === "declined" || order.status === "cancelled") return false;
  if (order.status === "completed") {
    return billsTables && !order.channel && !order.closedAt && now - Date.parse(order.createdAt) < FORGET_AFTER_MS;
  }
  return !order.closedAt || order.orderType !== "dine_in";
}

/** Everything one table, or one takeaway customer, has open right now. */
export type Tab = {
  /** Table id, or the order's id for takeaway and delivery. */
  id: string;
  label: string;
  counter: boolean;
  /** Where the table stands, e.g. "AC hall". */
  area?: string;
  /** Oldest first. */
  orders: OwnerOrderView[];
  /** Guest orders nobody has accepted yet. */
  waiting: OwnerOrderView[];
  /** Accepted and not on a bill: what "Bill & pay" covers. */
  unbilled: OwnerOrderView[];
  /** Bills handed over and not paid yet. */
  unpaidBills: Bill[];
  /** Before tax and discount. */
  total: number;
  since: string | null;
};

export type TabState = "free" | "new" | "open" | "ready" | "billed";

export function tabState(tab: Tab): TabState {
  if (tab.waiting.length) return "new";
  if (tab.orders.some((o) => o.status === "ready")) return "ready";
  if (tab.unbilled.length) return "open";
  // A waiter can't read bills, but the order says it is on one.
  if (tab.orders.some((o) => o.billId && !o.closedAt)) return "billed";
  return tab.orders.length ? "open" : "free";
}

function makeTab(id: string, label: string, counter: boolean, orders: OwnerOrderView[], bills: Map<string, Bill>): Tab {
  const sorted = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const unbilled = sorted.filter((o) => o.status !== "pending" && !o.billId && !o.closedAt && !o.channel);
  // Orders point at one bill; when it was split, the others belong here too.
  const own = new Set(sorted.flatMap((o) => (o.billId ? [o.billId] : [])));
  const splits = new Set([...own].flatMap((billId) => bills.get(billId)?.splitKey ?? []));
  const unpaidBills = [...bills.values()]
    .filter((bill) => bill.status === "finalized" && (own.has(bill.id) || (bill.splitKey && splits.has(bill.splitKey))))
    .sort((a, b) => (a.splitIndex ?? 0) - (b.splitIndex ?? 0));
  return {
    id,
    label,
    counter,
    orders: sorted,
    waiting: sorted.filter((o) => o.status === "pending"),
    unbilled,
    unpaidBills,
    total: sorted.reduce((sum, o) => sum + o.total, 0),
    since: sorted[0]?.createdAt ?? null,
  };
}

export function buildTabs(input: {
  tables: RestaurantTable[];
  orders: OwnerOrderView[];
  bills: Bill[];
  billsTables: boolean;
  now: number;
}): { tables: Tab[]; counter: Tab[] } {
  const bills = new Map(input.bills.map((bill) => [bill.id, bill]));
  const open = input.orders.filter((o) => isOpenOrder(o, input.billsTables, input.now));
  const seated = new Map<string, OwnerOrderView[]>();
  for (const order of open) {
    if (order.orderType === "dine_in") seated.set(order.tableId, [...(seated.get(order.tableId) ?? []), order]);
  }
  const tables = input.tables
    .filter((table) => table.isActive || seated.has(table.id))
    .map((table): Tab => ({ ...makeTab(table.id, table.label, false, seated.get(table.id) ?? [], bills), ...(table.area ? { area: table.area } : {}) }));
  // A table deleted mid-meal still owes money.
  const known = new Set(tables.map((tab) => tab.id));
  for (const [id, orders] of seated) {
    if (!known.has(id)) tables.push(makeTab(id, orders[0].tableLabel, false, orders, bills));
  }
  const counter = open
    .filter((o) => o.orderType !== "dine_in")
    .map((o) => makeTab(o.id, o.channel ? o.tableLabel : o.customerName || o.shortCode, true, [o], bills))
    .sort((a, b) => (a.since ?? "").localeCompare(b.since ?? ""));
  return { tables, counter };
}
