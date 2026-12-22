import { beforeAll, describe, expect, it } from "vitest";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const MANAGER = "00000000-0000-4000-8000-000000000004";
const owner = { uid: OWNER };
type Db = Awaited<ReturnType<typeof createDb>>;

let db: Db;
let n = 0;
const one = async <T,>(sql: string, params: unknown[] = [], who: Parameters<Db["as"]>[0] = owner) => Object.values((await db.as(who, sql, params))[0] ?? {})[0] as T;
const add = (name: string, unit: string, qty: number, dish: string | null = null) => one<string>("select public.stock_add('r1', $1, $2, $3, 0, 0, $4)", [name, unit, qty, dish]);
const move = (item: string, kind: string, amount: number, paid = 0, key = `k${++n}`) =>
  one<{ change: number; value: number; left: number }>("select public.stock_move($1, $2, $3, $4, $5)", [item, kind, amount, key, paid]);
const left = async (item: string) => Number(await one("select quantity from public.stock_items where id = $1", [item]));
const onSale = (dish: string) => one<boolean>("select is_available from public.menu_items where id = $1", [dish]);
const order = async (items: object[], status = "confirmed") => {
  const id = `s${++n}`;
  await db.as("service", `insert into public.orders (id, restaurant_id, short_code, table_id, table_label, items, total, status, access_token_hash, client_idempotency_key)
    values ($1, 'r1', $1, 't1', 'T', $2, 1, $3, 'h', $1)`, [id, JSON.stringify(items), status]);
  return id;
};
// An order the kitchen has is cancelled by the server.
const setStatus = (id: string, status: string) => db.as(status === "cancelled" ? "service" : owner, "update public.orders set status = $2 where id = $1", [id, status]);
const recipe = (dish: string, lines: object[]) => db.as(owner, "select public.stock_set_recipe($1, $2)", [dish, JSON.stringify(lines)]);

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`
    insert into auth.users (id, email) values ('${MANAGER}', 'm@x');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values ('${MANAGER}', 'r1', '${OWNER}', 'Meena', 'manager', '{"orders":true,"menu":true,"billing":true}');
    insert into public.menu_items (id, restaurant_id, name, price, variants, addons) values
      ('bir', 'r1', 'Biryani', 200, '[]', '[]'),
      ('chk', 'r1', 'Butter Chicken', 380, '[{"id":"h","name":"Half","price":220},{"id":"f","name":"Full","price":380}]', '[{"id":"x","name":"Extra","price":50}]');
  `);
});

describe("counted dishes", () => {
  it("goes down with orders, sells out at zero, and comes back", async () => {
    const item = await add("Biryani", "plate", 3, "bir");
    const pending = await order([{ id: "bir", quantity: 1 }], "pending");
    expect(await left(item)).toBe(3);
    await setStatus(pending, "confirmed");
    expect(await left(item)).toBe(2);
    await setStatus(pending, "ready");
    const last = await order([{ id: "bir", quantity: 2 }]);
    expect([await left(item), await onSale("bir")]).toEqual([0, false]);
    // Cancelled before cooking: the plates are back. After cooking they are gone.
    await setStatus(last, "cancelled");
    expect([await left(item), await onSale("bir")]).toEqual([2, true]);
    await setStatus(pending, "cancelled");
    expect(await left(item)).toBe(2);
    // One line a day, however many orders.
    const sold = await db.as(owner, "select change from public.stock_moves where stock_item_id = $1 and kind = 'sold'", [item]);
    expect(sold.map((r) => Number(r.change))).toEqual([-1]);
  });

  it("leaves a dish alone that someone switched by hand", async () => {
    const item = await one<string>("select id from public.stock_items where name = 'Biryani'");
    await move(item, "counted", 0);
    expect(await onSale("bir")).toBe(false);
    await db.as(owner, "update public.menu_items set is_available = true where id = 'bir'");
    await order([{ id: "bir", quantity: 1 }]);
    expect([await left(item), await onSale("bir")]).toEqual([-1, true]);
    await db.as(owner, "update public.menu_items set is_available = false where id = 'bir'");
    await move(item, "bought", 20);
    expect(await onSale("bir")).toBe(false);
    await db.as(owner, "update public.menu_items set is_available = true where id = 'bir'");
  });

  it("tells whoever takes orders how many are left, and stops a guest asking for more", async () => {
    const rows = await db.as({ uid: WAITER, staff: true }, "select * from public.stock_left('r1')");
    expect(rows).toEqual([{ menu_item_id: "bir", portions: 19, is_available: true }]);
    const short = (quantity: number) => db.as("service", "select name, quantity::float, unit from public.stock_short('r1', $1)", [JSON.stringify([{ id: "bir", quantity: quantity - 1 }, { id: "bir", quantity: 1 }])]);
    expect(await short(19)).toEqual([]);
    expect(await short(20)).toEqual([{ name: "Biryani", quantity: 19, unit: "plate" }]);
  });

  it("puts the dish back when it is no longer counted", async () => {
    const item = await one<string>("select id from public.stock_items where name = 'Biryani'");
    await move(item, "counted", 0);
    expect(await onSale("bir")).toBe(false);
    await db.as(owner, "delete from public.stock_items where id = $1", [item]);
    expect(await onSale("bir")).toBe(true);
  });
});

describe("ingredients", () => {
  let chicken: string;
  it("takes off what each size and extra uses", async () => {
    chicken = await add("Chicken", "kg", 10);
    await recipe("chk", [{ item: chicken, choice: "h", quantity: 0.125 }, { item: chicken, choice: "f", quantity: 0.25 }, { item: chicken, choice: "x", quantity: 0.1 }]);
    await order([{ id: "chk", variantId: "f", quantity: 2 }, { id: "chk", variantId: "h", addonIds: ["x"], quantity: 1 }]);
    expect(await left(chicken)).toBe(9.275);
  });

  it("values what is bought, thrown and missing", async () => {
    expect(await move(chicken, "bought", 5, 1200)).toMatchObject({ change: 5, left: 14.275 });
    expect(await move(chicken, "wasted", 0.275)).toMatchObject({ value: -66 });
    expect(await move(chicken, "counted", 13)).toEqual({ change: -1, value: -240, left: 13 });
    const [sum] = await db.as(owner, "select bought_value::float b, sold::float s, wasted_value::float w, missing::float m, missing_value::float mv from public.stock_summary('r1', current_date - 2, current_date + 2) where stock_item_id = $1", [chicken]);
    expect(sum).toEqual({ b: 1200, s: 0.725, w: 66, m: 1, mv: 240 });
  });

  it("counts the same tap once, and takes back a wrong purchase", async () => {
    await move(chicken, "bought", 50, 15000, "same");
    await move(chicken, "bought", 50, 15000, "same");
    expect(await left(chicken)).toBe(63);
    const id = await one("select id from public.stock_moves where key = 'same'");
    await db.as(owner, "select public.stock_undo($1)", [id]);
    expect([await left(chicken), Number(await one("select cost from public.stock_items where id = $1", [chicken]))]).toEqual([13, 240]);
    const old = await one("select id from public.stock_moves where kind = 'bought' and stock_item_id = $1", [chicken]);
    await expect(db.as(owner, "select public.stock_undo($1)", [old])).rejects.toThrow(/Count it again/);
  });

  it("only stops a sale when asked to, at the smallest size", async () => {
    await move(chicken, "counted", 0.1);
    expect(await onSale("chk")).toBe(true);
    await db.as(owner, "update public.stock_items set stops_sale = true where id = $1", [chicken]);
    expect(await onSale("chk")).toBe(false);
    await move(chicken, "counted", 0.125);
    expect(await onSale("chk")).toBe(true);
    await db.as(owner, "update public.stock_items set stops_sale = false where id = $1", [chicken]);
  });

  it("never blocks an order", async () => {
    const id = await order([{ id: "chk", variantId: "f", quantity: "lots" }]);
    expect(await one("select status from public.orders where id = $1", [id])).toBe("confirmed");
    expect(await left(chicken)).toBe(0.125);
  });
});

describe("who may", () => {
  it("lets the owner and a manager, nobody else", async () => {
    const item = await one<string>("select id from public.stock_items limit 1");
    const add = "select public.stock_add('r1', 'Oil', 'litre', 5)";
    for (const who of [{ uid: WAITER, staff: true }, { uid: RIVAL }] as const) {
      expect(await db.as(who, "select * from public.stock_items")).toEqual([]);
      expect(await db.as(who, "select * from public.stock_moves")).toEqual([]);
      await expect(db.as(who, add)).rejects.toThrow(/owner or a manager/);
      await expect(db.as(who, "select public.stock_move($1, 'bought', 1, 'z')", [item])).rejects.toThrow(/owner or a manager/);
      await expect(db.as(who, "select public.stock_set_recipe('chk', '[]')")).rejects.toThrow(/owner or a manager/);
    }
    await expect(db.as({ uid: RIVAL }, "select * from public.stock_left('r1')")).rejects.toThrow(/can't see/);
    await expect(db.as("anon", "select * from public.stock_left('r1')")).rejects.toThrow(/permission denied/);
    await expect(db.as("anon", "select * from public.stock_items")).rejects.toThrow(/permission denied/);
    await db.as({ uid: MANAGER, staff: true }, add);
    expect(await one("select by_name from public.stock_moves order by id desc limit 1")).toBe("Meena");
  });

  it("changes amounts only through a recorded line", async () => {
    await expect(db.as(owner, "update public.stock_items set quantity = 99")).rejects.toThrow(/permission denied/);
    await expect(db.as(owner, "delete from public.stock_moves")).rejects.toThrow(/permission denied/);
    await expect(db.as(owner, "select public.stock_sell('r1', 'x', 1)")).rejects.toThrow(/permission denied/);
    await expect(db.as(owner, "select public.stock_mark_dish('bir', true)")).rejects.toThrow(/permission denied/);
    await expect(add("chicken ", "kg", 1)).rejects.toThrow(/already count/);
    await expect(move(await one("select id from public.stock_items limit 1"), "bought", -5)).rejects.toThrow(/Check the amount/);
  });
});
