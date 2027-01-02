import { createHmac } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.fn();
const inserted = vi.fn();
const tellPackPaid = vi.fn();
const fetchMock = vi.fn();
let addOns: object = {};

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc,
    from: (table: string) => ({
      insert: async (row: object) => (inserted(table, row), { error: null }),
      select: () => ({
        limit: async () => ({ data: [], error: null }),
        eq: (_: string, id: string) => ({
          maybeSingle: async () => ({
            data: table === "users" ? { add_ons: addOns } : table === "whatsapp_packs" && id === "order_Pack" ? { owner_uid: "owner-1", messages: 500 } : null,
            error: null,
          }),
          eq: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/owner/entitlements-server", () => ({ reconcilePlan: vi.fn(), startTrials: vi.fn() }));
vi.mock("@/lib/owner/offers-server", () => ({ currentOffer: vi.fn() }));
vi.mock("@/lib/reminders/whatsapp-server", () => ({ tellPaid: vi.fn(), tellPackPaid }));
vi.mock("@/lib/admin/audit", () => ({ writeAdminAuditLog: vi.fn() }));

const { finishPlanPayment, platformMessage, startPackPayment } = await import("@/lib/payments/platform");

const sign = (text: string, key: string) => createHmac("sha256", key).update(text).digest("hex");
const owner = { uid: "owner-1", email: "o@x" };
const payment = { id: "pay_Abcd", order_id: "order_Pack", status: "captured", method: "upi", amount: 25000, currency: "INR" };
const paidCall = ["whatsapp_pack_paid", { p_order: "order_Pack", p_payment: "pay_Abcd", p_amount: 250 }];

beforeEach(() => {
  vi.clearAllMocks();
  addOns = { orders: { trialEndsAt: new Date(Date.now() + 86_400_000).toISOString() } };
  rpc.mockResolvedValue({ data: "paid", error: null });
  vi.stubGlobal("fetch", fetchMock);
  for (const [name, value] of Object.entries({
    RAZORPAY_KEY_ID: "rzp_live_AbCdEf1234",
    RAZORPAY_KEY_SECRET: "key-secret",
    RAZORPAY_WEBHOOK_SECRET: "hook-secret",
    WHATSAPP_TOKEN: "t",
    WHATSAPP_GUEST_PHONE_ID: "777",
    WHATSAPP_APP_SECRET: "s",
    WHATSAPP_VERIFY_TOKEN: "v",
  }))
    vi.stubEnv(name, value);
});

it("charges our own price for a pack, and sells none once the trial is over", async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "order_New" }) });
  expect(await startPackPayment(owner, 1000)).toMatchObject({ orderId: "order_New", amount: 50000 });
  expect(inserted).toHaveBeenCalledWith("whatsapp_packs", { id: "order_New", owner_uid: "owner-1", messages: 1000, amount: 500 });
  inserted.mockClear();
  addOns = { orders: { trialEndsAt: new Date(Date.now() - 1000).toISOString() } };
  await expect(startPackPayment(owner, 500)).rejects.toThrow("Choose a plan");
  expect(inserted).not.toHaveBeenCalled();
});

it("adds the pack when Razorpay says it is paid, and sends one receipt", async () => {
  const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: payment } } });
  expect(await platformMessage(raw, sign(raw, "wrong"))).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
  expect(await platformMessage(raw, sign(raw, "hook-secret"))).toBe(true);
  expect(rpc.mock.calls).toEqual([paidCall]);
  rpc.mockResolvedValue({ data: "already", error: null });
  await platformMessage(raw, sign(raw, "hook-secret"));
  expect(tellPackPaid).toHaveBeenCalledExactlyOnceWith("owner-1", { amount: 250, id: "pay_Abcd", messages: 500 });
});

it("adds the pack when the browser says so, for its own buyer only", async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => payment });
  const good = sign("order_Pack|pay_Abcd", "key-secret");
  await expect(finishPlanPayment({ uid: "owner-2", email: "r@x" }, "order_Pack", "pay_Abcd", good)).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
  expect(await finishPlanPayment(owner, "order_Pack", "pay_Abcd", good)).toBe(true);
  expect(rpc.mock.calls).toEqual([paidCall]);
});
