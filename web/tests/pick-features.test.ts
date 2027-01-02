import { beforeAll, describe, expect, it } from "vitest";
import { MODULE_PRESETS, normalizeModules } from "@/constants/modules";
import { ADD_ON_KEYS, ADD_ONS, addToBasket, basketTime, canTry, effectiveModules, needsOf, placesAllowed, quoteBasket, takeFromBasket, withNeeds, type BillingCycle } from "@/constants/plan";
import { staffModules } from "@/constants/staff";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const DAY = 86_400_000;
const now = Date.parse("2027-01-10T06:00:00.000Z");
const at = (days: number, from = now) => new Date(from + days * DAY).toISOString();
const NONE = MODULE_PRESETS.menu_only;
const price = (keys: AddOnKey[], addOns: AddOnStates, { cycle = "monthly", places, modules = NONE }: { cycle?: BillingCycle; places?: number; modules?: OwnerModules } = {}) => {
  const time = basketTime(keys, cycle, null, { addOns, modules: effectiveModules(modules, addOns, now), places }, now);
  return { ...quoteBasket(keys, cycle, null, time), until: time.until, placesAfter: time.placesAfter };
};

describe("picking features one by one", () => {
  it("lists each after what it needs", () => {
    expect(ADD_ON_KEYS).toHaveLength(12);
    for (const key of ADD_ON_KEYS) for (const need of needsOf(key)) expect(ADD_ON_KEYS.indexOf(need)).toBeLessThan(ADD_ON_KEYS.indexOf(key));
    expect(withNeeds(["recipes"])).toEqual(["orders", "stock", "recipes"]);
    expect(withNeeds(["khata", "online"])).toEqual(["billing", "khata", "online"]);
  });

  it("stops an extra while the one it needs is off, and brings it back after", () => {
    const addOns: AddOnStates = { orders: { trialEndsAt: at(-1) }, stock: { paidUntil: at(20) }, recipes: { paidUntil: at(20) } };
    expect(effectiveModules(NONE, addOns, now)).toMatchObject({ orders: false, stock: false, recipes: false });
    expect(effectiveModules(NONE, { ...addOns, orders: { paidUntil: at(20) } }, now)).toMatchObject({ orders: true, stock: true, recipes: true });
  });

  it("leaves accounts from before as they were", () => {
    const old = normalizeModules({ menu: true, orders: true, billing: false, staff: false });
    expect(effectiveModules(old, {}, now)).toMatchObject({ orders: true, stock: true, kitchen: true, bookings: true, recipes: true, khata: false, reports: false, online: false, branches: false });
    expect(effectiveModules(normalizeModules({ billing: true }), {}, now)).toMatchObject({ khata: true, customers: true, reports: true, online: true });
  });

  it("puts what is needed in the basket, and takes out what can't work alone", () => {
    expect(addToBasket([], "recipes", {}, NONE)).toEqual(["orders", "stock", "recipes"]);
    expect(takeFromBasket(["orders", "billing", "stock", "recipes"], "orders", {}, NONE)).toEqual(["billing"]);
    const paid: AddOnStates = { orders: { paidUntil: new Date(Date.now() + 20 * DAY).toISOString() } };
    const on = effectiveModules(NONE, paid);
    expect(addToBasket([], "stock", paid, on)).toEqual(["stock"]);
    expect(canTry("stock", paid, on)).toBe(true);
    const ended: AddOnStates = { orders: { trialEndsAt: at(-400) } };
    expect(canTry("stock", ended, effectiveModules(NONE, ended))).toBe(false);
  });

  it("gives staff an extra only with the work it belongs to", () => {
    const waiter = staffModules("waiter", MODULE_PRESETS.full);
    expect(waiter).toMatchObject({ orders: true, khata: false, customers: false, reports: false, staff: false, branches: false });
    expect(staffModules("cashier", MODULE_PRESETS.full)).toMatchObject({ khata: true, staff: false });
    expect(staffModules("cashier", { ...MODULE_PRESETS.full, khata: false }).khata).toBe(false);
  });
});

describe("the price of a basket", () => {
  it("is the sum, less 10% for two and 20% for three", () => {
    const ended = Object.fromEntries(ADD_ON_KEYS.map((key) => [key, { trialEndsAt: at(-5) }])) as AddOnStates;
    expect(price(["orders"], ended)).toMatchObject({ total: 299 });
    expect(price(["orders", "stock"], ended)).toMatchObject({ subtotal: 398, discount: 40, total: 358 });
    expect(price([...ADD_ON_KEYS], ended).subtotal).toBe(ADD_ON_KEYS.reduce((sum, key) => sum + ADD_ONS[key].monthly, 0));
    expect(price(["orders", "billing", "staff"], ended, { cycle: "halfyear" })).toMatchObject({ total: 2388, until: "2027-07-10T06:00:00.000Z" });
  });

  it("ends everything on the day of the last one to start, at no extra charge", () => {
    const addOns: AddOnStates = { orders: { trialEndsAt: at(2) }, billing: { trialEndsAt: at(12) } };
    const both = price(["orders", "billing"], addOns);
    expect(both).toMatchObject({ total: 448, until: "2027-02-22T06:00:00.000Z" });
  });

  it("charges a later extra only for the days until the shared date, with what is paid counting", () => {
    // 31 days left on the plan; stock's 14 free days come first.
    const addOns: AddOnStates = { orders: { paidUntil: "2027-02-10T06:00:00.000Z" }, billing: { paidUntil: "2027-02-10T06:00:00.000Z" } };
    const q = price(["stock"], addOns);
    expect(q.until).toBe("2027-02-10T06:00:00.000Z");
    expect(q.subtotal).toBe(Math.round((99 * 17) / 30));
    expect(q).toMatchObject({ count: 3, discount: Math.round(q.subtotal * 0.2) });
  });

  it("takes the next month too when the shared date is close", () => {
    const q = price(["stock"], { orders: { paidUntil: at(15) } });
    expect(q.until).toBe("2027-02-25T06:00:00.000Z");
    expect(q.subtotal).toBe(Math.round(99 * (1 + 1 / 30)));
    // Free days that run past the shared date come off.
    const later = price(["stock"], { orders: { paidUntil: at(8) } });
    expect(later.until).toBe("2027-02-18T06:00:00.000Z");
    expect(later.subtotal).toBe(Math.round(99 * (1 - 6 / 30)));
    for (let left = 1; left < 200; left++) expect(price(["stock"], { orders: { paidUntil: at(left) } }).total).toBeGreaterThan(0);
  });

  it("renews from the shared date, and never takes paid days away", () => {
    const addOns: AddOnStates = { orders: { paidUntil: at(3) }, billing: { paidUntil: at(3) } };
    const q = price(["orders", "billing"], addOns, { cycle: "halfyear" });
    expect(q).toMatchObject({ subtotal: 498 * 5, until: "2027-07-13T06:00:00.000Z" });
    expect(Date.parse(q.until)).toBeGreaterThan(Date.parse(at(3)));
  });

  it("counts each restaurant", () => {
    const ended: AddOnStates = { branches: { trialEndsAt: at(-5) } };
    expect(price(["branches"], ended, { places: 3 })).toMatchObject({ total: 349 * 3, placesAfter: 3 });
    const paid: AddOnStates = { branches: { paidUntil: "2027-02-10T06:00:00.000Z", places: 1 } };
    const more = price(["branches"], paid);
    expect(more).toMatchObject({ placesAfter: 2, until: "2027-02-10T06:00:00.000Z", total: 349 });
    expect(placesAllowed({ ...NONE, branches: true }, { branches: { paidUntil: at(9999), places: 2 } })).toBe(3);
    expect(placesAllowed(NONE, {})).toBe(1);
    expect(placesAllowed({ ...NONE, branches: true }, {})).toBe(5);
  });
});

describe("the same rules in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const set = (modules: Partial<OwnerModules>, addOns: AddOnStates = {}) =>
    db.as("service", "update public.users set modules = $2, add_ons = $3 where uid = $1", [OWNER, JSON.stringify(modules), JSON.stringify(addOns)]);
  const has = async (mod: string) => (await db.as("service", "select public.account_has_module($1, $2) as r", [OWNER, mod]))[0].r;
  const ahead = (days: number) => new Date(Date.now() + days * DAY).toISOString();
  const all = MODULE_PRESETS.full;

  beforeAll(async () => {
    db = await createDb();
  });

  it("agree with the code for every feature", async () => {
    const cases: Array<[Partial<OwnerModules>, AddOnStates]> = [
      [{ menu: true, orders: true, billing: true, staff: true }, {}],
      [{ menu: true, orders: true, billing: false, staff: false }, {}],
      [{ ...NONE }, { stock: { paidUntil: ahead(5) }, recipes: { manual: true } }],
      [{ ...NONE }, { orders: { trialEndsAt: ahead(5) }, stock: { paidUntil: ahead(5) }, recipes: { manual: true }, khata: { paidUntil: ahead(5) } }],
      [{ ...all }, { billing: { paidUntil: ahead(-1) } }],
      [{ ...all, orders: false }, {}],
    ];
    for (const [modules, addOns] of cases) {
      await set(modules, addOns);
      const expected = effectiveModules(normalizeModules(modules), addOns);
      // Until an old account is written down, its second restaurant is allowed.
      for (const key of ADD_ON_KEYS) if (key !== "branches" || "branches" in modules) expect([key, await has(key)]).toEqual([key, expected[key]]);
    }
  });

  it("lock each feature's own data and leave billing alone", async () => {
    await set({ ...all, khata: false, customers: false, stock: false, kitchen: false, bookings: false, reports: false });
    const me = { uid: OWNER };
    for (const sql of ["cash_state('r1')", "credit_state('r1')", "customer_card('r1', '9876543210')", "loyalty_save('r1', true, 5, 'amount', 50, 0)", "stock_add('r1', 'Dal', 'plate', 5, 0, 0, 'i1')"])
      await expect(db.as(me, `select public.${sql}`), sql).rejects.toThrow();
    await expect(db.as(me, "insert into public.bookings (id, restaurant_id, name, party, at) values ('b', 'r1', 'A', 2, now())")).rejects.toThrow();
    await expect(db.as(me, "insert into public.kitchen_stations (restaurant_id, stations) values ('r1', '[]')")).rejects.toThrow();
    expect(await db.as(me, "select * from public.stock_left('r1')")).toEqual([]);
    expect((await db.as(me, "select public.can_take_bills('r1') as r"))[0].r).toBe(true);
    await set(all);
    expect((await db.as(me, "select public.cash_state('r1') as r"))[0].r).toBeTruthy();
    await db.as(me, "insert into public.kitchen_stations (restaurant_id, stations) values ('r1', '[]')");
  });

  it("counts stock only while stock is on, and ingredients need recipes", async () => {
    const me = { uid: OWNER };
    await set({ ...all, recipes: false });
    const [{ id }] = await db.as(me, "select public.stock_add('r1', 'Dal plates', 'plate', 10, 0, 0, 'i1') as id");
    await expect(db.as(me, "select public.stock_add('r1', 'Oil', 'kg', 10)")).rejects.toThrow("Recipes and food cost");
    await expect(db.as(me, "select public.stock_set_recipe('i1', '[]')")).rejects.toThrow("Recipes and food cost");
    const sell = (order: string) =>
      db.as("service", "insert into public.orders (id, restaurant_id, short_code, table_id, table_label, total, access_token_hash, client_idempotency_key, status, items) values ($1, 'r1', $1, 't1', 'Table 1', 1, 'h', $1, 'confirmed', '[{\"id\":\"i1\",\"quantity\":2}]')", [order]);
    const left = async () => Number((await db.as("service", "select quantity from public.stock_items where id = $1", [id]))[0].quantity);
    await sell("s1");
    expect(await left()).toBe(8);
    const short = "select * from public.stock_short('r1', '[{\"id\":\"i1\",\"quantity\":50}]')";
    expect(await db.as("service", short)).toHaveLength(1);
    await set({ ...all, stock: false });
    await sell("s2");
    expect(await left()).toBe(8);
    expect(await db.as("service", short)).toHaveLength(0);
    // Cancelled later: nothing was taken, so nothing comes back.
    await set(all);
    await db.as("service", "update public.orders set status = 'cancelled' where id = 's2'");
    expect(await left()).toBe(8);
  });

  it("works for as many restaurants as the plan has", async () => {
    const open = async (id: string) => (await db.as("service", "select public.place_open($1) as r", [id]))[0].r;
    await set({ ...all, branches: false });
    const [first, second] = (await db.as("service", "select id from public.restaurants where owner_id = $1 order by branch_number", [OWNER])).map((r) => String(r.id));
    expect([await open(first), await open(second)]).toEqual([true, false]);
    await db.as("service", "update public.restaurants set ordering_enabled = true where owner_id = $1", [OWNER]);
    const on = await db.as("service", "select id from public.restaurants where owner_id = $1 and ordering_enabled", [OWNER]);
    expect(on.map((r) => r.id)).toEqual([first]);
    const add = (uid: string) => db.as({ uid }, "insert into public.restaurants (id, owner_id, name, slug) values (gen_random_uuid()::text, $1, 'New', gen_random_uuid()::text)", [uid]);
    await expect(add(OWNER)).rejects.toThrow("plan");
    await expect(add(RIVAL)).resolves.toBeDefined();
    await set(all, { branches: { paidUntil: ahead(5), places: 1 } });
    expect(await open(second)).toBe(true);
    await expect(add(OWNER)).rejects.toThrow("plan");
    await set(all, { branches: { paidUntil: ahead(5), places: 2 } });
    expect((await db.as("service", "select public.places_allowed($1) as n", [OWNER]))[0].n).toBe(3);
  });

  it("keeps a waiter out of the khata", async () => {
    await set(all);
    await expect(db.as({ uid: WAITER, staff: true }, "select public.credit_state('r1')")).rejects.toThrow("can't");
  });

  it("ends a payment on the shared day, once, and never buys nothing", async () => {
    const plan = async () => (await db.as("service", "select add_ons from public.users where uid = $1", [OWNER]))[0].add_ons as Record<string, { paidUntil: string; places?: number }>;
    const make = (id: string, until: string, starts: object, places: number | null = null) =>
      db.as("service", "insert into public.platform_payments (id, owner_uid, add_ons, months, amount, until, starts, places) values ($1, $2, $3, 1, 100, $4, $5, $6)", [id, OWNER, `{${Object.keys(starts).join(",")}}`, until, JSON.stringify(starts), places]);
    const pay = async (id: string) => (await db.as("service", "select public.platform_paid($1, $1, 100) as r", [id]))[0].r;
    await set(NONE, { orders: { trialEndsAt: ahead(2) }, billing: { trialEndsAt: ahead(12) } });
    const until = ahead(42);
    const starts = { orders: ahead(2), billing: ahead(12) };
    await make("first", until, starts);
    await make("twice", until, starts);
    expect(await pay("first")).toBe("paid");
    let now = await plan();
    expect([now.orders.paidUntil, now.billing.paidUntil]).toEqual([until, until]);
    expect(await pay("first")).toBe("already");
    // The same basket paid again from another tab: a second helping of time.
    expect(await pay("twice")).toBe("paid");
    now = await plan();
    expect(Date.parse(now.orders.paidUntil)).toBe(Date.parse(until) + 40 * DAY);
    expect(Date.parse(now.billing.paidUntil)).toBe(Date.parse(until) + 30 * DAY);
    await make("more", ahead(50), { branches: ahead(0) }, 2);
    expect(await pay("more")).toBe("paid");
    expect((await plan()).branches).toMatchObject({ places: 2 });
  });
});
