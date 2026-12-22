import { describe, expect, it } from "vitest";
import { applyOps, assertSendable, billPayload, deviceLabel, offlineBill, offlineOrder, orderPayload, type Op, type OpWork } from "@/features/pos/lib/outbox";
import { sampleItems, sampleOrder, sampleRestaurant } from "@/features/demo/sample";
import { sameLines } from "@/lib/orders/price-items";
import { financialYearKey } from "@/constants/billing";
import { offlineBillSchema, staffOrderSchema } from "@/lib/pos/schemas";
import type { Bill, OwnerOrderView } from "@/types";

const at = "2026-12-22T10:00:00.000Z";
const later = "2026-12-22T10:20:00.000Z";
const restaurant = { ...sampleRestaurant, gstin: "29ABCDE1234F1Z5", taxRate: 5 };
const table = restaurant.tables[0];
const dish = sampleItems.find((x) => !x.variants.length && x.isAvailable)!;
const wrap = (work: OpWork, when = at): Op => ({ uid: "u", restaurantId: "r", at: when, ...work });
const input = (quantity: number) => ({ type: "dine_in" as const, tableId: table.id, items: [{ id: dish.id, quantity }], key: crypto.randomUUID() });
const take = (quantity = 1) => {
  const given = input(quantity);
  const order = offlineOrder(restaurant, sampleItems, given, "Ravi", at);
  return { order, op: wrap({ kind: "order", order, input: given }) };
};
const billFor = (orders: OwnerOrderView[], paymentMode?: "cash") => {
  const numbered = { device: 3, number: 12, fyKey: "2627" };
  const bill = offlineBill(restaurant, orders, { orderIds: orders.map((o) => o.id), discount: { type: "percent", value: 10 }, paymentMode, key: crypto.randomUUID() }, numbered, "u", later);
  return { bill, op: wrap({ kind: "bill", bill, orderIds: orders.map((o) => o.id), orderType: "dine_in", ...numbered }, later) as Extract<Op, { kind: "bill" }> };
};
const empty = { orders: [], bills: [], calls: [] };

describe("working without internet", () => {
  it("prices an order from the saved menu, in a form the server accepts", () => {
    const { order, op } = take(2);
    expect(order).toMatchObject({ total: dish.price * 2, status: "confirmed", tableLabel: table.label, takenBy: "Ravi" });
    const sent = staffOrderSchema.parse(orderPayload(op as Extract<Op, { kind: "order" }>));
    expect(sent.offline?.lines[0].price).toBe(dish.price);
  });

  it("refuses a sold-out dish or a missing table on the spot", () => {
    const soldOut = sampleItems.map((x) => ({ ...x, isAvailable: false }));
    expect(() => offlineOrder(restaurant, soldOut, input(1), "", at)).toThrow();
    expect(() => offlineOrder(restaurant, sampleItems, { ...input(1), tableId: "gone" }, "", at)).toThrow(/Choose a table/);
  });

  it("bills two rounds as one line with this device's number, within GST's 16 characters", () => {
    const { bill, op } = billFor([take(1).order, take(2).order], "cash");
    expect(bill.lineItems).toHaveLength(1);
    expect(bill.lineItems[0].quantity).toBe(3);
    expect(bill).toMatchObject({ billLabel: "D3-2627-0012", status: "paid", paidAt: later });
    expect(offlineBillSchema.parse(billPayload(op)).total).toBe(bill.total);
    expect(deviceLabel(9999, "2627", 9999).length).toBeLessThanOrEqual(16);
  });

  it("catches a mistyped phone number before it can block the queue", () => {
    const { op } = billFor([take().order]);
    expect(() => assertSendable({ ...op, bill: { ...op.bill, customerPhone: "call me" } })).toThrow(/valid phone/);
  });

  it("shows waiting work on the floor, and frees a table once paid", () => {
    const { order, op } = take();
    const { bill, op: billOp } = billFor([order]);
    const billed = applyOps(empty, [op, billOp]);
    expect(billed.orders[0]).toMatchObject({ billId: bill.id, status: "confirmed" });
    const pay = wrap({ kind: "pay", billId: bill.id, billLabel: bill.billLabel, total: bill.total, mode: "upi" }, later);
    const paid = applyOps(empty, [op, billOp, pay]);
    expect(paid.orders[0]).toMatchObject({ status: "completed", closedAt: later });
    expect(paid.bills[0]).toMatchObject({ status: "paid", paymentMode: "upi" });
    // The same answer from the server with the same work on top changes nothing.
    expect(applyOps(paid, [op, billOp, pay])).toEqual(paid);
  });

  it("shows one bill when the server had made it under its own number", () => {
    const { order, op } = take();
    const { bill, op: billOp } = billFor([order]);
    const online: Bill = { ...bill, id: "server", clientKey: bill.id, billLabel: "INV-2627-0009", deviceNumber: undefined };
    const pay = wrap({ kind: "pay", billId: bill.id, billLabel: bill.billLabel, total: bill.total, mode: "cash" }, later);
    const floor = applyOps({ orders: [{ ...order, billId: "server" }], bills: [online], calls: [] }, [op, billOp, pay]);
    expect(floor.bills.map((b) => [b.id, b.status])).toEqual([["server", "paid"]]);
    expect(floor.orders[0]).toMatchObject({ billId: "server", closedAt: later });
  });

  it("never lets old news undo newer: status, moves and other devices' bills", () => {
    const base = sampleOrder([{ id: "d", name: "Dosa", price: 80, quantity: 1 }], { tableId: "t1", tableLabel: "Table 1", status: "completed", billId: "other", closedAt: at });
    const floor = applyOps({ orders: [base], bills: [], calls: [] }, [
      wrap({ kind: "status", orderId: base.id, to: "ready" }),
      wrap({ kind: "move", orderIds: [base.id], toTableId: "t2", tableLabel: "Table 2" }),
      wrap({ kind: "close", orderIds: [base.id], by: "x" }),
    ]);
    expect(floor.orders[0]).toEqual(base);
  });

  it("notices a price that changed, whatever the order of the lines", () => {
    const a = { id: "a", name: "A", price: 10, quantity: 1 };
    const b = { id: "b", name: "B", price: 20, quantity: 2 };
    expect(sameLines([a, b], [b, a])).toBe(true);
    expect(sameLines([a, b], [a, { ...b, price: 25 }])).toBe(false);
  });

  it("starts the new financial year at midnight in India", () => {
    const ist = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3600_000);
    expect(financialYearKey(ist("2027-03-31T18:29:00Z"))).toBe("2627");
    expect(financialYearKey(ist("2027-03-31T18:31:00Z"))).toBe("2728");
  });
});
