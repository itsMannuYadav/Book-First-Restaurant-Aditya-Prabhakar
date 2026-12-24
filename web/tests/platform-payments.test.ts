import { beforeAll, describe, expect, it } from "vitest";
import { platformKeys } from "@/lib/payments/platform";
import { createDb, OWNER, RIVAL } from "./db";

const env = (keyId: string, extra: Record<string, string> = {}) => ({ RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "w", ...extra });

describe("our own Razorpay keys", () => {
  it("need all three, and keep pretend money to the test account", () => {
    expect(platformKeys("a@x", env("rzp_live_AbCdEf1234"))).not.toBeNull();
    expect(platformKeys("a@x", { ...env("rzp_live_AbCdEf1234"), RAZORPAY_WEBHOOK_SECRET: "" })).toBeNull();
    expect(platformKeys("a@x", {})).toBeNull();
    expect(platformKeys("a@x", env("rzp_test_AbCdEf1234"))).toBeNull();
    expect(platformKeys("a@x", env("rzp_test_AbCdEf1234", { RAZORPAY_TEST_EMAIL: "b@x" }))).toBeNull();
    expect(platformKeys("A@x", env("rzp_test_AbCdEf1234", { RAZORPAY_TEST_EMAIL: "a@x" }))).not.toBeNull();
  });
});

describe("an owner's payment in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const paid = async (order: string, payment: string, amount: number) =>
    (await db.as("service", "select public.platform_paid($1, $2, $3) as r", [order, payment, amount]))[0].r;
  const make = (id: string, addOns: string, months: number, amount: number) =>
    db.as("service", "insert into public.platform_payments (id, owner_uid, add_ons, months, amount) values ($1, $2, $3, $4, $5)", [id, OWNER, addOns, months, amount]);
  const plan = async () => (await db.as("service", "select add_ons from public.users where uid = $1", [OWNER]))[0].add_ons as Record<string, Record<string, string>>;
  const daysAhead = (iso: string) => (Date.parse(iso) - Date.now()) / 86_400_000;

  beforeAll(async () => {
    db = await createDb();
  });

  it("adds the months once, after the free trial", async () => {
    const trialEnds = new Date(Date.now() + 10 * 86_400_000).toISOString();
    await db.as("service", "update public.users set add_ons = $2 where uid = $1", [OWNER, JSON.stringify({ orders: { trialEndsAt: trialEnds, requestedAt: trialEnds } })]);
    await make("order_1", "{orders,billing}", 1, 448);
    expect(await paid("order_1", "pay_1", 448)).toBe("paid");
    const first = await plan();
    expect(daysAhead(first.orders.paidUntil)).toBeGreaterThan(37);
    expect(daysAhead(first.billing.paidUntil)).toBeGreaterThan(27);
    expect(daysAhead(first.billing.paidUntil)).toBeLessThan(32);
    expect(first.orders.requestedAt).toBeUndefined();
    expect(await paid("order_1", "pay_1", 448)).toBe("already");
    expect(await plan()).toEqual(first);
  });

  it("refuses a different amount or an unknown order", async () => {
    await make("order_2", "{staff}", 12, 990);
    expect(await paid("order_2", "pay_2", 1)).toBe("mismatch");
    expect((await plan()).staff).toBeUndefined();
    expect(await paid("order_none", "pay_3", 990)).toBe("unknown");
  });

  it("is closed to owners and guests", async () => {
    for (const who of [{ uid: OWNER }, { uid: RIVAL }, "anon"] as const) {
      await expect(db.as(who, "select * from public.platform_payments")).rejects.toThrow();
      await expect(db.as(who, "select public.platform_paid('order_2', 'p', 990)")).rejects.toThrow();
    }
  });
});
