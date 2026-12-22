import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cashCsv, gap, piecesTotal, type CashCount, type CashState } from "@/features/cash/lib/cash";
import { cashLines } from "@/features/printing/lib/lines";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const CASHIER = "00000000-0000-4000-8000-000000000005";
const MANAGER = "00000000-0000-4000-8000-000000000006";
const owner = { uid: OWNER };
const cashier = { uid: CASHIER, staff: true };
const manager = { uid: MANAGER, staff: true };
type Db = Awaited<ReturnType<typeof createDb>>;
type Who = Parameters<Db["as"]>[0];

let db: Db;
let n = 0;
const uuid = () => `10000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const one = async <T,>(sql: string, params: unknown[] = [], who: Who = owner) => Object.values((await db.as(who, sql, params))[0] ?? {})[0] as T;
const state = (who: Who = owner) => one<CashState>("select public.cash_state('r1')", [], who);
const open = (amount: number, who: Who = owner) => one<CashState>("select public.cash_open('r1', $1)", [amount], who);
const move = (kind: string, amount: number, reason: string, id = uuid(), who: Who = owner) =>
  one<CashState>("select public.cash_move('r1', $1, $2, $3, $4)", [id, kind, amount, reason], who);
const close = async (counted: number, left = 0, who: Who = owner, id?: string) =>
  one<CashCount>("select public.cash_close('r1', $1, $2, $3, '{\"500\":1}', 'n')", [id ?? (await state(owner)).open!.id, counted, left], who);
const bill = (total: number, mode: string, { payments = null as unknown, at = "now()", status = "paid" } = {}) => {
  const id = `b${++n}`;
  return db.as("service", `insert into public.bills (id, restaurant_id, owner_id, status, bill_label, total, payment_mode, payments, paid_at, finalized_at, created_at)
    values ($1, 'r1', $2, $3, $1, $4, $5, $6, ${at}, ${at}, ${at})`, [id, OWNER, status, total, mode, payments && JSON.stringify(payments)]).then(() => id);
};

beforeAll(async () => {
  db = await createDb();
  await db.pg.exec(`
    insert into auth.users (id, email) values ('${CASHIER}', 'c@x'), ('${MANAGER}', 'm@x');
    insert into public.staff (id, restaurant_id, owner_id, name, role, modules) values
      ('${CASHIER}', 'r1', '${OWNER}', 'Kiran', 'cashier', '{"orders":true,"billing":true}'),
      ('${MANAGER}', 'r1', '${OWNER}', 'Meera', 'manager', '{"orders":true,"billing":true,"menu":true}');
  `);
});
beforeEach(() => db.pg.exec("delete from public.cash_counts; delete from public.bills;"));

describe("cash count", () => {
  it("knows what should be in the drawer from the bills", async () => {
    await bill(999, "cash", { at: "now() - interval '1 hour'" });
    await open(2000);
    await bill(300, "cash");
    await bill(400, "upi");
    await bill(1000, "upi", { payments: [{ mode: "upi", amount: 600 }, { mode: "cash", amount: 250.5 }, { mode: "cash", amount: 149.5 }] });
    await move("out", 150, "Vegetables");
    await move("in", 500, "Change from the bank");
    const { open: now } = await state();
    expect(now).toMatchObject({ opening: 2000, cashSales: 700, cashBills: 2, in: 500, out: 150, expected: 3050, openingExpected: null });
    const done = await close(3000, 2000);
    expect(done).toMatchObject({ counted: 3000, expected: 3050, leftIn: 2000, closedBy: "", note: "n", pieces: { 500: 1 } });
    expect(gap(done)).toBe(-50);
    expect((await state()).days).toHaveLength(1);
  });

  it("doesn't let a bill voided later hide a shortage", async () => {
    await open(0);
    const id = await bill(500, "cash");
    await close(0);
    await db.as("service", "update public.bills set status = 'void', voided_at = now() where id = $1", [id]);
    const [day] = (await state()).days;
    expect(day).toMatchObject({ expected: 500, counted: 0, changedSince: -500, voided: 500, voidedBills: 1 });
    // A bill made without internet arrives late: also shown, not mixed in.
    await bill(120, "cash", { at: `'${day.openedAt}'::timestamptz` });
    expect((await state()).days[0]).toMatchObject({ expected: 500, changedSince: -380 });
  });

  it("checks the next opening against what was left, with bills made in between", async () => {
    await open(100);
    await close(100, 80);
    await bill(40, "cash");
    expect((await state()).openingExpected).toBe(120);
    expect((await open(90)).open).toMatchObject({ opening: 90, openingExpected: 120, cashSales: 0 });
  });

  it("counts a repeated tap once", async () => {
    await open(100);
    await expect(open(100)).rejects.toThrow("already open");
    const id = uuid();
    await move("out", 10, "Milk", id);
    expect((await move("out", 10, "Milk", id)).open!.moves).toHaveLength(1);
    const count = (await state()).open!.id;
    await close(90, 0, owner, count);
    expect(await close(90, 0, owner, count)).toMatchObject({ counted: 90 });
    await expect(close(80, 0, owner, count)).rejects.toThrow("already counted");
    await expect(move("out", 10, "Milk")).rejects.toThrow("opening cash first");
  });

  it("keeps undone entries and earlier counts in sight", async () => {
    await open(100);
    const id = uuid();
    await move("out", 60, "Gas", id, cashier);
    const after = await one<CashState>("select public.cash_move_undo('r1', $1)", [id]);
    expect(after.open).toMatchObject({ out: 0, expected: 100, moves: [{ reason: "Gas", by: "Kiran", undoneBy: "" }] });
    const first = await close(1000, 0, cashier);
    await expect(one("select public.cash_reopen('r1', $1)", [first.id], cashier)).rejects.toThrow("Only the owner or a manager");
    const again = await one<CashState>("select public.cash_reopen('r1', $1)", [first.id], manager);
    expect(again.open).toMatchObject({ earlier: [{ counted: 1000, expected: 100, by: "Kiran" }], counted: null });
    await close(100);
    await open(5);
    await expect(one("select public.cash_reopen('r1', $1)", [first.id])).rejects.toThrow("Only the last count");
  });

  it("asks cashiers to count without telling them the amount", async () => {
    await open(100, cashier);
    await bill(50, "cash");
    const seen = await state(cashier);
    expect(seen).toMatchObject({ full: false, days: [], openingExpected: null });
    for (const key of ["expected", "cashSales", "voided", "openingExpected"]) expect(seen.open).not.toHaveProperty(key);
    expect((await state(manager)).open).toMatchObject({ expected: 150, openedBy: "Kiran" });
    expect(await close(150, 100, cashier)).toMatchObject({ expected: 150 });
  });

  it("refuses strangers, waiters and wrong numbers", async () => {
    for (const who of [{ uid: WAITER, staff: true }, { uid: RIVAL }]) {
      await expect(state(who)).rejects.toThrow("can't see");
      await expect(open(1, who)).rejects.toThrow("can't count");
    }
    await expect(state("anon")).rejects.toThrow("permission denied");
    await expect(db.as(owner, "select * from public.cash_counts")).rejects.toThrow("permission denied");
    await expect(db.as(owner, "select * from public.cash_between('r1', now(), now(), 'paid')")).rejects.toThrow("permission denied");
    await expect(open(-1)).rejects.toThrow("Check the cash amount");
    await expect(one("select public.cash_open('r1', 'NaN'::numeric)")).rejects.toThrow("Check the cash amount");
    await open(100);
    await expect(move("out", 0, "x")).rejects.toThrow("Check the cash amount");
    await expect(move("out", 5, " ")).rejects.toThrow("what it was for");
    await expect(close(10, 20)).rejects.toThrow("leave more");
    await expect(one("select public.cash_move_undo('r2', $1)", [uuid()])).rejects.toThrow("can't count");
  });

  it("adds up notes, and writes one row per count for Excel", async () => {
    expect(piecesTotal({ 500: 3, 20: 2, 1: 7 })).toBe(1547);
    await open(100);
    const done = await close(90);
    const file = cashCsv([done]);
    expect(file.split("\r\n")[1]).toContain(",100,0,0,0,100,90,-10,0,");
    expect(cashLines(done, { name: "Spice", currency: "₹" })).toContainEqual(expect.objectContaining({ left: "SHORT", right: "₹10" }));
  });
});
