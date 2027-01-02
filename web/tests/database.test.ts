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
  it("can go live at once, unless the team suspended or blocked them", async () => {
    const live = "update restaurants set status = 'published' where id = 'draft' returning status";
    await db.as("service", "update users set account_status = 'suspended' where uid = $1", [OWNER]);
    await expect(db.as(owner, live)).rejects.toThrow(/can’t be published/);
    await db.as("service", "update users set account_status = 'active' where uid = $1", [OWNER]);
    await db.as("service", "update restaurants set approval_status = 'rejected' where id = 'draft'");
    await expect(db.as(owner, live)).rejects.toThrow(/can’t be published/);
    await expect(db.as(owner, "update restaurants set approval_status = 'approved' where id = 'draft'")).rejects.toThrow(/Only the team/);
    await db.as("service", "update restaurants set approval_status = 'pending' where id = 'draft'");
    expect(await db.as(owner, live)).toEqual([{ status: "published" }]);
    await db.as("service", "update restaurants set status = 'draft' where id = 'draft'");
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
      currency: random() < 0.7 ? "₹" : "$",
    }));
    cases.push({ lines: [line(1, 10.075), line(3, 0.335)], discount: { type: "percent", value: 12.5 }, rate: 5, currency: "$" });
    const { rows } = await db.pg.query<{ t: { subtotal: number; total: number; roundOff: number; tax: object; discount: object } }>(
      "select bill_totals(c -> 'lines', c -> 'discount', jsonb_build_object('rate', c -> 'rate'), c ->> 'currency') as t from jsonb_array_elements($1::jsonb) with ordinality x(c, n) order by n",
      [JSON.stringify(cases)],
    );
    rows.forEach(({ t }, i) => {
      const { subtotal, total, roundOff, tax, discount } = computeTotals(normalizeLineItems(cases[i].lines), cases[i].discount, cases[i].rate, cases[i].currency);
      expect({ subtotal: t.subtotal, total: t.total, roundOff: t.roundOff, tax: t.tax, discount: t.discount }).toEqual({ subtotal, total, roundOff, tax, discount });
    });
  });
});

describe("table tabs", () => {
  let n = 0;
  const order = async (items: object[], extra: { status?: string; type?: string; restaurant?: string } = {}) => {
    const id = `tab${++n}`;
    await db.pg.query(
      `insert into orders (id, restaurant_id, short_code, table_id, table_label, items, total, status, order_type, source, access_token_hash, client_idempotency_key)
       values ($1, $2, 'T1', 't2', 'Table 2', $3, 0, $4, $5, 'staff', 'h', $1)`,
      [id, extra.restaurant ?? "r1", JSON.stringify(items), extra.status ?? "confirmed", extra.type ?? "dine_in"],
    );
    return id;
  };
  const dal = (quantity: number, detail?: string) => ({ id: "i1", name: "Dal", price: 120, quantity, ...(detail ? { detail } : {}) });
  type Row = { id: string; status: string; total: number; round_off: number; bill_number: number; table_label: string; line_items: { name: string; quantity: number }[] };
  const bill = async (ids: string[], mode: string | null = null, discount: object = {}, actor = OWNER) =>
    (
      await db.as<{ b: Row }>("service", "select bill_orders('r1', $1, $1, $2, $3, '{}', $4, '2627') as b", [actor, ids, JSON.stringify(discount), mode])
    )[0].b;
  const read = async (id: string) =>
    (await db.pg.query<{ status: string; bill_id: string | null; closed_at: string | null }>("select status, bill_id, closed_at from orders where id = $1", [id])).rows[0];

  beforeAll(async () => {
    await db.pg.query("update restaurants set tax_rate = 5, gstin = '29ABCDE1234F1Z5' where id = 'r1'");
  });

  it("settle every round of a table on one paid bill", async () => {
    const ids = [await order([dal(2), dal(1, "Half")]), await order([dal(1)], { status: "completed" })];
    const b = await bill(ids, "upi", { type: "amount", value: 9 });
    expect(b.line_items.map((l) => [l.name, l.quantity])).toEqual([["Dal", 3], ["Dal (Half)", 1]]);
    // 480 - 9 = 471, + 5% = 494.55, rounded to 495.
    expect(b).toMatchObject({ status: "paid", total: 495, round_off: 0.45, table_label: "Table 2" });
    for (const id of ids) expect(await read(id)).toMatchObject({ status: "completed", bill_id: b.id, closed_at: expect.anything() });
    await expect(bill(ids)).rejects.toThrow(/just billed/);
  });
  it("carry no GST while the restaurant has no GSTIN", async () => {
    await db.pg.query("update restaurants set gstin = '' where id = 'r1'");
    expect(await bill([await order([dal(1)])])).toMatchObject({ total: 120, tax: { rate: 0 } });
    await db.pg.query("update restaurants set gstin = '29ABCDE1234F1Z5' where id = 'r1'");
  });
  it("stay open until the printed bill is paid, and reopen if it is voided", async () => {
    const id = await order([dal(1)]);
    const first = await bill([id]);
    expect(await read(id)).toMatchObject({ status: "confirmed", bill_id: first.id, closed_at: null });
    await expect(db.as(owner, "update orders set status = 'cancelled' where id = $1", [id])).rejects.toThrow(/Refresh this page/);
    await db.as("service", "update bills set status = 'void' where id = $1", [first.id]);
    expect(await read(id)).toMatchObject({ bill_id: null, closed_at: null });
    const second = await bill([id]);
    expect(second.bill_number).toBe(first.bill_number + 1);
    await db.as("service", "update bills set status = 'paid' where id = $1", [second.id]);
    expect((await read(id)).status).toBe("completed");
  });
  it("leave a prepaid takeaway in the kitchen", async () => {
    const id = await order([dal(1)], { type: "takeaway" });
    await bill([id], "cash");
    expect(await read(id)).toMatchObject({ status: "confirmed", closed_at: expect.anything() });
  });
  it("refuse waiting, cancelled and other restaurants' orders, using no bill number", async () => {
    const before = await bill([await order([dal(1)])]);
    const good = await order([dal(1)]);
    await expect(bill([good, await order([dal(1)], { status: "pending" })])).rejects.toThrow(/Accept or decline/);
    await expect(bill([good, await order([dal(1)], { status: "cancelled" })])).rejects.toThrow(/cancelled/);
    await expect(bill([good, await order([dal(1)], { restaurant: "r2" })])).rejects.toThrow(/not found/);
    await expect(bill([good], null, {}, RIVAL)).rejects.toThrow(/not found/);
    await expect(bill([])).rejects.toThrow(/not found/);
    expect((await bill([good])).bill_number).toBe(before.bill_number + 1);
  });
  it("can't be billed, closed or relabelled from a browser", async () => {
    const id = await order([dal(1)]);
    await expect(db.as(owner, "select bill_orders('r1', $1, $1, $2, '{}', '{}', null, 'x')", [OWNER, [id]])).rejects.toThrow(/permission denied/);
    for (const set of ["closed_at = now()", "order_type = 'delivery'", "taken_by = 'x'", "bill_id = null, source = 'guest'"]) {
      await expect(db.as(owner, `update orders set status = 'ready', ${set} where id = $1`, [id])).rejects.toThrow(/Only the order status/);
    }
  });
  it("tell a waiter that tables are billed, and strangers nothing", async () => {
    const ask = async (who: object) => (await db.as<{ b: boolean }>(who as never, "select bills_tables('r1') as b"))[0].b;
    expect([await ask(waiter), await ask(owner), await ask(rival)]).toEqual([true, true, false]);
  });
  it("don't bill an order twice through the bill editor", async () => {
    const id = await order([dal(1)]);
    const draft = async () =>
      (await db.as<{ id: string }>(owner, `insert into bills (restaurant_id, owner_id, line_items, order_id) values ('r1', '${OWNER}', $1, $2) returning id`, [JSON.stringify([{ name: "Dal", quantity: 1, unitPrice: 120 }]), id]))[0].id;
    const [a, b] = [await draft(), await draft()];
    await db.as("service", "select finalize_bill($1, $2, 'x')", [a, OWNER]);
    expect((await read(id)).bill_id).toBe(a);
    await expect(db.as("service", "select finalize_bill($1, $2, 'x')", [b, OWNER])).rejects.toThrow(/another bill/);
  });

  describe("billed without internet", () => {
    let device = 0;
    let number = 0;
    const key = () => crypto.randomUUID();
    const save = async (more: object, by = OWNER, restaurant = "r1") =>
      (
        await db.as<{ b: Row & Record<string, unknown> }>("service", "select save_offline_bill($1, $2, $2, $3) as b", [
          restaurant,
          by,
          JSON.stringify({
            key: key(), device, number: ++number, fyKey: "2627", lines: [{ id: "li_1", name: "Dal", quantity: 1, unitPrice: 120 }],
            discount: { type: "amount", value: 0 }, taxRate: 5, total: 126, tableLabel: "Table 2", orderType: "dine_in",
            madeAt: "2026-12-20T10:00:00Z", paidAt: "2026-12-20T10:05:00Z", paymentMode: "cash", ...more,
          }),
        ])
      )[0].b;
    // The order's stored total is what the bill's items are compared with.
    const priced = async (quantity = 1) => {
      const id = await order([dal(quantity)]);
      await db.pg.query("update orders set total = $2 where id = $1", [id, 120 * quantity]);
      return id;
    };

    beforeAll(async () => {
      device = (await db.as<{ n: number }>("service", "select register_billing_device('r1', $1) as n", [OWNER]))[0].n;
    });

    it("gives every device its own number", async () => {
      const next = (await db.as<{ n: number }>("service", "select register_billing_device('r1', $1) as n", [OWNER]))[0].n;
      expect(next).toBe(device + 1);
      await expect(save({ device: 99 })).rejects.toThrow(/isn't registered/);
    });
    it("keeps the number and time on the paper, and frees the table", async () => {
      const id = await priced();
      const b = await save({ orderIds: [id], number: 7 });
      expect(b).toMatchObject({ bill_label: `D${device}-2627-0007`, total: 126, status: "paid", checks: [] });
      expect(new Date(b.paid_at as string).toISOString()).toBe("2026-12-20T10:05:00.000Z");
      expect(await read(id)).toMatchObject({ bill_id: b.id, closed_at: expect.anything(), status: "completed" });
      number = 7;
    });
    it("holds the table while a bill printed offline waits for its payment", async () => {
      const id = await priced();
      const b = await save({ orderIds: [id], number: 120, paidAt: undefined, paymentMode: undefined });
      expect(b).toMatchObject({ status: "finalized", paid_at: null, checks: [] });
      expect(await read(id)).toMatchObject({ bill_id: b.id, closed_at: null, status: "confirmed" });
      await expect(save({ paymentMode: undefined })).rejects.toThrow(/incomplete/);
    });
    it("prints the FSSAI number of the day it was made, however it was made", async () => {
      const set = (value: string) => db.as(owner, "update restaurants set fssai = $1 where id = 'r1'", [value]);
      const printed = async (id: string) =>
        (await db.pg.query<{ f: string | null }>("select restaurant_snapshot ->> 'fssai' as f from bills where id = $1", [id])).rows[0].f;
      await expect(set("123")).rejects.toThrow(/fssai/);
      await set("11223344556677");
      const made = [(await bill([await order([dal(1)])])).id, (await save({ orderIds: [await priced()], number: 130 })).id];
      await set("99887766554433");
      await db.as("service", "update bills set status = 'paid' where id = $1", [made[0]]);
      expect(await Promise.all(made.map(printed))).toEqual(["11223344556677", "11223344556677"]);
      await set("");
      expect(await printed((await bill([await order([dal(1)])])).id)).toBeNull();
    });
    it("doesn't believe a clock that runs ahead", async () => {
      const b = await save({ orderIds: [await priced()], number: 121, madeAt: "2099-01-01T00:00:00Z", paidAt: "2099-01-01T00:00:00Z" });
      expect(new Date(b.paid_at as string).getFullYear()).toBeLessThan(2099);
    });
    it("passes on that a dish's price had changed", async () => {
      const [a, b] = [await priced(), await priced()];
      await db.pg.query("update orders set checks = '{price_differs}' where id = any($1)", [[a, b]]);
      expect((await save({ orderIds: [a], number: 122 })).checks).toEqual(["price_differs"]);
      const [{ x }] = await db.as<{ x: Row & { checks: string[] } }>("service", "select bill_orders_once($2, 'r1', $1, $1, $3, '{}', '{}', null, '2627') as x", [OWNER, key(), [b]]);
      expect(x.checks).toEqual(["price_differs"]);
    });
    it("leaves the server's own numbers without a gap", async () => {
      const a = await bill([await order([dal(1)])]);
      await save({ orderIds: [await priced()] });
      expect((await bill([await order([dal(1)])])).bill_number).toBe(a.bill_number + 1);
    });
    it("saves once however often it is sent", async () => {
      const body = { key: key(), number: 50, orderIds: [await priced()] };
      const [a, b] = [await save(body), await save(body)];
      expect([b.id, b.checks]).toEqual([a.id, []]);
    });
    it("bills online once when the answer got lost, and remembers the printed number", async () => {
      const id = await priced();
      const k = key();
      const once = async () =>
        (await db.as<{ b: Row }>("service", "select bill_orders_once($3, 'r1', $1, $1, $2, '{}', '{}', null, '2627') as b", [OWNER, [id], k]))[0].b;
      const first = await once();
      expect((await once()).id).toBe(first.id);
      const b = await save({ key: k, number: 60, orderIds: [id] });
      expect(b).toMatchObject({ id: first.id, status: "paid", printed_label: `D${device}-2627-0060`, checks: ["number_differs"] });
      expect((await save({ key: k, number: 60, orderIds: [id] })).checks).toEqual(["number_differs"]);
    });
    it("keeps both bills when two devices billed one table, and says so", async () => {
      const id = await priced();
      const online = await bill([id], "upi");
      const b = await save({ orderIds: [id] });
      expect(b).toMatchObject({ status: "paid", checks: ["billed_twice"] });
      expect((await read(id)).bill_id).toBe(online.id);
    });
    it("points out anything that doesn't add up, without refusing the bill", async () => {
      expect((await save({ orderIds: [await priced(2)] })).checks).toEqual(["items_differ"]);
      expect((await save({ orderIds: ["gone"] })).checks).toEqual(["order_missing"]);
      expect((await save({ orderIds: [await priced()], total: 100 })).checks).toEqual(["total_differs"]);
      expect((await save({ orderIds: [await priced()], taxRate: 0, total: 120 })).checks).toEqual(["gst_differs"]);
      const again = await save({ orderIds: [await priced()], number: 7 });
      expect(again.checks).toEqual(["number_used_twice"]);
      expect(again.bill_label).toMatch(/-0007-.{4}$/);
    });
    it("never touches another restaurant, nor lets a browser call it", async () => {
      await expect(save({}, RIVAL)).rejects.toThrow(/not found/);
      const other = await order([dal(1)], { restaurant: "r2" });
      expect((await save({ orderIds: [other] })).checks).toEqual(["order_missing"]);
      expect((await read(other)).bill_id).toBeNull();
      await expect(db.as(owner, "select save_offline_bill('r1', $1, $1, '{}')", [OWNER])).rejects.toThrow(/permission denied/);
      await expect(db.as(owner, "select * from billing_devices")).rejects.toThrow(/permission denied/);
    });
    it("ignores a key or flag written into a draft by a browser", async () => {
      const [d] = await db.as<Record<string, unknown>>(
        owner,
        `insert into bills (restaurant_id, owner_id, client_key, device_number, printed_label) values ('r1', '${OWNER}', 'mine', 1, 'X') returning client_key, device_number, printed_label`,
      );
      expect(d).toEqual({ client_key: null, device_number: null, printed_label: "" });
    });
  });

  describe("split into separate bills", () => {
    type Part = Row & { bill_label: string; split_index: number; split_count: number; checks: string[]; subtotal: number };
    const line = (quantity: number, name = "Dal", unitPrice = 120) => ({ id: "li_1", name, quantity, unitPrice });
    const part = (...lines: object[]) => ({ key: crypto.randomUUID(), lines, discount: { type: "amount", value: 0 } });
    const split = async (ids: string[], parts: object[], key = crypto.randomUUID() as string, by = OWNER) =>
      (await db.as<{ b: Part[] }>("service", "select split_bill_orders($1, 'r1', $2, $2, $3, $4, '{}', '2627') as b", [key, by, ids, JSON.stringify(parts)]))[0].b;
    const mark = (id: string, status: string) => db.as("service", "update bills set status = $2, paid_at = now(), payment_mode = 'cash' where id = $1", [id, status]);
    const statusOf = async (id: string) => (await db.pg.query<{ status: string }>("select status from bills where id = $1", [id])).rows[0].status;

    it("numbers them in a row and frees the table only when the last is paid", async () => {
      const ids = [await order([dal(2), dal(1, "Half")]), await order([dal(1)])];
      const bills = await split(ids, [part(line(2)), part(line(1), line(1, "Dal (Half)"))]);
      expect(bills.map((b) => [b.split_index, b.split_count, b.total, b.status])).toEqual([[1, 2, 252, "finalized"], [2, 2, 252, "finalized"]]);
      expect(bills[1].bill_number).toBe(bills[0].bill_number + 1);
      await mark(bills[0].id, "paid");
      for (const id of ids) expect(await read(id)).toMatchObject({ bill_id: bills[1].id, closed_at: null, status: "confirmed" });
      await mark(bills[1].id, "paid");
      for (const id of ids) expect(await read(id)).toMatchObject({ closed_at: expect.anything(), status: "completed" });
    });
    it("gives the same bills to a retry", async () => {
      const id = await order([dal(2)]);
      const parts = [part(line(1)), part(line(1))];
      const key = crypto.randomUUID();
      const first = await split([id], parts, key);
      expect((await split([id], parts, key)).map((b) => b.id)).toEqual(first.map((b) => b.id));
      await expect(split([id], [part(line(1)), part(line(1))])).rejects.toThrow(/just billed/);
    });
    it("refuses bills that don't hold exactly what was ordered, using no number", async () => {
      const before = await bill([await order([dal(1)])]);
      const id = await order([dal(2)]);
      for (const parts of [
        [part(line(1)), part(line(2))],
        [part(line(1)), part(line(1, "Dal", 1))],
        [part(line(1)), part(line(1, "Water"))],
        [part(line(2)), part()],
      ]) await expect(split([id], parts)).rejects.toThrow(/don't match/);
      await expect(split([id], [part(line(2))])).rejects.toThrow(/2 to 20/);
      await expect(split([id], [part(line(1)), part(line(1))], undefined, RIVAL)).rejects.toThrow(/not found/);
      await expect(db.as(owner, "select split_bill_orders('k', 'r1', $1, $1, '{}', '[]', '{}', 'x')", [OWNER])).rejects.toThrow(/permission denied/);
      expect((await split([id], [part(line(1)), part(line(1))]))[0].bill_number).toBe(before.bill_number + 1);
    });
    it("takes the whole split back when one is voided before anyone paid", async () => {
      const id = await order([dal(3)]);
      const bills = await split([id], [part(line(1)), part(line(1)), part(line(1))]);
      await mark(bills[1].id, "void");
      expect(await Promise.all(bills.map((b) => statusOf(b.id)))).toEqual(["void", "void", "void"]);
      expect(await read(id)).toMatchObject({ bill_id: null, closed_at: null });
      expect((await bill([id])).total).toBe(378);
    });
    it("voids only the one once somebody paid, and doesn't leave the table stuck", async () => {
      const id = await order([dal(3)]);
      const bills = await split([id], [part(line(1)), part(line(1)), part(line(1))]);
      await mark(bills[0].id, "paid");
      await mark(bills[1].id, "void");
      expect(await statusOf(bills[2].id)).toBe("finalized");
      expect(await read(id)).toMatchObject({ bill_id: bills[2].id, closed_at: null });
      await mark(bills[2].id, "void");
      expect(await read(id)).toMatchObject({ closed_at: expect.anything(), status: "completed" });
    });

    describe("without internet", () => {
      let device = 0;
      let number = 500;
      beforeAll(async () => {
        device = (await db.as<{ n: number }>("service", "select register_billing_device('r1', $1) as n", [OWNER]))[0].n;
      });
      const save = async (id: string, split: object, more: object = {}) =>
        (
          await db.as<{ b: Part }>("service", "select save_offline_bill('r1', $1, $1, $2) as b", [
            OWNER,
            JSON.stringify({
              key: crypto.randomUUID(), device, number: ++number, fyKey: "2627", orderIds: [id], lines: [line(1)], discount: { type: "amount", value: 0 },
              taxRate: 5, total: 126, tableLabel: "Table 2", orderType: "dine_in", madeAt: "2026-12-20T10:00:00Z", split, ...more,
            }),
          ])
        )[0].b;
      const priced = async (quantity: number) => {
        const id = await order([dal(quantity)]);
        await db.pg.query("update orders set total = $2 where id = $1", [id, 120 * quantity]);
        return id;
      };

      it("takes them one by one, unflagged, and frees the table after the last payment", async () => {
        const id = await priced(2);
        const key = crypto.randomUUID();
        const a = await save(id, { key, index: 1, count: 2 });
        await mark(a.id, "paid");
        expect((await read(id)).closed_at).toBeNull();
        const b = await save(id, { key, index: 2, count: 2 });
        expect([a.checks, b.checks]).toEqual([[], []]);
        expect(await read(id)).toMatchObject({ bill_id: b.id, closed_at: null });
        await mark(b.id, "paid");
        expect((await read(id)).closed_at).not.toBeNull();
      });
      it("points out a dish missing from the bills, and a table billed elsewhere", async () => {
        const id = await priced(3);
        const key = crypto.randomUUID();
        expect((await save(id, { key, index: 1, count: 2 })).checks).toEqual([]);
        expect((await save(id, { key, index: 2, count: 2 })).checks).toEqual(["items_differ"]);
        const taken = await priced(2);
        await bill([taken], "cash");
        expect((await save(taken, { key: crypto.randomUUID(), index: 1, count: 2 })).checks).toEqual(["billed_twice"]);
      });
      it("saves them once when the server had made them and its answer got lost", async () => {
        const id = await priced(2);
        const key = crypto.randomUUID();
        const parts = [part(line(1)), part(line(1))];
        const online = await split([id], parts, key);
        const again = await save(id, { key, index: 1, count: 2 }, { key: parts[0].key });
        expect(again).toMatchObject({ id: online[0].id, bill_label: online[0].bill_label, checks: ["number_differs"] });
      });
    });
    it("ignores payments and split marks written into a draft by a browser", async () => {
      const [d] = await db.as<Record<string, unknown>>(
        owner,
        `insert into bills (restaurant_id, owner_id, payments, split_key, split_index, split_count) values ('r1', '${OWNER}', '[]', 'k', 1, 2) returning payments, split_key, split_index`,
      );
      expect(d).toEqual({ payments: null, split_key: null, split_index: null });
    });
  });
});

describe("service calls", () => {
  it("reach the restaurant's own staff only, who can only mark them done", async () => {
    const add = () => db.as("service", "insert into service_calls (restaurant_id, table_id, table_label, kind) values ('r1', 't1', 'Table 1', 'water')");
    await add();
    await expect(add()).rejects.toThrow(/duplicate key/);
    await expect(db.as("anon", "select * from service_calls")).rejects.toThrow(/permission denied/);
    expect(await db.as(rival, "select * from service_calls")).toEqual([]);
    expect(await db.as(waiter, "select kind from service_calls")).toEqual([{ kind: "water" }]);
    await expect(db.as(waiter, "update service_calls set table_label = 'x'")).rejects.toThrow(/permission denied/);
    expect(await db.as(rival, "update service_calls set done_at = now() returning id")).toEqual([]);
    expect((await db.as(waiter, "update service_calls set done_at = now() returning id")).length).toBe(1);
    await add();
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
