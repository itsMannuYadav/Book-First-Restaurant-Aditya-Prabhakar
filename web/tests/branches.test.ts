import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sampleBill, sampleRestaurant } from "@/features/demo/sample";
import { branchTotals } from "@/features/branches/lib/totals";
import { branchLabel, chosenBranch, pageAfterSwitch } from "@/features/restaurant/lib/branch";
import { billsCsv, buildReport } from "@/features/reports/lib/report";
import { OWNER, RIVAL, WAITER, createDb } from "./db";

const owner = { uid: OWNER };

describe("branches in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  type Branch = { id: string; branch_number: number; tables: unknown[]; status: string; [key: string]: unknown };
  const add = async (slug: string, copy = true, by = OWNER, from = "r1") =>
    (await db.as<{ b: Branch }>("service", "select add_branch($1, $2, 'Spice, MG Road', $3, '4 MG Road', $4) as b", [by, from, slug, copy]))[0].b;
  const finalize = async (restaurant: string) => {
    const [bill] = await db.as<{ id: string }>(
      owner,
      `insert into bills (restaurant_id, owner_id, line_items) values ($1, '${OWNER}', '[{"name":"Dal","quantity":1,"unitPrice":120}]') returning id`,
      [restaurant],
    );
    return (await db.as<{ b: { bill_label: string } }>("service", "select finalize_bill($1, $2, '2627') as b", [bill.id, OWNER]))[0].b.bill_label;
  };
  let second: Branch;

  beforeAll(async () => {
    db = await createDb();
    // The test data comes with a half-made second restaurant; start from one.
    await db.pg.exec(`
      delete from restaurants where id = 'draft';
      insert into categories (id, restaurant_id, name) values ('c1', 'r1', 'Mains');
      update menu_items set category_id = 'c1', variants = '[{"id":"half","name":"Half","price":70}]' where id = 'i1';
      update restaurants set gstin = '29ABCDE1234F1Z5', fssai = '11223344556677', tax_rate = 5, upi_id = 'spice@upi', theme = 'dark', phone = '98', whatsapp = '98', address = 'Old road',
        tables = '[{"id":"t1","label":"Table 1"}]', location = '{"lat":1,"lng":1}', ordering_enabled = true,
        i18n = '{"hi":{"name":"मसाला","tagline":"ताज़ा"}}' where id = 'r1';
    `);
    second = await add("spice-mg");
  });

  it("start with the same menu and GST, but nothing that belongs to the place", async () => {
    expect(second).toMatchObject({
      name: "Spice, MG Road", slug: "spice-mg", address: "4 MG Road", gstin: "29ABCDE1234F1Z5", tax_rate: 5, upi_id: "spice@upi", theme: "dark",
      approval_status: "approved", status: "draft", branch_number: 2, phone: "", fssai: "", whatsapp: "", tables: [], location: null, ordering_enabled: false,
      i18n: { hi: { tagline: "ताज़ा" } },
    });
    const [category] = await db.as(owner, "select id, name from categories where restaurant_id = $1", [second.id]);
    const dishes = await db.as(owner, "select id, name, price::float, category_id, variants from menu_items where restaurant_id = $1", [second.id]);
    expect(dishes).toEqual([{ id: expect.any(String), name: "Dal", price: 120, category_id: category.id, variants: [{ id: "half", name: "Half", price: 70 }] }]);
    expect([category.id, dishes[0].id]).not.toContain("i1");
    // A price changed at one branch stays there.
    await db.as(owner, "update menu_items set price = 150 where id = $1", [dishes[0].id]);
    expect(await db.as(owner, "select price::float from menu_items where id = 'i1'")).toEqual([{ price: 120 }]);
  });

  it("never give two bills of one owner the same number", async () => {
    expect([await finalize("r1"), await finalize(second.id), await finalize(second.id), await finalize("r1")]).toEqual([
      "INV-2627-0001", "B2-2627-0001", "B2-2627-0002", "INV-2627-0002",
    ]);
    const device = async (id: string) => (await db.as<{ n: number }>("service", "select register_billing_device($1, $2) as n", [id, OWNER]))[0].n;
    expect([await device("r1"), await device(second.id), await device("r1"), await device("r2")]).toEqual([1, 2, 3, 1]);
  });

  it("keep their number: it is on bills already printed", async () => {
    await db.as(owner, "update restaurants set branch_number = 1, tagline = 'x' where id = $1", [second.id]);
    expect(await db.as(owner, "select branch_number, tagline from restaurants where id = $1", [second.id])).toEqual([{ branch_number: 2, tagline: "x" }]);
  });

  it("are out of reach for other owners, browsers and another branch's staff", async () => {
    await expect(add("stolen", true, RIVAL)).rejects.toThrow(/not found/);
    await expect(db.as(owner, "select add_branch($1, 'r1', 'x', 'x', '', true)", [OWNER])).rejects.toThrow(/permission denied/);
    const waiter = { uid: WAITER, staff: true };
    await db.pg.query(
      "insert into orders (restaurant_id, short_code, table_id, table_label, access_token_hash, client_idempotency_key) values ($1, 'EF56', 't1', 'Table 1', 'h', 'k9')",
      [second.id],
    );
    expect(await db.as(waiter, "select restaurant_id from orders")).toEqual([{ restaurant_id: "r1" }]);
    expect(await db.as(waiter, "select id from menu_items where restaurant_id = $1", [second.id])).toEqual([]);
  });

  it("can start empty, and stop at five", async () => {
    const third = await add("spice-3", false);
    expect(await db.as(owner, "select id from menu_items where restaurant_id = $1", [third.id])).toEqual([]);
    await add("spice-4");
    await add("spice-5");
    await expect(add("spice-6")).rejects.toThrow(/limit of 5 restaurants/);
    await expect(add("spice-mg")).rejects.toThrow();
  });
});

describe("branches on screen", () => {
  const a = { ...sampleRestaurant, id: "a", name: "Spice", address: "Sector 14" };
  const b = { ...sampleRestaurant, id: "b", name: "Spice", address: "" , slug: "spice-2" };
  afterEach(() => void vi.unstubAllGlobals());

  it("keep one tab on its branch when another tab switches", () => {
    const store = (value: string | null) => ({ getItem: () => value });
    vi.stubGlobal("window", { sessionStorage: store("a"), localStorage: store("b") });
    expect(chosenBranch("u")).toBe("a");
    vi.stubGlobal("window", { sessionStorage: store(null), localStorage: store("b") });
    expect(chosenBranch("u")).toBe("b");
  });

  it("stay on a list, leave a single bill, and go to Tables without internet", () => {
    expect([pageAfterSwitch("/reports", true), pageAfterSwitch("/billing/123", true), pageAfterSwitch("/reports", false)]).toEqual(["/reports", "/billing", "/tables"]);
  });

  it("are told apart when they share a name", () => {
    expect([branchLabel(a, [a, b]), branchLabel(b, [a, b]), branchLabel(a, [a])]).toEqual(["Spice · Sector 14", "Spice · spice-2", "Spice"]);
  });

  it("add up, one total per currency, with the branch's name in the file", () => {
    const line = { name: "Dosa", unitPrice: 80, quantity: 1 };
    const paid = (branch: typeof a) => ({ ...sampleBill(1, [line], { type: "amount", value: 0 }, { at: new Date().toISOString(), status: "paid" }), restaurantId: branch.id });
    const row = (branch: typeof a) => ({ branch, report: buildReport([paid(branch)], []) });
    const each = row(a).report.sales;
    expect(branchTotals([row(a), row(b)])).toEqual([{ currency: a.currency, sales: each * 2 }]);
    expect(branchTotals([row(a), row({ ...b, currency: "AED" })])).toHaveLength(2);
    const file = billsCsv([paid(b), paid(a)], new Map([["a", "Sector 14"], ["b", "MG Road"]])).split("\r\n");
    expect(file[0]).toContain("Branch,Bill no");
    expect([file[1].split(",")[0], file[2].split(",")[0]]).toEqual(["Sector 14", "MG Road"]);
  });
});
