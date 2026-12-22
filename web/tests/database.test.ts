import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { effectiveModules, parseAddOns } from "@/constants/plan";
import { OWNER, RIVAL, WAITER, createDb } from "./db";

let db: Awaited<ReturnType<typeof createDb>>;
const owner = { uid: OWNER };
const rival = { uid: RIVAL };
const waiter = { uid: WAITER, staff: true };
const FULL = '{"menu":true,"orders":true,"billing":true,"staff":true}';
const past = new Date(Date.now() - 60_000).toISOString();
const future = new Date(Date.now() + 86_400_000).toISOString();

beforeAll(async () => {
  db = await createDb();
});
beforeEach(async () => {
  await db.pg.query("update public.users set add_ons = '{}', modules = $1, account_status = 'active' where uid = $2", [FULL, OWNER]);
});

describe("guests", () => {
  it("see published menus and nothing of a draft", async () => {
    expect((await db.as("anon", "select id from restaurants order by id")).map((r) => r.id)).toEqual(["r1", "r2"]);
    expect((await db.as("anon", "select id from menu_items")).map((r) => r.id)).toEqual(["i1"]);
  });
  it("can't read orders, bills, accounts or limits", async () => {
    for (const table of ["orders", "bills", "users", "staff", "staff_secrets", "rate_limits", "order_idempotency"]) {
      await expect(db.as("anon", `select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
  });
  it("can't change a price", async () => {
    await expect(db.as("anon", "update menu_items set price = 1")).rejects.toThrow(/permission denied/);
  });
});

describe("platform settings", () => {
  const save = (key: string, value: object) =>
    db.as("service", "select public.patch_platform_settings($1, $2)", [key, JSON.stringify(value)]);

  it("let guests read the public row only, and nobody but the server write", async () => {
    await save("public", { looksOn: false });
    await save("private", { aiDailyLimit: 5 });
    for (const caller of ["anon", owner] as const) {
      expect(await db.as(caller, "select key, value from platform_settings")).toEqual([{ key: "public", value: { looksOn: false } }]);
      await expect(db.as(caller, "update platform_settings set value = '{}'")).rejects.toThrow(/permission denied/);
      await expect(db.as(caller, "select public.patch_platform_settings('public', '{}')")).rejects.toThrow(/permission denied/);
      await expect(db.as(caller, "select * from public.library_photo_use()")).rejects.toThrow(/permission denied/);
    }
  });
  it("keep other settings when one changes", async () => {
    await save("public", { scanOn: false });
    const [row] = await db.as("service", "select value from platform_settings where key = 'public'");
    expect(row.value).toEqual({ looksOn: false, scanOn: false });
  });
  it("count the dishes using each library photo", async () => {
    await db.pg.query("update menu_items set image_url = '/dishes/dal-fry.webp'");
    expect(await db.as("service", "select image_url, dishes::int from public.library_photo_use()")).toEqual([
      { image_url: "/dishes/dal-fry.webp", dishes: 2 },
    ]);
  });
});

describe("another owner", () => {
  it("can't read or change this restaurant's data", async () => {
    expect(await db.as(rival, "select * from orders where restaurant_id = 'r1'")).toEqual([]);
    expect(await db.as(rival, "select * from restaurants where id = 'draft'")).toEqual([]);
    expect(await db.as(rival, "update menu_items set price = 1 where id = 'i1' returning id")).toEqual([]);
    await expect(db.as(rival, "insert into menu_items (restaurant_id, name) values ('r1', 'x')")).rejects.toThrow(/row-level security/);
  });
});

describe("owners", () => {
  it("can add a new restaurant and read it back", async () => {
    const rows = await db.as(owner, `insert into restaurants (id, owner_id, name, slug) values ('n1', '${OWNER}', 'New', 'new') returning id`);
    expect(rows).toEqual([{ id: "n1" }]);
  });
  it("can't give themselves a plan, approve themselves or change their email", async () => {
    for (const set of [`modules = '${FULL}'`, `add_ons = '{"orders":{"manual":true}}'`, "account_status = 'pending'", "email = 'boss@x'", "role = 'admin'"]) {
      await expect(db.as(rival, `update users set ${set}`)).rejects.toThrow(/can't change account/);
    }
  });
  it("can't delete a restaurant (its invoices would go with it)", async () => {
    expect(await db.as(owner, "delete from restaurants where id = 'r1' returning id")).toEqual([]);
  });
  it("can't switch ordering on without the add-on", async () => {
    await expect(db.as(rival, "update restaurants set ordering_enabled = true where id = 'r2'")).rejects.toThrow(/row-level security/);
  });
  it("can't rewrite an order's history or total", async () => {
    await expect(db.as(owner, "update orders set status = 'confirmed', total = 1 where id = 'o1'")).rejects.toThrow(/Only the order status/);
    const [row] = await db.as<{ status_history: { status: string }[] }>(owner, "update orders set status = 'confirmed', status_history = '[]' where id = 'o1' returning status_history");
    expect(row.status_history.map((h) => h.status)).toEqual(["pending", "confirmed"]);
  });
  it("can't fill the database", async () => {
    await expect(
      db.as(owner, "insert into menu_items (restaurant_id, name) select 'r1', 'x' from generate_series(1, 1501)"),
    ).rejects.toThrow(/limit of 1500 dishes/);
    await expect(db.as(owner, "update menu_items set description = repeat('x', 70000) where id = 'i1'")).rejects.toThrow(/too much text/);
    await expect(
      db.as(owner, `insert into restaurants (owner_id, slug) select '${OWNER}', 'many-' || n from generate_series(1, 6) n`),
    ).rejects.toThrow(/limit of 5 restaurants/);
  });
  it("can only upload into their own folder", async () => {
    const put = (name: string) => `insert into storage.objects (bucket_id, name) values ('restaurant-assets', '${name}')`;
    await db.as(owner, put("restaurants/r1/items/a.webp"));
    await expect(db.as(rival, put("restaurants/r1/items/b.webp"))).rejects.toThrow(/row-level security/);
  });
});

describe("plans", () => {
  const can = async (mod: string) => (await db.as<{ ok: boolean }>(owner, "select has_module($1) as ok", [mod]))[0].ok;
  const cases: [string, object, boolean][] = [
    ["never tried: keeps what the team set", {}, true],
    ["asked to pay only", { orders: { requestedAt: past } }, true],
    ["trial running", { orders: { trialEndsAt: future } }, true],
    ["trial over", { orders: { trialEndsAt: past } }, false],
    ["paid", { orders: { trialEndsAt: past, paidUntil: future } }, true],
    ["payment lapsed", { orders: { paidUntil: past } }, false],
    ["given by the team", { orders: { trialEndsAt: past, manual: true } }, true],
    ["taken away after a trial", { orders: { manual: false, paidUntil: null, trialEndsAt: past } }, false],
  ];
  it.each(cases)("%s", async (_name, addOns, expected) => {
    await db.pg.query("update public.users set add_ons = $1 where uid = $2", [JSON.stringify(addOns), OWNER]);
    expect(await can("orders")).toBe(expected);
    expect(effectiveModules(JSON.parse(FULL), parseAddOns(addOns)).orders).toBe(expected);
  });
  it("suspended accounts lose everything, their staff too", async () => {
    expect((await db.as(waiter, "select id from orders")).length).toBe(1);
    await db.pg.query("update public.users set account_status = 'suspended' where uid = $1", [OWNER]);
    expect(await can("menu")).toBe(false);
    expect(await db.as(waiter, "select id from orders")).toEqual([]);
  });
  it("staff stop working when the staff add-on ends, and never see bills as a waiter", async () => {
    await db.pg.query("update public.users set add_ons = $1 where uid = $2", [JSON.stringify({ staff: { trialEndsAt: past } }), OWNER]);
    expect(await db.as(waiter, "select id from orders")).toEqual([]);
    await expect(
      db.as(waiter, `insert into bills (restaurant_id, owner_id) values ('r1', '${OWNER}')`),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("bills", () => {
  const insert = (lines: unknown, discount: unknown, tax: unknown, extra = "") =>
    db.as<{ id: string; total: string; tax: { cgstAmount: number }; payment_mode: string | null; created_by_uid: string }>(
      owner,
      `insert into bills (restaurant_id, owner_id, line_items, discount, tax, total${extra ? ", payment_mode, created_by_uid, order_id" : ""})
       values ('r1', '${OWNER}', $1, $2, $3, 1${extra}) returning *`,
      [JSON.stringify(lines), JSON.stringify(discount), JSON.stringify(tax)],
    );
  const line = (quantity: number, unitPrice: number) => ({ id: "li_1", name: "Dal", quantity, unitPrice, amount: 0.01 });

  it("ignore a total sent by the browser", async () => {
    const [bill] = await insert([line(2, 120)], { type: "amount", value: 40 }, { rate: 5 }, `, 'cash', '${RIVAL}', 'o1'`);
    expect(Number(bill.total)).toBe(210);
    expect(bill.payment_mode).toBeNull();
    expect(bill.created_by_uid).toBe(OWNER);
  });
  it("are worked out again when finalized, and numbered without gaps", async () => {
    const [a] = await insert([line(1, 100)], { type: "amount", value: 0 }, { rate: 0 });
    // Even a row someone managed to alter behind the trigger's back.
    await db.pg.query("update public.bills set total = 1, subtotal = 1 where id = $1", [a.id]);
    const run = (id: string, actor = OWNER) =>
      db.as<{ b: { total: number; bill_number: number; status: string } }>("service", "select finalize_bill($1, $2, '2026-27') as b", [id, actor]);
    await expect(run(a.id, RIVAL)).rejects.toThrow(/another account/);
    const [{ b }] = await run(a.id);
    expect(b).toMatchObject({ total: 100, status: "finalized", bill_number: 1 });
    await expect(run(a.id)).rejects.toThrow(/already finalized/);
    expect(await db.as(owner, "update bills set notes = 'x' where id = $1 returning id", [a.id])).toEqual([]);
    expect(await db.as(owner, "delete from bills where id = $1 returning id", [a.id])).toEqual([]);
    const [second] = await insert([line(1, 5)], {}, {});
    expect((await run(second.id))[0].b.bill_number).toBe(2);
  });
  it("can't point at another restaurant's order, or be finalized from the browser", async () => {
    await expect(insert([line(1, 1)], {}, {}, ", null, null, 'o2'")).rejects.toThrow(/another restaurant/);
    await expect(db.as(owner, "select finalize_bill('x', $1, 'y')", [OWNER])).rejects.toThrow(/permission denied/);
  });
  it("come to the same paisa in the app and in the database", async () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const cases = Array.from({ length: 400 }, () => ({
      lines: Array.from({ length: 1 + Math.floor(random() * 4) }, () =>
        line(random() < 0.3 ? Math.round(random() * 5000) / 1000 : 1 + Math.floor(random() * 9), Math.round(random() * 90000) / 100)),
      discount: { type: random() < 0.5 ? ("percent" as const) : ("amount" as const), value: Math.round(random() * 12000) / 100 },
      rate: [0, 5, 12, 18, 2.5, 140][Math.floor(random() * 6)],
    }));
    cases.push({ lines: [line(1, 10.075), line(3, 0.335)], discount: { type: "percent", value: 12.5 }, rate: 5 });
    const { rows } = await db.pg.query<{ t: { subtotal: number; total: number; tax: object; discount: object } }>(
      "select bill_totals(c -> 'lines', c -> 'discount', jsonb_build_object('rate', c -> 'rate')) as t from jsonb_array_elements($1::jsonb) with ordinality x(c, n) order by n",
      [JSON.stringify(cases)],
    );
    rows.forEach(({ t }, i) => {
      const { subtotal, total, tax, discount } = computeTotals(normalizeLineItems(cases[i].lines), cases[i].discount, cases[i].rate);
      expect({ subtotal: t.subtotal, total: t.total, tax: t.tax, discount: t.discount }).toEqual({ subtotal, total, tax, discount });
    });
  });
});

describe("limits", () => {
  const take = async (key: string, max = 3, seconds = 60) =>
    (await db.as<{ s: number }>("service", "select take_rate_limit($1, $2, $3) as s", [key, max, seconds]))[0].s;
  it("allow up to the maximum, then say how long to wait", async () => {
    expect([await take("a"), await take("a"), await take("a")]).toEqual([0, 0, 0]);
    const wait = await take("a");
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(60);
    expect(await take("b")).toBe(0);
    await db.pg.query("update public.rate_limits set reset_at = now() - interval '1 second' where key = 'a'");
    expect(await take("a")).toBe(0);
  });
  it("can't be called or cleared from a browser", async () => {
    await expect(db.as(owner, "select take_rate_limit('a', 1, 1)")).rejects.toThrow(/permission denied/);
    await expect(db.as(owner, "delete from rate_limits")).rejects.toThrow(/permission denied/);
    await expect(db.as(owner, "select take_pin_attempt($1, 5, 15)", [WAITER])).rejects.toThrow(/permission denied/);
  });
  it("lock a staff PIN after five tries", async () => {
    const tries = [];
    for (let i = 0; i < 6; i++) tries.push((await db.as<{ s: number }>("service", "select take_pin_attempt($1, 5, 15) as s", [WAITER]))[0].s);
    expect(tries.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(tries[5]).toBeGreaterThan(800);
  });
});
