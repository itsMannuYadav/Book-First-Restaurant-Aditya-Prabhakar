import { beforeAll, describe, expect, it } from "vitest";
import { discountPercent, overLimit } from "@/lib/pos/reasons";
import { tableActionSchema, billOrdersSchema } from "@/lib/pos/schemas";
import { createDb, OWNER, RIVAL } from "./db";

const CASHIER = "00000000-0000-4000-8000-000000000005";
const MANAGER = "00000000-0000-4000-8000-000000000006";
const owner = { uid: OWNER };
let db: Awaited<ReturnType<typeof createDb>>;

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`
    insert into auth.users (id, email) values ('${CASHIER}', 'c@x'), ('${MANAGER}', 'm@x');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values
      ('${CASHIER}', 'r1', '${OWNER}', 'Kiran', 'cashier', '{"orders":true,"billing":true}'),
      ('${MANAGER}', 'r1', '${OWNER}', 'Meera', 'manager', '{"orders":true,"billing":true,"menu":true}');
    insert into public.money_log (restaurant_id, kind, ref_id, label, amount, reason, made_by) values ('r1', 'void', 'b1', 'INV-1', 500, 'Billed twice', 'Kiran');
  `);
});

describe("discount limit", () => {
  it("compares rupees and percent the same way", () => {
    expect(discountPercent({ type: "percent", value: 12 }, 500)).toBe(12);
    expect(discountPercent({ type: "amount", value: 50 }, 500)).toBe(10);
    expect(overLimit(discountPercent({ type: "amount", value: 33.33 }, 333.3), 10)).toBe(false);
    expect(overLimit(10.5, 10)).toBe(true);
    expect(overLimit(1, 0)).toBe(true);
  });

  it("is the owner's to set, and the cashier's to read", async () => {
    await db.as(owner, "insert into public.staff_limits (restaurant_id, cashier_discount) values ('r1', 10)");
    expect(await db.as({ uid: CASHIER, staff: true }, "select cashier_discount from public.staff_limits")).toHaveLength(1);
    expect(await db.as({ uid: RIVAL }, "select * from public.staff_limits")).toHaveLength(0);
    await db.as({ uid: CASHIER, staff: true }, "update public.staff_limits set cashier_discount = 100");
    await db.as({ uid: MANAGER, staff: true }, "delete from public.staff_limits");
    expect(await db.as(owner, "select cashier_discount::float as n from public.staff_limits")).toEqual([{ n: 10 }]);
    await expect(db.as("anon", "select * from public.staff_limits")).rejects.toThrow(/permission/);
  });
});

describe("reasons", () => {
  it("are read by the owner and managers, and changed by nobody", async () => {
    const read = (who: { uid: string; staff?: boolean }) => db.as(who, "select reason from public.money_log");
    expect(await read(owner)).toHaveLength(1);
    expect(await read({ uid: MANAGER, staff: true })).toHaveLength(1);
    expect(await read({ uid: CASHIER, staff: true })).toHaveLength(0);
    expect(await read({ uid: RIVAL })).toHaveLength(0);
    await expect(db.as(owner, "delete from public.money_log")).rejects.toThrow(/permission/);
    await expect(db.as(owner, "update public.money_log set reason = ''")).rejects.toThrow(/permission/);
  });

  it("can't be skipped by cancelling from the browser", async () => {
    await db.as(owner, "update public.orders set status = 'confirmed' where id = 'o1'");
    await expect(db.as(owner, "update public.orders set status = 'cancelled' where id = 'o1'")).rejects.toThrow(/Refresh this page/);
    await db.as("service", "update public.orders set status = 'cancelled' where id = 'o1'");
  });

  it("are asked for, but older pages still get through", () => {
    expect(tableActionSchema.parse({ action: "cancel", restaurantId: "r1", orderIds: ["o1"], reason: " Took too long " })).toMatchObject({ reason: "Took too long" });
    expect(tableActionSchema.safeParse({ action: "cancel", restaurantId: "r1", orderIds: ["o1", "o2"] }).success).toBe(false);
    expect(tableActionSchema.safeParse({ action: "close", restaurantId: "r1", orderIds: ["o1"] }).success).toBe(true);
    expect(billOrdersSchema.safeParse({ restaurantId: "r1", orderIds: ["o1"], discount: { type: "percent", value: 5 } }).success).toBe(true);
  });
});
