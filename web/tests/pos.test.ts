import { describe, expect, it } from "vitest";
import { buildTabs, isOpenOrder, tabState } from "@/features/pos/lib/tabs";
import { billsCsv, buildReport } from "@/features/reports/lib/report";
import { addDays, istBounds, istDay, istHour } from "@/features/reports/lib/days";
import { practiceStep } from "@/features/pos/lib/practice";
import { sampleBill, sampleOrder } from "@/features/demo/sample";
import { addToCart, changeQuantity } from "@/features/pos/components/order-pad";
import { sampleItems } from "@/features/demo/sample";

const line = { id: "d", name: "Dosa", price: 80, quantity: 2 };
const order = (more: Parameters<typeof sampleOrder>[1]) => sampleOrder([line], { tableId: "t1", tableLabel: "Table 1", ...more });
const now = Date.now();
const tables = [
  { id: "t1", label: "Table 1", isActive: true },
  { id: "t2", label: "Table 2", isActive: true },
];

describe("table tabs", () => {
  it("keeps a served table open until it is paid, but only where tables are billed", () => {
    const served = order({ status: "completed" });
    expect(isOpenOrder(served, true, now)).toBe(true);
    expect(isOpenOrder(served, false, now)).toBe(false);
    expect(isOpenOrder({ ...served, closedAt: "2026-01-01" }, true, now)).toBe(false);
  });

  it("lets go of a tab forgotten since yesterday", () => {
    expect(isOpenOrder(order({ status: "completed", minutesAgo: 60 * 20 }), true, now)).toBe(false);
  });

  it("adds rounds up, and leaves an unaccepted order off the bill", () => {
    const orders = [order({}), order({}), order({ status: "pending", source: "guest" })];
    const [one, two] = buildTabs({ tables, orders, bills: [], billsTables: true, now }).tables;
    expect([one.orders.length, one.unbilled.length, one.waiting.length]).toEqual([3, 2, 1]);
    expect([tabState(one), tabState(two)]).toEqual(["new", "free"]);
  });

  it("shows a billed table to a waiter who cannot read bills", () => {
    const orders = [order({ status: "completed", billId: "b1" })];
    const [one] = buildTabs({ tables, orders, bills: [], billsTables: true, now }).tables;
    expect(tabState(one)).toBe("billed");
  });

  it("still shows a table that was deleted while guests were eating", () => {
    const { tables: shown } = buildTabs({ tables: [tables[1]], orders: [order({})], bills: [], billsTables: true, now });
    expect(shown.map((x) => x.label)).toEqual(["Table 2", "Table 1"]);
  });

  it("keeps prepaid takeaway on the counter until it is handed over", () => {
    const paid = order({ orderType: "takeaway", closedAt: "2026-01-01", customerName: "Asha" });
    const at = (o: typeof paid) => buildTabs({ tables, orders: [o], bills: [], billsTables: true, now }).counter.map((x) => x.label);
    expect(at(paid)).toEqual(["Asha"]);
    expect(at({ ...paid, status: "completed" })).toEqual([]);
  });
});

describe("order pad", () => {
  it("counts the same choice up and drops a line at zero", () => {
    const item = sampleItems.find((x) => x.variants.length)!;
    let cart = addToCart(addToCart([], item, item.variants[0]), item, item.variants[0]);
    cart = addToCart(cart, item, item.variants[1]);
    expect(cart.map((l) => l.quantity)).toEqual([2, 1]);
    cart = changeQuantity(cart, cart[1].key, -1);
    expect(cart).toHaveLength(1);
  });
});

describe("practice", () => {
  it("always knows the next thing to do", () => {
    const step = (open: string | null, orders: ReturnType<typeof order>[], bills: Parameters<typeof practiceStep>[0]["bills"]) =>
      practiceStep({ open, tabs: buildTabs({ tables, orders, bills, billsTables: true, now }).tables, bills });
    const bill = (status: "finalized" | "paid") => sampleBill(1, [], { type: "amount", value: 0 }, { at: "2026-01-01", status });
    expect([step(null, [], []), step("t1", [], []), step("t1", [order({})], []), step(null, [order({})], [bill("finalized")]), step(null, [], [bill("paid")])]).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("days in India", () => {
  it("counts a sale after midnight in India on the new day", () => {
    expect(istDay("2026-12-21T19:00:00Z")).toBe("2026-12-22");
    expect(istHour("2026-12-21T19:00:00Z")).toBe(0);
    expect(istHour("2026-12-21T07:45:00Z")).toBe(13);
    expect(istBounds("2026-12-22", "2026-12-22")).toEqual({ start: "2026-12-21T18:30:00.000Z", end: "2026-12-22T18:30:00.000Z" });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("sales report", () => {
  const at = "2026-12-22T08:00:00Z";
  const none = { type: "amount" as const, value: 0 };
  const dosa = [{ name: "Dosa", quantity: 2, unitPrice: 80 }];
  const bills = [
    sampleBill(1, dosa, none, { at, status: "paid", paidAt: at, paymentMode: "cash" }),
    sampleBill(2, dosa, { type: "percent", value: 50 }, { at, status: "paid", paidAt: at, paymentMode: "upi" }),
    sampleBill(3, dosa, none, { at }),
    sampleBill(4, dosa, none, { at, status: "void", customerName: "=HYPERLINK(1)" }),
  ];

  it("counts only money received, and lists the rest apart", () => {
    const r = buildReport(bills, [order({ closedBy: "Ravi" })]);
    expect([r.sales, r.bills, r.average]).toEqual([252, 2, 126]);
    expect(r.byMode).toEqual({ cash: 168, upi: 84, card: 0, other: 0, credit: 0 });
    expect(r.dishes).toEqual([{ name: "Dosa", quantity: 4, amount: 320 }]);
    expect([r.unpaid.count, r.voided.count, r.unbilled]).toEqual([1, 1, { count: 1, amount: 160 }]);
    expect(r.taxable + r.cgst + r.sgst + r.roundOff).toBe(r.sales);
  });

  it("never lets a customer's name run as a formula", () => {
    expect(billsCsv(bills)).toContain("'=HYPERLINK(1)");
  });
});
