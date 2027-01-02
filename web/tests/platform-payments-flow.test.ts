import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const reconcilePlan = vi.fn();
const startTrials = vi.fn();
let orderStatus = "open";
const audit = vi.fn();
const fetchMock = vi.fn();
const inserted = vi.fn();
/** Orders of ours not paid yet. */
let unfinished: { id: string }[] = [];

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc,
    // Every order in these tests belongs to "owner-1".
    from: () => ({
      insert: async (row: object) => (inserted(row), { error: null }),
      select: () => ({
        limit: async () => ({ data: [], error: null }),
        eq: (_: string, id: string) => ({
          maybeSingle: async () => ({ data: id === "order_Ours" ? { owner_uid: "owner-1", add_ons: ["orders"], status: orderStatus } : null, error: null }),
          eq: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: unfinished, error: null }) }) }) }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/owner/entitlements-server", () => ({ reconcilePlan, startTrials }));
const currentOffer = vi.fn();
vi.mock("@/lib/owner/offers-server", () => ({ currentOffer }));
const tellPaid = vi.fn();
vi.mock("@/lib/reminders/whatsapp-server", () => ({ tellPaid }));
vi.mock("@/lib/admin/audit", () => ({ writeAdminAuditLog: audit }));

const { findMissedPayments, finishPlanPayment, platformMessage, startPlanPayment } = await import("@/lib/payments/platform");

const sign = (text: string, key: string) => createHmac("sha256", key).update(text).digest("hex");
const owner = { uid: "owner-1", email: "o@x" };
const payment = (over: object = {}) => ({ id: "pay_Abcd", order_id: "order_Ours", status: "captured", method: "upi", amount: 29900, currency: "INR", ...over });
const message = (entity: object, event = "payment.captured") => JSON.stringify({ event, payload: { payment: { entity } } });

beforeEach(() => {
  vi.clearAllMocks();
  unfinished = [];
  orderStatus = "open";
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

  it("gives the free days before counting the paid time, once", async () => {
    const raw = message(payment());
    await platformMessage(raw, sign(raw, "hook-secret"));
    expect(startTrials).toHaveBeenCalledWith("owner-1", ["orders"], true);
    expect(startTrials.mock.invocationCallOrder[0]).toBeLessThan(rpc.mock.invocationCallOrder[0]);
    orderStatus = "paid";
    await platformMessage(raw, sign(raw, "hook-secret"));
    expect(startTrials).toHaveBeenCalledOnce();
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

describe("a payment nobody told us about", () => {
  const answer = (...items: object[]) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ items }) });

  it("is found by asking Razorpay", async () => {
    unfinished = [{ id: "order_Ours" }];
    answer(payment({ id: "pay_Bad", status: "failed" }), payment());
    expect(await findMissedPayments(owner)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("platform_paid", { p_order: "order_Ours", p_payment: "pay_Abcd", p_amount: 299 });
  });

  it("changes nothing when unpaid, or when Razorpay is down", async () => {
    expect(await findMissedPayments(owner)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    unfinished = [{ id: "order_Ours" }];
    answer(payment({ status: "failed" }));
    expect(await findMissedPayments(owner)).toBe(false);
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    fetchMock.mockRejectedValue(new Error("down"));
    expect(await findMissedPayments(owner)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops the owner paying a second time", async () => {
    unfinished = [{ id: "order_Ours" }];
    answer(payment());
    await expect(startPlanPayment(owner, ["orders"], "monthly")).rejects.toThrow("earlier payment");
    expect(inserted).not.toHaveBeenCalled();
  });
});

describe("starting a payment", () => {
  it("asks for our own price, collected automatically", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "order_New" }) });
    expect(await startPlanPayment(owner, ["orders", "billing", "orders"], "monthly")).toEqual({ keyId: "rzp_live_AbCdEf1234", orderId: "order_New", amount: 44800 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ amount: 44800, currency: "INR", payment: { capture: "automatic" } });
    expect(inserted).toHaveBeenCalledWith(expect.objectContaining({ id: "order_New", owner_uid: "owner-1", months: 1, amount: 448 }));
  });

  it("takes the offer off on the server, and stops when the owner was shown another total", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "order_New" }) });
    currentOffer.mockResolvedValue({ kind: "trial", endsAt: null, bonusMonths: 0, percent: 20 });
    await startPlanPayment(owner, ["orders"], "monthly", 239);
    expect(inserted).toHaveBeenLastCalledWith(expect.objectContaining({ months: 1, amount: 239 }));
    currentOffer.mockResolvedValue({ kind: "launch", endsAt: null, bonusMonths: 1, percent: 0 });
    await startPlanPayment(owner, ["orders"], "monthly", 299);
    expect(inserted).toHaveBeenLastCalledWith(expect.objectContaining({ months: 2, amount: 299 }));
    currentOffer.mockResolvedValue(null);
    inserted.mockClear();
    await expect(startPlanPayment(owner, ["orders"], "monthly", 239)).rejects.toThrow("price has changed");
    expect(inserted).not.toHaveBeenCalled();
  });
});

describe("the browser saying it paid", () => {
  const good = sign("order_Ours|pay_Abcd", "key-secret");

  it("is checked against the signature and Razorpay itself", async () => {
    expect(await finishPlanPayment(owner, "order_Ours", "pay_Abcd", good)).toBe(true);
    await expect(finishPlanPayment({ uid: "owner-2", email: "r@x" }, "order_Ours", "pay_Abcd", good)).rejects.toThrow();
    fetchMock.mockResolvedValue({ ok: true, json: async () => payment({ order_id: "order_Other" }) });
    rpc.mockClear();
    expect(await finishPlanPayment(owner, "order_Ours", "pay_Abcd", good)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("with a wrong signature counts only if Razorpay says our order was paid", async () => {
    const wrong = sign("order_Ours|pay_Abcd", "another-secret");
    const answer = (...items: object[]) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ items }) });
    for (const items of [[], [payment({ status: "failed" })], [payment({ order_id: "order_Other" })]]) {
      answer(...items);
      expect(await finishPlanPayment(owner, "order_Ours", "pay_Abcd", wrong)).toBe(false);
    }
    expect(rpc).not.toHaveBeenCalled();
    answer(payment());
    expect(await finishPlanPayment(owner, "order_Ours", "pay_Forged", wrong)).toBe(true);
    expect(fetchMock.mock.lastCall![0]).toContain("/orders/order_Ours/payments");
    expect(rpc).toHaveBeenCalledWith("platform_paid", { p_order: "order_Ours", p_payment: "pay_Abcd", p_amount: 299 });
  });
});
