import { describe, expect, it } from "vitest";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { balanceRows, equalShares, paidWith, paymentsOf, paymentsTotal } from "@/features/billing/lib/payments";
import { splitBill } from "@/features/billing/lib/split-bill";
import { sampleBill, sampleItems, sampleOrder, sampleRestaurant } from "@/features/demo/sample";
import { applyOps, billLines, billPayload, offlineBill, type Op, type OpWork } from "@/features/pos/lib/outbox";
import { buildTabs } from "@/features/pos/lib/tabs";
import { billsCsv, buildReport } from "@/features/reports/lib/report";
import { offlineBillSchema } from "@/lib/pos/schemas";
import type { Bill } from "@/types";

const at = "2026-12-22T10:00:00.000Z";
const none = { type: "amount" as const, value: 0 };

describe("paying one bill in parts", () => {
  it("shares equally and always adds up", () => {
    expect(equalShares(100, 3)).toEqual([34, 33, 33]);
    expect(equalShares(2, 3)).toEqual([1, 1, 0]);
    expect(equalShares(10.01, 2)).toEqual([5.01, 5]);
    for (let total = 1; total < 400; total += 7.35) {
      const amount = Math.round(total * 100) / 100;
      for (const n of [2, 3, 7, 20]) expect(paymentsTotal(equalShares(amount, n).map((x) => ({ mode: "upi", amount: x })))).toBe(amount);
    }
  });
  it("shares what is left after a typed amount", () => {
    const rows = [{ mode: "cash", amount: "200", fixed: true }, { mode: "upi", amount: "" }, { mode: "card", amount: "" }] as const;
    expect(balanceRows([...rows], 505).map((r) => r.amount)).toEqual(["200", "153", "152"]);
    expect(balanceRows([...rows], 100).map((r) => r.amount)).toEqual(["200", "0", "0"]);
  });
  it("remembers each part, and counts each in its own column", () => {
    const paid = paidWith([{ mode: "cash", amount: 50 }, { mode: "upi", amount: 60 }, { mode: "cash", amount: 58 }]);
    expect(paid.paymentMode).toBe("cash");
    expect(paidWith([{ mode: "card", amount: 9 }])).toEqual({ paymentMode: "card" });
    const bill = sampleBill(1, [{ name: "Dosa", quantity: 2, unitPrice: 80 }], none, { at, status: "paid", paidAt: at, ...paid });
    expect(paymentsOf(bill)).toEqual([{ mode: "cash", amount: 108 }, { mode: "upi", amount: 60 }]);
    const report = buildReport([bill], []);
    expect(report.byMode).toEqual({ cash: 108, upi: 60, card: 0, other: 0, credit: 0 });
    expect(report.bills).toBe(1);
    expect(billsCsv([bill])).toContain("cash + upi,108,60,0,0");
  });
});

describe("separate bills", () => {
  const lines = [{ name: "Dosa", quantity: 3, unitPrice: 80 }, { name: "Tea", quantity: 2, unitPrice: 25 }];

  it("puts each dish where it was placed and drops empty bills", () => {
    const parts = splitBill(lines, [[2, 0, 1], [0, 0, 2]], { type: "percent", value: 10 });
    expect(parts.map((p) => p.lines.map((l) => `${l.quantity} ${l.name}`))).toEqual([["2 Dosa"], ["1 Dosa", "2 Tea"]]);
    expect(parts.every((p) => p.discount.value === 10)).toBe(true);
  });
  it("shares a fixed discount without losing a paisa", () => {
    for (const value of [1, 33.33, 100, 290, 5000]) {
      const parts = splitBill(lines, [[1, 1, 1], [1, 1, 0]], { type: "amount", value });
      const off = parts.map((p) => computeTotals(normalizeLineItems(p.lines), p.discount, 5, "₹").discount.amount);
      expect(Math.round(off.reduce((a, b) => a + b, 0) * 100) / 100).toBe(Math.min(value, 290));
    }
  });

  const restaurant = { ...sampleRestaurant, gstin: "29ABCDE1234F1Z5", taxRate: 5 };
  const table = restaurant.tables[0];
  const wrap = (work: OpWork): Op => ({ uid: "u", restaurantId: "r", at, ...work });
  const setup = () => {
    const order = sampleOrder([{ id: sampleItems[0].id, name: "Dosa", price: 80, quantity: 2 }], { tableId: table.id, tableLabel: table.label, status: "confirmed" });
    const splitKey = crypto.randomUUID();
    const keys = [crypto.randomUUID() as string, crypto.randomUUID() as string];
    const ops = keys.map((key, i) => {
      const numbered = { device: 1, number: i + 1, fyKey: "2627" };
      const bill = offlineBill(restaurant, [order], { orderIds: [order.id], discount: none, key }, numbered, "u", at, {
        lines: [{ ...billLines([order])[0], quantity: 1 }], splitKey, index: i + 1, count: 2,
      });
      return wrap({ kind: "bill", bill, orderIds: [order.id], orderType: "dine_in", partIds: keys, ...numbered }) as Extract<Op, { kind: "bill" }>;
    });
    const pay = (bill: Bill) => wrap({ kind: "pay", billId: bill.id, billLabel: bill.billLabel, total: bill.total, mode: "cash" });
    return { order, ops, pay };
  };
  const tabOf = (floor: { orders: ReturnType<typeof sampleOrder>[]; bills: Bill[] }) =>
    buildTabs({ tables: restaurant.tables, orders: floor.orders, bills: floor.bills, billsTables: true, now: Date.parse(at) }).tables.find((x) => x.id === table.id)!;

  it("are sent with their place in the split", () => {
    const { ops } = setup();
    expect(offlineBillSchema.parse(billPayload(ops[1])).split).toMatchObject({ index: 2, count: 2 });
  });
  it("show together on the table, which frees up after the last payment", () => {
    const { order, ops, pay } = setup();
    const base = { orders: [order], bills: [], calls: [] };
    expect(tabOf(applyOps(base, ops)).unpaidBills.map((b) => b.splitIndex)).toEqual([1, 2]);
    // Paid in either order, the table waits for the other one.
    for (const [first, second] of [[0, 1], [1, 0]]) {
      const one = applyOps(base, [...ops, pay(ops[first].bill)]);
      expect(tabOf(one).unpaidBills.map((b) => b.id)).toEqual([ops[second].bill.id]);
      const both = applyOps(base, [...ops, pay(ops[first].bill), pay(ops[second].bill)]);
      expect(both.orders[0].closedAt).toBe(at);
      expect(applyOps(both, [...ops, pay(ops[first].bill), pay(ops[second].bill)])).toEqual(both);
    }
  });
  it("stay right when the server already has the first, paid, and the second is still waiting", () => {
    const { order, ops, pay } = setup();
    // The server lists unpaid bills only, so the paid one is missing there.
    const floor = applyOps({ orders: [{ ...order, billId: ops[0].bill.id }], bills: [], calls: [] }, [ops[1]]);
    expect(tabOf(floor).unpaidBills.map((b) => b.id)).toEqual([ops[1].bill.id]);
    expect(applyOps(floor, [pay(ops[1].bill)]).orders[0].closedAt).toBe(at);
  });
});
