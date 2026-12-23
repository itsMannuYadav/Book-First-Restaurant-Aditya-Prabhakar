import { beforeAll, describe, expect, it } from "vitest";
import { byPerson } from "@/features/feedback/lib/tips";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

describe("tips", () => {
  it("adds up what each person took", () => {
    const tip = (takenBy: string, mode: string, amount: number) => ({ takenBy, mode, amount });
    expect(byPerson([tip("Ravi", "cash", 20), tip("", "upi", 10.1), tip("Ravi", "card", 30), tip("", "upi", 10.2)])).toEqual([
      { name: "Ravi", cash: 20, other: 30 },
      { name: "", cash: 0, other: 20.3 },
    ]);
  });
});

describe("feedback and tips in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const owner = { uid: OWNER };
  const rival = { uid: RIVAL };
  const waiter = { uid: WAITER, staff: true };
  type Who = Parameters<typeof db.as>[0];
  const tip = (who: Who, amount: number, bill = "b1", mode = "cash") => db.as(who, "select public.tip_save($1, $2, $3)", [bill, amount, mode]);
  const rows = (who: Who, table: string) => db.as(who, `select * from public.${table}`);
  beforeAll(async () => {
    db = await createDb();
    await db.as("service", "insert into public.bills (id, restaurant_id, owner_id, bill_number, bill_label, status, total) values ('b1', 'r1', $1, 1, 'INV-1', 'draft', 100)", [OWNER]);
    await db.as("service", "insert into public.guest_feedback (restaurant_id, order_id, rating, note) values ('r1', 'o1', 2, 'Cold soup')");
  });

  it("takes a tip only on a paid bill, by the people who take its money", async () => {
    await expect(tip(owner, 50)).rejects.toThrow(/payment first/);
    await db.as("service", "update public.bills set status = 'paid', paid_at = now(), payment_mode = 'cash' where id = 'b1'");
    for (const who of [rival, waiter, "anon"] as const) await expect(tip(who, 50)).rejects.toThrow();
    await expect(tip(owner, 50, "b1", "gold")).rejects.toThrow();
    await tip(owner, 50);
    await tip(owner, 40, "b1", "upi");
    const [saved] = await rows(owner, "tips");
    expect([Number(saved.amount), saved.mode, saved.bill_label]).toEqual([40, "upi", "INV-1"]);
    expect(Number((await db.as("service", "select total from public.bills where id = 'b1'"))[0].total)).toBe(100);
    expect(await rows(rival, "tips")).toHaveLength(0);
    expect(await rows(waiter, "tips")).toHaveLength(0);
    await tip(owner, 0);
    expect(await rows(owner, "tips")).toHaveLength(0);
  });

  it("shows feedback to the owner, who can't change or delete it", async () => {
    expect(await rows(owner, "guest_feedback")).toHaveLength(1);
    expect(await rows(rival, "guest_feedback")).toHaveLength(0);
    expect(await rows(waiter, "guest_feedback")).toHaveLength(0);
    await expect(rows("anon", "guest_feedback")).rejects.toThrow();
    await expect(db.as(owner, "update public.guest_feedback set rating = 5")).rejects.toThrow();
    await expect(db.as(owner, "delete from public.guest_feedback")).rejects.toThrow();
    await expect(db.as(owner, "insert into public.guest_feedback (restaurant_id, order_id, rating) values ('r1', 'fake', 5)")).rejects.toThrow();
    expect(await db.as(owner, "update public.guest_feedback set seen_at = now() returning id")).toHaveLength(1);
  });
});
