import { beforeAll, describe, expect, it } from "vitest";
import { cookingSince, isHeld, linesAt, makeKitchen, startHeld, tickets } from "@/features/orders/lib/kitchen";
import { applyOps, type Op } from "@/features/pos/lib/outbox";
import { kotLines } from "@/features/printing/lib/lines";
import type { OwnerOrderView } from "@/types";
import { createDb, OWNER, RIVAL } from "./db";

const at = "2026-12-23T10:00:00.000Z";
const line = (id: string, more = {}) => ({ id, name: id, price: 100, quantity: 1, ...more });
const order = (items: OwnerOrderView["items"]): OwnerOrderView => ({
  id: "o", restaurantId: "r1", shortCode: "AB12", tableId: "t1", tableLabel: "Table 1", items, currency: "₹", total: 300, status: "confirmed",
  source: "staff", orderType: "dine_in", createdAt: at, updatedAt: at, statusHistory: [{ status: "confirmed", at }],
});
const kitchen = makeKitchen(
  [{ id: "a", name: "Tandoor", categoryIds: ["breads"] }, { id: "b", name: "Bar", categoryIds: ["drinks"] }],
  [{ id: "naan", categoryId: "breads" }, { id: "cola", categoryId: "drinks" }, { id: "dal", categoryId: "mains" }],
);

describe("kitchen stations", () => {
  it("give each its own dishes, and forget none", () => {
    const o = order([line("naan"), line("dal"), line("deleted dish")]);
    expect(linesAt(kitchen, o, "a").map((x) => x.id)).toEqual(["naan"]);
    expect(tickets(kitchen, o, "Else").map((x) => [x.station, x.order.items.length])).toEqual([["Tandoor", 1], ["Else", 2]]);
    expect(tickets(null, o, "Else")).toEqual([{ order: o }]);
    expect(tickets(makeKitchen([], []), o, "Else")).toHaveLength(1);
    expect(JSON.stringify(kotLines(o, "Spice", "Tandoor"))).toContain("Tandoor");
  });
});

describe("serving later", () => {
  const held = order([line("dal", { later: true }), line("naan", { later: true })]);
  it("waits, then starts with its own clock", () => {
    expect(isHeld(held)).toBe(true);
    expect(isHeld({ ...held, status: "cancelled" })).toBe(false);
    expect(isHeld(order([line("dal", { later: true }), line("naan")]))).toBe(false);
    expect(JSON.stringify(kotLines(held))).toContain("Wait");
    const going = startHeld(held, "2026-12-23T10:30:00.000Z");
    expect(isHeld(going)).toBe(false);
    expect(JSON.stringify(going.items)).not.toContain("later");
    expect([cookingSince(held), cookingSince(going)]).toEqual([at, "2026-12-23T10:30:00.000Z"]);
    expect(JSON.stringify(kotLines(going))).not.toContain("Wait");
  });
  it("starts without internet too, once", () => {
    const op: Op = { uid: "u", restaurantId: "r1", at: "2026-12-23T10:30:00.000Z", kind: "start", orderId: "o" };
    const floor = applyOps({ orders: [held], bills: [], calls: [] }, [op, op]);
    expect(floor.orders[0].statusHistory).toHaveLength(2);
  });
});

describe("who sets stations", () => {
  const WAITER2 = "00000000-0000-4000-8000-000000000005";
  const MANAGER = "00000000-0000-4000-8000-000000000006";
  let db: Awaited<ReturnType<typeof createDb>>;
  beforeAll(async () => {
    db = await createDb();
    await db.pg.exec(`
      insert into auth.users (id, email) values ('${WAITER2}', 'c@x'), ('${MANAGER}', 'm@x');
      insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values
        ('${WAITER2}', 'r1', '${OWNER}', 'Ravi', 'waiter', '{"orders":true}'),
        ('${MANAGER}', 'r1', '${OWNER}', 'Meera', 'manager', '{"orders":true,"menu":true}');`);
  });
  it("is the owner and managers; everyone taking orders reads them", async () => {
    await db.as({ uid: MANAGER, staff: true }, `insert into public.kitchen_stations (restaurant_id, stations) values ('r1', '[{"id":"a"}]')`);
    const read = (who: { uid: string; staff?: boolean }) => db.as(who, "select stations from public.kitchen_stations");
    expect(await read({ uid: WAITER2, staff: true })).toHaveLength(1);
    expect(await read({ uid: OWNER })).toHaveLength(1);
    expect(await read({ uid: RIVAL })).toHaveLength(0);
    await db.as({ uid: WAITER2, staff: true }, "delete from public.kitchen_stations");
    expect(await read({ uid: OWNER })).toHaveLength(1);
    await expect(db.as("anon", "select * from public.kitchen_stations")).rejects.toThrow(/permission/);
  });
});
