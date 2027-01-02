import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnerActor } from "@/lib/owner/auth";

const rpc = vi.fn();
const fetchMock = vi.fn();
const marked = vi.fn();
const stopped = vi.fn();
let addOns: object = {};
const bill = { id: "b1", restaurant_id: "r1", owner_id: "owner-1", status: "paid", bill_label: "INV-2627-0007", total: 448, currency: "₹", customer_phone: "9811112222", customer_name: "Asha", finalized_at: "2027-01-02T08:00:00.000Z", restaurant_snapshot: { name: "Spice\nRoom", upiId: "a@upi" } };

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc,
    from: (table: string) => {
      const row = table === "users" ? { add_ons: addOns } : table === "whatsapp_messages" ? { bill_id: "b1" } : bill;
      const chain = { eq: () => chain, maybeSingle: async () => ({ data: row, error: null }) };
      return {
        select: () => chain,
        update: (values: object) => ({ eq: (_: string, id: string) => ({ eq: async () => (marked(id, values), { error: null }) }) }),
        upsert: async (values: object) => (stopped(values), { error: null }),
      };
    },
  }),
}));

const { billByLink, guestWhatsAppEvent, sendGuestBill } = await import("@/lib/whatsapp/guest-server");

const actor = { uid: "owner-1", accountUid: "owner-1", approved: true } as OwnerActor;
const ID = "11111111-2222-4333-8444-555555555555";

beforeEach(() => {
  vi.clearAllMocks();
  addOns = { billing: { trialEndsAt: new Date(Date.now() + 86_400_000).toISOString() } };
  rpc.mockResolvedValue({ data: { result: "taken", id: ID, left: 42 }, error: null });
  fetchMock.mockImplementation(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("WHATSAPP_TOKEN", "t");
  vi.stubEnv("WHATSAPP_GUEST_PHONE_ID", "777");
  vi.stubEnv("WHATSAPP_APP_SECRET", "app-secret");
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "v");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sending a guest their bill", () => {
  it("goes out from the guests' number, with a private link to the bill", async () => {
    expect(await sendGuestBill(actor, "b1", "98111 12222")).toBe(42);
    expect(rpc).toHaveBeenCalledWith("whatsapp_take", expect.objectContaining({ p_phone: "919811112222", p_free: 100, p_since: expect.any(String) }));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/777/messages");
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({ to: "919811112222", biz_opaque_callback_data: ID, template: { name: "menu_guest_bill_v1" } });
    const [header, body, button] = sent.template.components;
    expect(header.parameters[0].image.link).toMatch(/your-bill\.png$/);
    expect(body.parameters.map((p: { text: string }) => p.text).slice(0, 3)).toEqual(["Spice Room", "INV-2627-0007", "₹448"]);
    expect(button).toMatchObject({ type: "button", sub_type: "url", parameters: [{ text: rpc.mock.calls[0][1].p_link }] });
  });

  it("stops when the trial is over, abroad, unapproved, for another restaurant, or at zero", async () => {
    await expect(sendGuestBill(actor, "b1", "+1 415 555 0100")).rejects.toThrow("Indian");
    await expect(sendGuestBill({ ...actor, approved: false }, "b1", "9811112222")).rejects.toThrow("approves");
    await expect(sendGuestBill({ ...actor, staff: { restaurantId: "r2", role: "cashier", name: "" } }, "b1", "9811112222")).rejects.toThrow("Bill not found");
    addOns = { billing: { trialEndsAt: new Date(Date.now() - 1000).toISOString() } };
    await expect(sendGuestBill(actor, "b1", "9811112222")).rejects.toThrow("Choose a plan");
    expect(rpc).not.toHaveBeenCalled();
    addOns = { billing: { manual: true } };
    rpc.mockResolvedValue({ data: { result: "empty" }, error: null });
    await expect(sendGuestBill(actor, "b1", "9811112222")).rejects.toThrow("No WhatsApp messages left");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives the message back when WhatsApp says no, not when it doesn't answer", async () => {
    fetchMock.mockResolvedValue(new Response("no", { status: 400 }));
    await expect(sendGuestBill(actor, "b1", "9811112222")).rejects.toThrow("not counted");
    expect(marked).toHaveBeenCalledWith(ID, { state: "failed" });
    marked.mockClear();
    fetchMock.mockRejectedValue(new Error("timeout"));
    await expect(sendGuestBill(actor, "b1", "9811112222")).rejects.toThrow("slow to answer");
    expect(marked).not.toHaveBeenCalled();
  });
});

describe("WhatsApp's own messages to us", () => {
  const event = (value: object, phone = "777") => JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: phone }, ...value } }] }] });
  const sign = (raw: string, secret = "app-secret") => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;

  it("count only when signed, and only for our guests' number", async () => {
    const raw = event({ statuses: [{ status: "delivered", biz_opaque_callback_data: ID }] });
    expect(await guestWhatsAppEvent(raw, sign(raw, "other"))).toBe(false);
    expect(marked).not.toHaveBeenCalled();
    expect(await guestWhatsAppEvent(raw, sign(raw))).toBe(true);
    expect(marked).toHaveBeenCalledWith(ID, { state: "delivered" });
    marked.mockClear();
    const theirs = event({ statuses: [{ status: "failed", biz_opaque_callback_data: ID }] }, "888");
    expect(await guestWhatsAppEvent(theirs, sign(theirs))).toBe(true);
    expect(marked).not.toHaveBeenCalled();
  });

  it("note a guest who replies STOP", async () => {
    const raw = event({ messages: [{ from: "919811112222", text: { body: " Stop. " } }, { from: "919811113333", text: { body: "don't stop the music" } }] });
    await guestWhatsAppEvent(raw, sign(raw));
    expect(stopped.mock.calls).toEqual([[{ phone: "919811112222" }]]);
  });
});

it("opens the bill without the guest's own details", async () => {
  expect(await billByLink("short")).toBeNull();
  const opened = (await billByLink("a".repeat(24)))!;
  expect(opened).toMatchObject({ total: 448, billLabel: "INV-2627-0007" });
  expect(JSON.stringify(opened)).not.toMatch(/9811112222|Asha|a@upi/);
});
