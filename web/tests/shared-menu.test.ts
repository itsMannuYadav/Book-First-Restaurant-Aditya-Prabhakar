import { beforeAll, expect, it } from "vitest";
import { atSharedPrices, hasOwnPrice } from "@/features/branches/lib/shared-prices";
import { sampleRestaurant } from "@/features/demo/sample";
import { buildFieldGroups } from "@/features/translations/lib/fields";
import { mapCategoryRow, mapMenuItemRow } from "@/lib/supabase/mappers";
import { OWNER, RIVAL, createDb } from "./db";

const owner = { uid: OWNER };
const half = (price: number, id = "half") => ({ id, name: "Half", price });
const full = (price: number, id = "full") => ({ id, name: "Full", price });

let db: Awaited<ReturnType<typeof createDb>>;
let branch: string;
type Dish = { id: string; name: string; price: number; shared_id: string | null; section: string | null; [key: string]: unknown };

const dishes = (id = branch) =>
  db.as<Dish>(owner, `select m.*, m.price::float as price, c.name as section from menu_items m left join categories c on c.id = m.category_id
    where m.restaurant_id = $1 order by m.name`, [id]);
const dish = async (name: string, id = branch) => (await dishes(id)).find((d) => d.name === name)!;
const share = async (go = true, keep = true, from = "r1", to = branch, by = OWNER) =>
  (await db.as<{ r: Record<string, number> }>("service", "select share_menu($1, $2, $3, $4, $5) as r", [by, from, to, keep, go]))[0].r;
const add = async (slug: string, copy: boolean) =>
  (await db.as<{ b: { id: string } }>("service", "select add_branch($1, 'r1', 'MG Road', $2, '', $3) as b", [OWNER, slug, copy]))[0].b.id;

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`
    delete from restaurants where id = 'draft';
    insert into categories (id, restaurant_id, name) values ('c1', 'r1', 'Mains'), ('c2', 'r1', 'Sweets');
    update menu_items set category_id = 'c1' where id = 'i1';
    insert into menu_items (id, restaurant_id, category_id, name, price, variants) values
      ('i3', 'r1', 'c1', 'Paneer', 90, '${JSON.stringify([half(90), full(160)])}'), ('i4', 'r1', 'c2', 'Kheer', 60, '[]');
  `);
  branch = await add("mg", false);
  // The branch typed its own menu before: same dishes, other ids and prices.
  await db.pg.query("insert into categories (id, restaurant_id, name) values ('b1', $1, 'mains '), ('b2', $1, 'Specials')", [branch]);
  await db.pg.query(
    `insert into menu_items (id, restaurant_id, category_id, name, price, variants, is_available) values
      ('d1', $1, 'b1', 'dal', 140, '[]', false), ('d2', $1, 'b1', 'Paneer', 100, $2, true), ('d3', $1, 'b2', 'Fish fry', 250, '[]', true)`,
    [branch, JSON.stringify([half(100, "x1"), full(160, "x2")])],
  );
  await db.pg.query("insert into stock_items (id, restaurant_id, name, unit) values ('s1', $1, 'Paneer', 'kg')", [branch]);
  await db.pg.query("insert into stock_uses (restaurant_id, menu_item_id, stock_item_id, choice_id, quantity) values ($1, 'd2', 's1', 'x1', 80)", [branch]);
});

it("says what would happen before anything does", async () => {
  expect(await share(false)).toEqual({ same: 2, added: 1, own: 1, prices: 2 });
  expect((await dishes()).map((d) => d.shared_id)).toEqual([null, null, null]);
});

it("joins dishes of the same name, adds the missing, keeps the branch's own", async () => {
  await share();
  expect(await dish("Dal")).toMatchObject({ id: "d1", shared_id: "i1", price: 140, is_available: false, section: "Mains", shared_prices: { "": 120 } });
  expect(await dish("Paneer")).toMatchObject({ id: "d2", price: 100, variants: [half(100), full(160)] });
  expect(await dish("Kheer")).toMatchObject({ shared_id: "i4", price: 60, section: "Sweets" });
  expect(await dish("Fish fry")).toMatchObject({ id: "d3", shared_id: null, section: "Specials" });
  // The recipe for a half plate still belongs to the half plate.
  expect(await db.as("service", "select choice_id from stock_uses where menu_item_id = 'd2'")).toEqual([{ choice_id: "half" }]);
});

it("carries changes over, but not over a price the branch set", async () => {
  await db.as(owner, "update menu_items set price = 130, description = 'Slow cooked', i18n = '{\"hi\":{\"name\":\"दाल\"}}' where id = 'i1'");
  expect(await dish("Dal")).toMatchObject({ price: 140, description: "Slow cooked", i18n: { hi: { name: "दाल" } }, shared_prices: { "": 130 }, is_available: false });
  await db.as(owner, "update menu_items set price = 95, variants = $1 where id = 'i3'", [JSON.stringify([half(95), full(170), { id: "jumbo", name: "Jumbo", price: 300 }])]);
  expect(await dish("Paneer")).toMatchObject({ price: 100, variants: [half(100), full(170), { id: "jumbo", name: "Jumbo", price: 300 }] });
  await db.as(owner, "update menu_items set price = 65 where id = 'i4'");
  expect((await dish("Kheer")).price).toBe(65);
  // Back to the shared price: from now on it follows again.
  await db.as(owner, "update menu_items set price = 130 where id = 'd1'");
  await db.as(owner, "update menu_items set price = 135 where id = 'i1'");
  expect((await dish("Dal")).price).toBe(135);
});

it("leaves sold out and hidden sections to each branch", async () => {
  await db.as(owner, "update menu_items set is_available = true where id = 'd1'");
  await db.as(owner, "update menu_items set is_available = false where id = 'i1'");
  await db.as(owner, "update categories set is_visible = false where id = 'c2'");
  expect((await dish("Dal")).is_available).toBe(true);
  expect(await db.as(owner, "select is_visible from categories where restaurant_id = $1 and shared_id = 'c2'", [branch])).toEqual([{ is_visible: true }]);
  await db.as(owner, "update categories set is_visible = false where restaurant_id = $1 and shared_id = 'c2'", [branch]);
});

it("refuses to change a shared dish at the branch, whoever asks", async () => {
  for (const sql of [
    "update menu_items set name = 'Daal' where id = 'd1'",
    "update menu_items set variants = '[]' where id = 'd2'",
    "update categories set name = 'X' where id = 'b1'",
    "delete from categories where id = 'b1'",
  ]) {
    await expect(db.as(owner, sql)).rejects.toThrow(/shared menu/);
    await expect(db.as("service", sql)).rejects.toThrow(/shared menu/);
  }
  await db.as(owner, "update menu_items set shared_id = null, shared_prices = null, price = 136 where id = 'd1'");
  expect(await dish("Dal")).toMatchObject({ shared_id: "i1", price: 136, shared_prices: { "": 135 } });
  await db.as(owner, "update restaurants set menu_from = null where id = $1", [branch]);
  expect(await db.as(owner, "select menu_from from restaurants where id = $1", [branch])).toEqual([{ menu_from: "r1" }]);
  await db.as({ uid: RIVAL }, "insert into menu_items (id, restaurant_id, name, shared_id) values ('spy', 'r2', 'Spy', 'i1')");
  await db.as(owner, "update menu_items set description = 'Secret' where id = 'i1'");
  expect(await db.as("service", "select description, shared_id from menu_items where id = 'spy'")).toEqual([{ description: "", shared_id: null }]);
});

it("takes a dish off at one branch, and brings it back", async () => {
  await db.as(owner, "delete from menu_items where id = $1", [(await dish("Kheer")).id]);
  await db.as(owner, "update menu_items set name = 'Rice kheer', price = 70 where id = 'i4'");
  expect((await dishes()).map((d) => d.name)).toEqual(["Dal", "Fish fry", "Paneer"]);
  expect(await db.as(owner, "select dish_id, name from menu_skips")).toEqual([{ dish_id: "i4", name: "Rice kheer" }]);
  expect(await db.as({ uid: RIVAL }, "select dish_id from menu_skips")).toEqual([]);
  await db.as(owner, "delete from menu_skips where dish_id = 'i4'");
  expect(await dish("Rice kheer")).toMatchObject({ price: 70, shared_id: "i4", section: "Sweets" });
});

it("adds and deletes along with the main branch", async () => {
  await db.as(owner, "insert into categories (id, restaurant_id, name) values ('c3', 'r1', 'Drinks')");
  await db.as(owner, "insert into menu_items (id, restaurant_id, category_id, name, price) values ('i5', 'r1', 'c3', 'Chai', 20), ('i6', 'r1', 'c3', 'Lassi', 50)");
  expect(await dish("Chai")).toMatchObject({ price: 20, section: "Drinks" });
  await db.as(owner, "delete from menu_items where id = 'i6'");
  expect(await dish("Lassi")).toBeUndefined();
  expect(await db.as(owner, "select 1 from menu_skips")).toEqual([]);
  // A dish only the branch has keeps its section when the main branch drops it.
  const drinks = (await dish("Chai")).category_id;
  await db.as(owner, "insert into menu_items (restaurant_id, category_id, name, price) values ($1, $2, 'Kokum', 40)", [branch, drinks]);
  await db.as(owner, "delete from categories where id = 'c3'");
  expect([(await dish("Kokum")).section, (await dish("Chai")).section]).toEqual(["Drinks", null]);
});

it("won't chain menus or cross owners, and a new branch starts unshared", async () => {
  await expect(share(true, true, branch, "r1")).rejects.toThrow(/already shares/);
  await expect(share(true, true, "r1", "r2")).rejects.toThrow(/not found/);
  await expect(share(true, true, "r1", branch, RIVAL)).rejects.toThrow(/not found/);
  await expect(db.as(owner, "select unshare_menu($1, $2)", [OWNER, branch])).rejects.toThrow(/permission denied/);
  const copy = (await db.as<{ b: { id: string; menu_from: null } }>("service", "select add_branch($1, $2, 'Three', 'three', '', true) as b", [OWNER, branch]))[0].b;
  expect(copy.menu_from).toBeNull();
  expect((await dishes(copy.id)).every((d) => d.shared_id === null)).toBe(true);
  // Taking over the main branch's prices as well.
  await share(true, false, "r1", copy.id);
  expect((await dish("Paneer", copy.id)).variants).toEqual([half(95), full(170), { id: "jumbo", name: "Jumbo", price: 300 }]);
});

it("stops without losing the menu, also when the main branch is deleted", async () => {
  await db.as("service", "select unshare_menu($1, $2)", [OWNER, branch]);
  await db.as(owner, "update menu_items set name = 'Daal' where id = 'd1'");
  await db.as(owner, "update menu_items set price = 1 where id = 'i1'");
  expect(await dish("Daal")).toMatchObject({ price: 136, shared_id: null });

  const [{ id: third }] = await db.as<{ id: string }>(owner, "select id from restaurants where slug = 'three'");
  const before = (await dishes(third)).length;
  await db.pg.exec("delete from restaurants where id = 'r1'");
  expect(await db.as(owner, "select menu_from from restaurants where id = $1", [third])).toEqual([{ menu_from: null }]);
  const after = await dishes(third);
  expect([after.length, after.every((d) => d.shared_id === null)]).toEqual([before, true]);
  await db.pg.query("delete from restaurants where id = $1", [branch]);
});

it("shows an own price, and the way back, also per size", () => {
  const item = {
    ...mapMenuItemRow({ id: "d", shared_id: "i", name: "Paneer", price: 95, variants: [half(95), full(160)], addons: [], shared_prices: { half: 90, full: 160 } }),
  };
  expect(hasOwnPrice(item)).toBe(true);
  expect(atSharedPrices(item)).toEqual({ price: 90, variants: [half(90), full(160)], addons: [] });
  expect(hasOwnPrice({ ...item, ...atSharedPrices(item) })).toBe(false);
  // Without a shared row there is nothing to compare with.
  expect(hasOwnPrice({ ...item, sharedId: undefined })).toBe(false);
});

it("asks a branch to translate only its own dishes", () => {
  const row = (id: string, name: string, shared?: string) => mapMenuItemRow({ id, category_id: "c", name, price: 1, shared_id: shared });
  const section = mapCategoryRow({ id: "c", name: "Mains", shared_id: "m" });
  const groups = buildFieldGroups(sampleRestaurant, [section], [row("a", "Dal", "i1"), row("b", "Fish fry")]);
  expect(groups.find((g) => g.title === "Mains")!.fields.map((f) => f.source)).toEqual(["Fish fry"]);
});
