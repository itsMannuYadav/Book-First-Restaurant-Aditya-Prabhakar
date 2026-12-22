import { beforeAll, describe, expect, it } from "vitest";
import { phoneKey, stampLine, stampsText } from "@/features/customers/lib/customers";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const CASHIER = "00000000-0000-4000-8000-000000000005";
const owner = { uid: OWNER };
const cashier = { uid: CASHIER, staff: true };
const ASHA = "98765 01234";
const KEY = "919876501234";
type Db = Awaited<ReturnType<typeof createDb>>;
type Card = { name: string; visits: number; stamps: number; offers: boolean; loyalty: { visits: number } | null };
type List = { people: Array<Card & { phone: string; spent: number; rewards: number; lastDay: string }>; rewards: { count: number; value: number } };

let db: Db;
let n = 0;
const one = async <T,>(sql: string, params: unknown[] = [], who: Parameters<Db["as"]>[0] = owner) => Object.values((await db.as(who, sql, params))[0] ?? {})[0] as T;
const card = (phone = ASHA, who: Parameters<Db["as"]>[0] = cashier) => one<Card>("select public.customer_card('r1', $1)", [phone], who);
const list = (who: Parameters<Db["as"]>[0] = owner) => one<List>("select public.customer_list('r1')", [], who);
const loyalty = (active: boolean, visits = 2, kind = "amount", value = 100, min = 0) =>
  one("select public.loyalty_save('r1', $1, $2, $3, $4, $5)", [active, visits, kind, value, min]);

async function order(total = 300) {
  const id = `c${++n}`;
  await db.as("service", `insert into public.orders (id, restaurant_id, short_code, table_id, table_label, items, total, status, access_token_hash, client_idempotency_key)
    values ($1, 'r1', $1, 't1', 'Table 1', $2, $3, 'confirmed', 'h', $1)`, [id, JSON.stringify([{ id: "i1", name: "Dal", price: total, quantity: 1 }]), total]);
  return id;
}
/** A bill through the same function the counter uses, then moved back some days. */
async function bill({ phone = ASHA, name = "", total = 300, daysAgo = 0, reward = false, mode = "cash" as string | null } = {}) {
  const id = await order(total);
  const made = await one<{ id: string; total: number; reward: boolean }>(
    "select public.bill_orders_once($1, 'r1', $2, $2, $3, $4, $5, $6, '2627')",
    [`key${n}`, OWNER, [id], JSON.stringify({ type: "amount", value: 0, ...(reward ? { reward: true } : {}) }), JSON.stringify({ name, phone }), mode],
    "service",
  );
  if (daysAgo) await db.as("service", "update public.bills set finalized_at = now() - make_interval(days => $2), created_at = now() - make_interval(days => $2) where id = $1", [made.id, daysAgo]);
  return made;
}
/** Loyalty that has been running for a while. */
const running = () => db.as("service", "update public.loyalty set since = current_date - 60 where restaurant_id = 'r1'");
const clear = () => db.pg.exec("delete from public.bills; delete from public.customers; delete from public.loyalty;");

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`
    insert into auth.users (id, email) values ('${CASHIER}', 'c@x');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values ('${CASHIER}', 'r1', '${OWNER}', 'Kiran', 'cashier', '{"orders":true,"billing":true}');
    update public.restaurants set tables = '[{"id":"t1","label":"Table 1","isActive":true}]' where id = 'r1';
  `);
});

describe("phone numbers", () => {
  it("reads one number the same way in the app and the database", async () => {
    const same = ["9876501234", "98765 01234", "+91 98765-01234", "09876501234", "00919876501234", "919876501234"];
    const none = ["", "12345", "9999999999", "+91 9999999999", "0000000000", "1234567890", "9876543210", "98765012345678901", "abc"];
    for (const text of [...same, ...none, "+971 50 123 4567", "+1 415 555 0100", " 0 98765 01234 "]) {
      expect([text, await one("select public.phone_key($1)", [text], "service")]).toEqual([text, phoneKey(text)]);
    }
    expect(same.map(phoneKey)).toEqual(same.map(() => KEY));
    expect(none.map(phoneKey)).toEqual(none.map(() => ""));
    expect(phoneKey("+971 50 123 4567")).toBe("971501234567");
  });
});

describe("customer list", () => {
  it("comes from paid bills: one visit a day, voids left out", async () => {
    await bill({ daysAgo: 9, name: "Asha", total: 200 });
    await bill({ daysAgo: 9, phone: "+919876501234", total: 100 });
    await bill({ daysAgo: 1, name: "Table 1", total: 300 });
    await bill({ phone: "9988776655", mode: null });
    await bill({ phone: "", total: 50 });
    const wrong = await bill({ total: 999 });
    await db.as("service", "update public.bills set status = 'void' where id = $1", [wrong.id]);
    const { people } = await list();
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ phone: KEY, name: "Asha", visits: 2, spent: 600, stamps: 0, offers: false });
    expect(await card()).toMatchObject({ name: "Asha", visits: 2, loyalty: null });
    expect(await card("9988776655")).toMatchObject({ visits: 0 });
    expect(await card("98765")).toBeNull();
  });

  it("shows bills and favourite dishes", async () => {
    const detail = await one<{ bills: unknown[]; dishes: Array<{ name: string; count: number }> }>("select public.customer_detail('r1', $1)", [KEY]);
    expect(detail.bills).toHaveLength(3);
    expect(detail.dishes).toEqual([{ name: "Dal", count: 3 }]);
  });

  it("keeps the list from cashiers, waiters, rivals and guests", async () => {
    const waiter = { uid: WAITER, staff: true };
    for (const who of [cashier, waiter, { uid: RIVAL }]) {
      await expect(list(who)).rejects.toThrow("Only the owner or a manager");
      await expect(one("select public.customer_detail('r1', $1)", [KEY], who)).rejects.toThrow("Only the owner or a manager");
      await expect(one("select public.customer_save('r1', $1, 'x', '', true)", [KEY], who)).rejects.toThrow("Only the owner or a manager");
      await expect(one("select public.loyalty_save('r1', true, 1, 'percent', 100, 0)", [], who)).rejects.toThrow("Only the owner");
    }
    for (const who of [waiter, { uid: RIVAL }]) await expect(card(ASHA, who)).rejects.toThrow("can't see");
    for (const who of ["anon", cashier] as const) {
      await expect(db.as(who, "select * from public.customers")).rejects.toThrow("permission denied");
      await expect(db.as(who, "select * from public.customer_rows('r1')")).rejects.toThrow("permission denied");
      await expect(db.as(who, "select public.customer_forget('r1', $1)", [KEY])).rejects.toThrow("permission denied");
    }
    await expect(card(ASHA, "anon")).rejects.toThrow("permission denied");
  });

  it("remembers a yes to offers, a name and a note", async () => {
    await one("select public.customer_offers('r1', $1, true)", [ASHA], cashier);
    await one("select public.customer_save('r1', $1, 'Asha Rao', 'No onion', true)", [KEY]);
    expect((await list()).people[0]).toMatchObject({ name: "Asha Rao", note: "No onion", offers: true });
    await one("select public.customer_offers('r1', $1, false)", [ASHA], cashier);
    expect((await list()).people[0]).toMatchObject({ name: "Asha Rao", offers: false });
  });

  it("forgets a person but keeps the bills", async () => {
    await db.as("service", "select public.customer_forget('r1', $1)", [KEY]);
    expect((await list()).people).toHaveLength(0);
    const [left] = await db.as<{ n: number; total: string; named: number }>("service",
      "select count(*)::int as n, sum(total) as total, count(*) filter (where customer_phone <> '' or customer_name = 'Asha')::int as named from public.bills where status = 'paid'");
    expect(left).toMatchObject({ n: 4, named: 0 });
    expect(Number(left.total)).toBe(650);
  });
});

describe("loyalty card", () => {
  it("counts from the day it is switched on, and gives the reward once", async () => {
    await clear();
    await bill({ daysAgo: 5 });
    await loyalty(true);
    expect(await card()).toMatchObject({ visits: 1, stamps: 0, loyalty: { visits: 2 } });
    await running();
    expect((await card()).stamps).toBe(1);
    await expect(bill({ reward: true })).rejects.toThrow("isn't ready");
    await bill({ daysAgo: 2 });
    await bill({ daysAgo: 2 });
    expect((await card()).stamps).toBe(2);

    const paid = await bill({ reward: true, total: 300 });
    expect([Number(paid.total), paid.reward]).toEqual([200, true]);
    expect(await card()).toMatchObject({ visits: 3, stamps: 0 });
    await expect(bill({ reward: true })).rejects.toThrow("just used");
    expect((await list()).rewards).toEqual({ count: 1, value: 100 });

    // Voided: the guest has the reward back.
    await db.as("service", "update public.bills set status = 'void' where id = $1", [paid.id]);
    expect((await card()).stamps).toBe(2);
  });

  it("is used up as soon as the bill is made, before it is paid", async () => {
    const waiting = await bill({ reward: true, mode: null });
    expect((await card()).stamps).toBe(0);
    await expect(bill({ reward: true })).rejects.toThrow("just used");
    await db.as("service", "update public.bills set status = 'void' where id = $1", [waiting.id]);
  });

  it("answers a retry with the same bill", async () => {
    const made = await bill({ reward: true });
    const again = await one<{ id: string; reward: boolean }>("select public.bill_orders_once($1, 'r1', $2, $2, $3, '{\"reward\":true}', '{}', 'cash', '2627')", [`key${n}`, OWNER, ["c1"]], "service");
    expect(again).toMatchObject({ id: made.id, reward: true });
    await db.as("service", "update public.bills set status = 'void' where id = $1", [made.id]);
  });

  it("uses the owner's reward, not what the counter sends, and skips small bills", async () => {
    await loyalty(true, 2, "percent", 50, 250);
    expect((await card()).stamps).toBe(2);
    await db.as("service", "update public.bills set total = 100 where restaurant_id = 'r1' and finalized_at < now() - interval '4 days'");
    expect((await card()).stamps).toBe(1);
    await loyalty(true, 1, "percent", 50, 250);
    expect(Number((await bill({ reward: true, total: 300 })).total)).toBe(150);
  });

  it("starts a new card when switched off and on again", async () => {
    await loyalty(false);
    expect(await card()).toMatchObject({ stamps: 0, loyalty: null });
    await expect(bill({ reward: true })).rejects.toThrow("isn't ready");
    await loyalty(true);
    expect((await card()).stamps).toBe(0);
  });

  it("can't be faked from a browser", async () => {
    await db.as(owner, `insert into public.bills (id, restaurant_id, owner_id, status, customer_phone, line_items, discount, reward)
      values ('fake', 'r1', $1, 'draft', $2, '[{"id":"1","name":"x","quantity":1,"unitPrice":10}]', '{"type":"amount","value":5,"reward":true}', true)`, [OWNER, ASHA]);
    await db.as(owner, "update public.bills set reward = true where id = 'fake'");
    expect(await one("select reward from public.bills where id = 'fake'")).toBe(false);
    for (const bad of ([[true, 0, "amount", 10, 0], [true, 5, "percent", 101, 0], [true, 5, "amount", 0, 0], [true, 5, "gift", 1, 0]] as Array<Parameters<typeof loyalty>>)) {
      await expect(loyalty(...bad)).rejects.toThrow("Check the numbers");
    }
  });
});

describe("loyalty wording", () => {
  it("writes one visit as one", () => {
    const card = (visits: number) => ({ phone: KEY, name: "", note: "", offers: false, visits: 1, stamps: 0, loyalty: { active: true, visits, kind: "amount" as const, value: 100, minBill: 0 } });
    expect(stampsText(0, 1)).toBe("Loyalty card: 0 of 1 visit");
    expect(stampsText(2, 5)).toBe("Loyalty card: 2 of 5 visits");
    expect(stampLine(card(1), "₹")).toContain("0 of 1 visit. Then");
    expect(stampLine(card(5), "₹")).toContain("0 of 5 visits. Then");
  });
});
