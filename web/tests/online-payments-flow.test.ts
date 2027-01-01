import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seal } from "@/lib/payments/razorpay";

const MASTER = "master";
const rpc = vi.fn();
const fetchMock = vi.fn();
const rows: Record<string, object> = {
  payment_keys: { key_id: "rzp_live_AbCdEf1234", key_secret: seal("key-secret", MASTER), webhook_secret: seal("hook-secret", MASTER) },
  online_payments: { id: "order_Ours", amount: 567 },
};

vi.mock("@/lib/supabase/env", () => ({ readServiceRoleKey: () => "master" }));
vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc,
    from: (table: string) => {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: rows[table], error: null }) };
      return query;
    },
  }),
}));

const { finishPayment } = await import("@/lib/payments/online");

const sign = (key: string) => createHmac("sha256", key).update("order_Ours|pay_Abcd").digest("hex");
const bill = { id: "b1", restaurantId: "r1" };
const payment = (over: object = {}) => ({ id: "pay_Abcd", order_id: "order_Ours", status: "captured", method: "upi", amount: 56700, currency: "INR", ...over });
const answer = (body: object) => fetchMock.mockResolvedValue({ ok: true, json: async () => body });

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: "paid", error: null });
  vi.stubGlobal("fetch", fetchMock);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("a guest's phone saying it paid", () => {
  it("is settled from Razorpay's answer", async () => {
    answer(payment());
    expect(await finishPayment(bill, "pay_Abcd", sign("key-secret"))).toBe("paid");
    expect(rpc).toHaveBeenCalledWith("online_paid", { p_order: "order_Ours", p_payment: "pay_Abcd", p_method: "upi", p_amount: 567 });
  });

  it("is refused when the payment was for something else", async () => {
    answer(payment({ order_id: "order_Other" }));
    expect(await finishPayment(bill, "pay_Abcd", sign("key-secret"))).toBe("failed");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("with a wrong signature counts only if Razorpay has the money", async () => {
    answer({ items: [] });
    expect(await finishPayment(bill, "pay_Abcd", sign("another"))).toBe("failed");
    expect(rpc).not.toHaveBeenCalled();
    answer({ items: [payment()] });
    expect(await finishPayment(bill, "pay_Abcd", sign("another"))).toBe("paid");
  });
});
