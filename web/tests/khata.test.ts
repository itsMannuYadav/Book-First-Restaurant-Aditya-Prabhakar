import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { CashState } from "@/features/cash/lib/cash";
import { sampleBill } from "@/features/demo/sample";
import { findAccounts, reminderUrl, wouldPass, type CreditAccount, type CreditState } from "@/features/khata/lib/khata";
import { buildReport } from "@/features/reports/lib/report";
import { LEDGERS, tallyLedgers, tallyVouchers } from "@/features/reports/lib/tally";
import { mapBillRow } from "@/lib/supabase/bills";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const CASHIER = "00000000-0000-4000-8000-000000000005";
const owner = { uid: OWNER };
const cashier = { uid: CASHIER, staff: true };
const A = "10000000-0000-4000-8000-000000000001";
type Db = Awaited<ReturnType<typeof createDb>>;
type Who = Parameters<Db["as"]>[0];
let db: Db;
let n = 0;
const uuid = () => `20000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const one = async <T,>(sql: string, params: unknown[] = [], who: Who = owner) => Object.values((await db.as(who, sql, params))[0] ?? {})[0] as T;
const save = (max: number | null, closed = false, who: Who = owner) => one<CreditState>("select public.credit_save('r1', $1, 'Asha', '98765 43211', $2, $3)", [A, max, closed], who);
const add = (kind: string, amount: number, mode: string | null = null, who: Who = owner, id = uuid()) =>
  one<CreditState>("select public.credit_add('r1', $1, $2, $3, $4, $5, '')", [A, id, kind, amount, mode], who);
const owed = async () => (await one<CreditState>("select public.credit_state('r1')")).accounts[0]?.owed;
const bill = async (total: number) => {
  const id = `k${++n}`;
  await db.as("service", `insert into public.bills (id, restaurant_id, owner_id, status, bill_label, total, finalized_at) values ($1, 'r1', $2, 'finalized', $1, $3, now())`, [id, OWNER, total]);
  return id;
};
const charge = (id: string, boss = false) => db.as("service", "select (public.credit_charge('r1', $1, $2, 'Kiran', $3)).payment_mode as mode", [A, id, boss]);

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`insert into auth.users (id, email) values ('${CASHIER}', 'c@x');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values ('${CASHIER}', 'r1', '${OWNER}', 'Kiran', 'cashier', '{"orders":true,"billing":true}');`);
});
beforeEach(() => db.pg.exec("delete from public.credit_accounts; delete from public.cash_counts; delete from public.bills;"));

describe("khata", () => {
  it("adds bills and old debts, takes payments off, and is never written twice", async () => {
    await save(1000);
    const b = await bill(600);
    expect(await charge(b)).toEqual([{ mode: "credit" }]);
    await charge(b); // its answer got lost
    expect(await owed()).toBe(600);
    await add("old", 150);
    const id = uuid();
    await add("payment", 200, "upi", cashier, id);
    await add("payment", 200, "upi", cashier, id);
    expect(await owed()).toBe(550);
    await expect(add("payment", 551, "cash")).rejects.toThrow(/more than they owe/);
    await one("select public.credit_undo('r1', $1)", [id]);
    expect(await owed()).toBe(750);
    await expect(save(1000, true)).rejects.toThrow(/settled/);
  });

  it("keeps a cashier to the limit", async () => {
    await save(500);
    const b = await bill(501);
    await expect(charge(b)).rejects.toThrow(/Asha would owe more/);
    expect(await db.as("service", "select status from public.bills where id = $1", [b])).toEqual([{ status: "finalized" }]);
    await charge(b, true);
    expect(await owed()).toBe(501);
  });

  it("forgets a voided bill", async () => {
    await save(null);
    const b = await bill(300);
    await charge(b);
    await db.as("service", "update public.bills set status = 'void' where id = $1", [b]);
    expect(await owed()).toBe(0);
    expect((await save(null, true)).accounts).toHaveLength(0);
    await expect(charge(await bill(5))).rejects.toThrow(/Account not found/);
  });

  it("puts cash received in the cash count, and only cash", async () => {
    await save(null);
    await add("old", 900);
    await one("select public.cash_open('r1', 100)");
    await charge(await bill(400));
    await add("payment", 250, "cash", cashier);
    await add("payment", 100, "upi", cashier);
    const { open } = await one<CashState>("select public.cash_state('r1')");
    expect(open).toMatchObject({ in: 250, expected: 350, cashSales: 0 });
  });

  it("is for the people it belongs to", async () => {
    await expect(save(null, false, cashier)).rejects.toThrow(/Only the owner/);
    await save(null);
    await expect(add("old", 50, null, cashier)).rejects.toThrow(/can't change/);
    for (const who of [{ uid: RIVAL }, { uid: WAITER, staff: true }]) await expect(one("select public.credit_state('r1')", [], who)).rejects.toThrow(/can't see/);
    await expect(db.as(owner, "select public.credit_charge('r1', $1, 'x', '', true)", [A])).rejects.toThrow(/permission/);
    await expect(db.as(owner, "select * from public.credit_accounts")).rejects.toThrow(/permission/);
    await expect(one("select public.credit_state('r1')", [], "anon")).rejects.toThrow(/permission/);
    await add("old", 50);
    expect(await db.as(owner, "select amount from public.credit_entries")).toHaveLength(1);
    expect(await db.as(cashier, "select amount from public.credit_entries")).toHaveLength(0);
  });

  it("is still a khata bill when read back", async () => {
    await save(null);
    const b = await bill(70);
    await charge(b);
    expect(mapBillRow((await db.as("service", "select * from public.bills where id = $1", [b]))[0]).paymentMode).toBe("credit");
  });

  it("finds people and writes a reminder", () => {
    const a: CreditAccount = { id: "1", name: "Asha Rao", phone: "98765 43211", maxOwed: 500, owed: 450, lastPaid: null };
    expect(findAccounts([a], "43211")).toHaveLength(1);
    expect(findAccounts([a], "ravi")).toHaveLength(0);
    expect([wouldPass(a, 50), wouldPass(a, 51)]).toEqual([false, true]);
    expect(decodeURIComponent(reminderUrl(a, "Spice", "₹"))).toContain("₹450");
    expect(reminderUrl({ ...a, phone: "" }, "Spice", "₹")).toBe("");
  });
});

describe("tally", () => {
  const at = "2026-12-22T20:00:00Z";
  const lines = [{ name: "Dosa", quantity: 3, unitPrice: 33.35 }];
  const paid = (no: number, more = {}) => sampleBill(no, lines, { type: "percent", value: 7 }, { at, status: "paid", paidAt: at, paymentMode: "cash", ...more });
  it("balances every voucher and dates it in India", () => {
    const bills = [paid(1), paid(2, { paymentMode: "credit" }), paid(3, { payments: [{ mode: "cash", amount: 50 }, { mode: "upi", amount: paid(3).total - 50 }] }), paid(4, { status: "finalized" }), paid(5, { status: "void" })];
    const xml = tallyVouchers(bills, [{ id: "p", amount: 99.5, mode: "upi", at }], { ...LEDGERS, sales: "Food & drinks <1>" });
    const vouchers = xml.match(/<VOUCHER [\s\S]*?<\/VOUCHER>/g)!;
    expect(vouchers).toHaveLength(4);
    for (const v of vouchers) {
      const amounts = [...v.matchAll(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g)].map((x) => Number(x[1]));
      expect(Math.abs(amounts.reduce((a, b) => a + b, 0))).toBeLessThan(0.001);
      expect(v).toContain("<DATE>20261223</DATE>");
    }
    expect(xml).toContain("Food &amp; drinks &lt;1&gt;");
    expect(vouchers[1]).toContain("Khata customers");
    expect(tallyLedgers(LEDGERS).match(/<LEDGER /g)).toHaveLength(9);
  });
  it("shows khata as a sale that wasn't paid yet", () => {
    const r = buildReport([paid(1, { paymentMode: "credit" })], [], [], [], [], [{ amount: 20, mode: "cash", at }]);
    expect([r.byMode.credit, r.byMode.cash, r.paidBack]).toEqual([r.sales, 0, 20]);
  });
});
