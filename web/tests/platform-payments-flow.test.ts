import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const reconcilePlan = vi.fn();
const audit = vi.fn();
const fetchMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc,
    // Every order in these tests belongs to "owner-1".
    from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: id === "order_Ours" ? { owner_uid: "owner-1" } : null, error: null }) }) }) }),
  }),
}));
vi.mock("@/lib/owner/entitlements-server", () => ({ reconcilePlan }));
vi.mock("@/lib/admin/audit", () => ({ writeAdminAuditLog: audit }));

const { finishPlanPayment, platformMessage } = await import("@/lib/payments/platform");

const sign = (text: string, key: string) => createHmac("sha256", key).update(text).digest("hex");
const owner = { uid: "owner-1", email: "o@x" };
const payment = (over: object = {}) => ({ id: "pay_Abcd", order_id: "order_Ours", status: "captured", method: "upi", amount: 29900, currency: "INR", ...over });
const message = (entity: object, event = "payment.captured") => JSON.stringify({ event, payload: { payment: { entity } } });

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: "paid", error: null });
  fetchMock.mockResolvedValue({ ok: true, json: async () => payment() });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_AbCdEf1234");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "key-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "hook-secret");
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Razorpay's message about an owner's payment", () => {
  it("switches the add-ons on only when Razorpay signed it", async () => {
    const raw = message(payment());
    expect(await platformMessage(raw, sign(raw, "someone-else"))).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(await platformMessage(raw, sign(raw, "hook-secret"))).toBe(true);
    expect(rpc).toHaveBeenCalledWith("platform_paid", { p_order: "order_Ours", p_payment: "pay_Abcd", p_amount: 299 });
    expect(reconcilePlan).toHaveBeenCalledWith("owner-1");
    expect(audit).toHaveBeenCalledOnce();
  });

  it("notes a repeat once", async () => {
    rpc.mockResolvedValue({ data: "already", error: null });
    const raw = message(payment(), "order.paid");
    await platformMessage(raw, sign(raw, "hook-secret"));
    expect(reconcilePlan).toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("ignores money that isn't in, another currency and other orders", async () => {
    for (const entity of [payment({ status: "authorized" }), payment({ currency: "USD" }), payment({ order_id: "order_Theirs" })]) {
      const raw = message(entity);
      expect(await platformMessage(raw, sign(raw, "hook-secret"))).toBe(true);
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("the browser saying it paid", () => {
  const good = sign("order_Ours|pay_Abcd", "key-secret");

  it("is checked against the signature and Razorpay itself", async () => {
    expect(await finishPlanPayment(owner, "order_Ours", "pay_Abcd", good)).toBe(true);
    await expect(finishPlanPayment(owner, "order_Ours", "pay_Abcd", sign("x", "key-secret"))).rejects.toThrow();
    await expect(finishPlanPayment({ uid: "owner-2", email: "r@x" }, "order_Ours", "pay_Abcd", good)).rejects.toThrow();
    fetchMock.mockResolvedValue({ ok: true, json: async () => payment({ order_id: "order_Other" }) });
    rpc.mockClear();
    expect(await finishPlanPayment(owner, "order_Ours", "pay_Abcd", good)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
