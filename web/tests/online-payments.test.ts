import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { KEY_ID, seal, toPaise, unseal, validPayment, validWebhook } from "@/lib/payments/razorpay";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const sign = (text: string, key: string) => createHmac("sha256", key).update(text).digest("hex");

describe("razorpay", () => {
  it("believes only what was signed with the restaurant's secret", () => {
    const good = sign("order_A|pay_B", "s1");
    expect(validPayment("order_A", "pay_B", good, "s1")).toBe(true);
    expect(validPayment("order_X", "pay_B", good, "s1")).toBe(false);
    expect(validPayment("order_A", "pay_X", good, "s1")).toBe(false);
    expect(validPayment("order_A", "pay_B", good, "s2")).toBe(false);
    expect(validPayment("order_A", "pay_B", "", "s1")).toBe(false);
    const raw = '{"event":"payment.captured"}';
    expect(validWebhook(raw, sign(raw, "w"), "w")).toBe(true);
    expect(validWebhook(`${raw} `, sign(raw, "w"), "w")).toBe(false);
  });

  it("keeps the secrets unreadable without the server's key", () => {
    const sealed = seal("rzp-secret", "master");
    expect(sealed).not.toContain("rzp-secret");
    expect(seal("rzp-secret", "master")).not.toBe(sealed);
    expect(unseal(sealed, "master")).toBe("rzp-secret");
    expect(unseal(sealed, "other")).toBeNull();
    expect(unseal("rubbish", "master")).toBeNull();
  });

  it("counts in paise, and knows a key ID", () => {
    expect([567, 0.1 + 0.2, 1.005, 19.99].map(toPaise)).toEqual([56700, 30, 100, 1999]);
    expect(["rzp_live_AbCdEf1234", "rzp_test_AbCdEf1234", "AbCdEf1234", "rzp_live_"].map((k) => KEY_ID.test(k))).toEqual([true, true, false, false]);
  });
});

describe("online payments in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const owner = { uid: OWNER };
  const waiter = { uid: WAITER, staff: true };
  const paid = async (order: string, payment: string, amount: number, method = "upi") =>
    (await db.as("service", "select public.online_paid($1, $2, $3, $4) as r", [order, payment, method, amount]))[0].r;
  const bill = async (id: string) => (await db.as("service", "select status, payment_mode, paid_at from public.bills where id = $1", [id]))[0];
  const make = async (id: string, total = 567, status = "finalized") => {
    await db.as("service", "insert into public.bills (id, restaurant_id, owner_id, bill_number, bill_label, status, total) values ($1, 'r1', $2, $3, $1, 'draft', $4)", [id, OWNER, Math.floor(Math.random() * 1e6), total]);
    await db.as("service", "update public.bills set status = $2, total = $3 where id = $1", [id, status, total]);
    await db.as("service", "insert into public.online_payments (id, restaurant_id, bill_id, bill_label, key_id, amount) values ($1, 'r1', $2, $2, 'k', $3)", [`order_${id}`, id, total]);
  };
  beforeAll(async () => {
    db = await createDb();
  });

  it("pays the bill once, however often it is reported", async () => {
    await make("b1");
    expect(await paid("order_b1", "pay_1", 567)).toBe("paid");
    expect(await paid("order_b1", "pay_1", 567)).toBe("paid");
    const row = await bill("b1");
    expect([row.status, row.payment_mode]).toEqual(["paid", "upi"]);
    expect(row.paid_at).toBeTruthy();
    expect(await paid("order_nothing", "pay_9", 567)).toBe("unknown");
  });

  it("keeps money for a settled, cancelled or different bill apart", async () => {
    await make("b2");
    await db.as("service", "update public.bills set status = 'paid', payment_mode = 'cash', paid_at = now() where id = 'b2'");
    expect(await paid("order_b2", "pay_2", 567)).toBe("extra");
    expect((await bill("b2")).payment_mode).toBe("cash");
    await make("b3");
    expect(await paid("order_b3", "pay_3", 1)).toBe("extra");
    expect((await bill("b3")).status).toBe("finalized");
    await make("b4");
    expect(await paid("order_b4", "pay_4", 567, "wallet")).toBe("paid");
    expect((await bill("b4")).payment_mode).toBe("other");
  });

  it("allows one open payment per bill", async () => {
    await make("b5");
    await expect(db.as("service", "insert into public.online_payments (id, restaurant_id, bill_id, key_id, amount) values ('order_again', 'r1', 'b5', 'k', 567)")).rejects.toThrow();
  });

  it("never shows the keys, and lets nobody mark a bill paid this way", async () => {
    await db.as("service", "insert into public.payment_keys values ('r1', 'k', 's', 'w', now())");
    for (const who of [owner, waiter, "anon"] as const) {
      await expect(db.as(who, "select * from public.payment_keys")).rejects.toThrow();
      await expect(db.as(who, "select public.online_paid('order_b5', 'p', 'upi', 567)")).rejects.toThrow();
    }
  });

  it("shows extra money to the owner only, who can tick it off and nothing else", async () => {
    const see = async (who: Parameters<typeof db.as>[0]) => (await db.as(who, "select id from public.online_payments where status = 'extra'")).length;
    expect([await see(owner), await see({ uid: RIVAL }), await see(waiter)]).toEqual([2, 0, 0]);
    await expect(db.as(owner, "update public.online_payments set status = 'paid'")).rejects.toThrow();
    await expect(db.as(owner, "update public.online_payments set amount = 1")).rejects.toThrow();
    const done = await db.as(owner, "update public.online_payments set refunded_at = now() where id = 'order_b2' returning id");
    expect(done).toHaveLength(1);
    expect((await db.as(owner, "update public.online_payments set refunded_at = now() where id = 'order_b1' returning id"))).toHaveLength(0);
  });
});
