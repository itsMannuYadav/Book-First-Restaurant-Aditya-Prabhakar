import { beforeAll, describe, expect, it, vi } from "vitest";
import { addNearby, finished, nearbyFor, openNearby, readOp } from "@/features/pos/lib/nearby-work";
import { applyOps, mergeOps, neededFirst, opId, withoutMoney, type Op } from "@/features/pos/lib/outbox";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const disk = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/lib/offline/db", () => ({
  kvGet: async (key: string) => disk.get(key),
  kvSet: async (key: string, value: unknown) => void disk.set(key, value),
}));

const at = (minute: number) => `2026-12-24T12:${String(minute).padStart(2, "0")}:00.000Z`;
const base = (minute: number) => ({ uid: "u", restaurantId: "r1", at: at(minute) });
const ORDER = "10000000-0000-4000-8000-000000000001";
const BILL = "20000000-0000-4000-8000-000000000001";
const line = { id: "d1", name: "Dosa", price: 100, quantity: 1 };
const order = (minute: number, id = ORDER): Op => ({
  ...base(minute),
  kind: "order",
  input: { key: id, type: "dine_in", tableId: "t1", items: [{ id: "d1", quantity: 1 }] },
  order: { id, restaurantId: "r1", shortCode: "AB23", tableId: "t1", tableLabel: "Table 1", items: [line], currency: "₹", total: 100, status: "confirmed", source: "staff", orderType: "dine_in", takenBy: "Ravi", createdAt: at(minute), updatedAt: at(minute), statusHistory: [] },
} as unknown as Op);
const bill = (minute: number): Op => ({
  ...base(minute),
  kind: "bill", orderIds: [ORDER], orderType: "dine_in", device: 1, number: 1, fyKey: "2627",
  bill: { id: BILL, restaurantId: "r1", status: "finalized", billLabel: "D1-2627-0001", currency: "₹", total: 100, customerPhone: "9876543210", customerName: "Asha", lineItems: [{ id: "li_1", name: "Dosa", quantity: 1, unitPrice: 100, amount: 100 }], discount: { type: "amount", value: 0, amount: 0 }, tax: { rate: 0 }, finalizedAt: at(minute) },
} as unknown as Op);
const pay = (minute: number): Op => ({ ...base(minute), kind: "pay", billId: BILL, billLabel: "D1-2627-0001", total: 100, mode: "cash" });
const empty = { orders: [], bills: [], calls: [] };

describe("work from other devices", () => {
  it("bills the right table even when a device's clock is slow", () => {
    const floor = applyOps(empty, mergeOps([pay(1), bill(2)], [order(9)]));
    expect(floor.orders[0].billId).toBe(BILL);
    expect(floor.orders[0].closedAt).toBeTruthy();
    expect(floor.bills[0].status).toBe("paid");
  });

  it("shows work once, however it arrives", () => {
    expect(mergeOps([order(1)], [order(1), bill(2)]).map((op) => op.kind)).toEqual(["order", "bill"]);
    expect(applyOps(empty, mergeOps([order(1)], [order(1)])).orders).toHaveLength(1);
    expect(opId(order(1))).not.toBe(opId(order(1, BILL)));
  });

  it("sends the order before the bill, and the bill before its payment", () => {
    const others = [bill(2), order(1), order(3, "10000000-0000-4000-8000-000000000002")];
    expect(neededFirst(pay(4), others).map((op) => op.kind)).toEqual(["order", "bill"]);
    expect(neededFirst(bill(2), others).map(opId)).toEqual([opId(order(1))]);
    expect(neededFirst({ ...base(5), kind: "status", orderId: ORDER, to: "ready" }, others)).toHaveLength(1);
    expect(neededFirst(order(6), others)).toEqual([]);
  });

  it("hides money and names from those who may not see bills, but not that the table is billed", () => {
    const hidden = withoutMoney(bill(2));
    expect(JSON.stringify([hidden, withoutMoney(pay(3))])).not.toMatch(/Asha|9876543210|"total":100|D1-2627-0001"[^}]*"total":100/);
    const read = readOp(JSON.parse(JSON.stringify(hidden)), "r1");
    expect(applyOps(empty, mergeOps([order(1)], [read!])).orders[0].billId).toBe(BILL);
  });

  it("ignores anything odd, or for another restaurant", () => {
    expect(readOp(JSON.parse(JSON.stringify(order(1))), "r1")).toMatchObject({ kind: "order" });
    expect(readOp(order(1), "r2")).toBeNull();
    for (const raw of [null, "x", {}, { ...order(1), kind: "delete" }, { ...order(1), at: "soon" }, { ...base(1), kind: "order" }, { ...base(1), kind: "bill" }, { ...base(1), kind: "close" }, { ...base(1), kind: "status", orderId: 5 }]) {
      expect(readOp(raw, "r1")).toBeNull();
    }
    expect(readOp({ ...order(1), stuck: "no", seq: 4 }, "r1")).not.toHaveProperty("stuck");
  });

  it("still has it after the page is opened again during the outage", async () => {
    const other = { ...order(1), at: new Date().toISOString() };
    await openNearby("r1", "u");
    addNearby(other);
    // Someone else signs in and out again: the same as a fresh page.
    await openNearby("r1", "someone");
    expect(await nearbyFor(bill(2))).toEqual([other]);
    expect(disk.get("nearby:r1:u")).toEqual([other]);
  });

  it("forgets work only once the server has what it is about", () => {
    const all = [order(1), bill(2), pay(3), { ...base(4), kind: "close", orderIds: ["other"] } as Op];
    const kinds = (held: Op[], saved: string[]) => all.filter((op) => finished(all, new Set(held.map(opId)), new Set(saved)).has(opId(op))).map((op) => op.kind);
    expect(kinds([], [])).toEqual(["close"]);
    expect(kinds([], [ORDER])).toEqual(["order", "close"]);
    expect(kinds([], [ORDER, BILL])).toEqual(["order", "bill", "pay", "close"]);
    expect(kinds([pay(3)], [ORDER, BILL])).toEqual(["order", "bill", "close"]);
  });
});

describe("devices finding each other", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  type Who = Parameters<typeof db.as>[0];
  const say = (who: Who, place = "r1", body = "") => db.as(who, "select public.device_say($1, 'device-one', '', 'hello', $2)", [place, body]);
  const see = (who: Who) => db.as(who, "select * from public.device_links order by id");
  beforeAll(async () => {
    db = await createDb();
  });

  it("only within the restaurant, and the database says who may see bills", async () => {
    await say({ uid: OWNER });
    await say({ uid: WAITER, staff: true });
    for (const who of [{ uid: RIVAL }, "anon"] as const) await expect(say(who)).rejects.toThrow();
    expect((await see({ uid: OWNER })).map((x) => x.billing)).toEqual([true, false]);
    expect(await see({ uid: WAITER, staff: true })).toHaveLength(2);
    expect(await see({ uid: RIVAL })).toHaveLength(0);
    await expect(see("anon")).rejects.toThrow();
    await expect(db.as({ uid: OWNER }, "insert into public.device_links (restaurant_id, from_id, kind, billing) values ('r1', 'device-two', 'hello', true)")).rejects.toThrow();
  });

  it("forgets the notes after two minutes", async () => {
    await db.as("service", "update public.device_links set created_at = now() - interval '3 minutes'");
    await say({ uid: OWNER });
    expect(await see({ uid: OWNER })).toHaveLength(1);
    await expect(say({ uid: OWNER }, "r1", "x".repeat(20001))).rejects.toThrow();
  });
});
