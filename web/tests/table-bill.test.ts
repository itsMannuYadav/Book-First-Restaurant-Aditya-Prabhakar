import { describe, expect, it } from "vitest";
import { sampleBill, sampleOrder } from "@/features/demo/sample";
import { tableBill, visitOrders } from "@/lib/orders/table-bill";
import type { OwnerOrderView } from "@/types";

const NOW = Date.parse("2026-12-24T14:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const order = (id: string, change: Partial<OwnerOrderView> = {}, lines = [{ id: "i1", name: "Dal", price: 200, quantity: 1 }]): OwnerOrderView =>
  ({ ...sampleOrder(lines, { tableId: "t1", tableLabel: "Table 1", customerName: "Asha", customerPhone: "9876543210", guestNote: "secret" }), id, status: "confirmed", createdAt: at(-30), closedAt: undefined, billId: undefined, ...change });

describe("the table's bill, for its guests", () => {
  it("adds up what everyone ordered, with GST, and shows nobody's details", () => {
    const own = order("mine");
    const visit = visitOrders(own, [own, order("friend"), order("waiter", { status: "ready" }, [{ id: "i2", name: "Naan", price: 45, quantity: 2 }]), order("sent", { status: "pending" })], NOW);
    const bill = tableBill(own, visit, [], 5);
    expect(bill.bills).toHaveLength(1);
    expect(bill.bills[0].lines).toEqual([
      expect.objectContaining({ name: "Dal", quantity: 2 }),
      expect.objectContaining({ name: "Naan", quantity: 2 }),
    ]);
    expect(bill.bills[0]).toMatchObject({ id: "", subtotal: 490, tax: 24.5, total: 515, paid: false });
    expect(bill.waiting).toBe(true);
    expect(JSON.stringify(bill)).not.toMatch(/Asha|98765|secret/);
  });

  it("leaves out other tables, cancelled food, takeaway and forgotten orders", () => {
    const own = order("mine");
    const others = [order("t2", { tableId: "t2" }), order("no", { status: "cancelled" }), order("bag", { orderType: "takeaway" }), order("old", { status: "completed", createdAt: at(-17 * 60) }), order("paid", { closedAt: at(-5) })];
    expect(visitOrders(own, others, NOW).map((o) => o.id)).toEqual(["mine"]);
  });

  it("shows a guest who paid only their own bill, not the next guests' food", () => {
    const own = order("mine", { status: "completed", closedAt: at(-2), billId: "b1" });
    const visit = visitOrders(own, [order("next")], NOW);
    expect(visit).toEqual([own]);
    const paid = { ...sampleBill(1, [{ name: "Dal", quantity: 1, unitPrice: 200 }], { type: "percent", value: 10 }, { customerPhone: "9876543210", status: "paid", at: at(-2) }), id: "b1" };
    const bill = tableBill(own, visit, [paid], 5);
    expect(bill.bills).toEqual([expect.objectContaining({ id: "b1", paid: true, discount: 20, total: paid.total })]);
    expect(JSON.stringify(bill)).not.toContain("98765");
  });

  it("shows separate bills in order, and food ordered after them", () => {
    const own = order("mine", { billId: "b2" });
    const part = (n: number, status: "paid" | "finalized" | "void") => ({ ...sampleBill(n, [{ name: "Dal", quantity: 1, unitPrice: 100 }], { type: "amount", value: 0 }, { status, splitKey: "s", splitIndex: n, splitCount: 2, at: at(-9) }), id: `b${n}` });
    const bill = tableBill(own, [own, order("more")], [part(2, "finalized"), part(1, "paid"), part(3, "void")], 5);
    expect(bill.bills.map((b) => [b.id, b.paid, b.part?.index])).toEqual([["b1", true, 1], ["b2", false, 2], ["", false, undefined]]);
  });
});
