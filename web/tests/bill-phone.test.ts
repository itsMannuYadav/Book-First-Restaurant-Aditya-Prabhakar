import { beforeEach, expect, it, vi } from "vitest";
import { hashAccessToken } from "@/lib/orders/tokens";

let order: Record<string, unknown>;
let account: { suspended: boolean; modules: { billing: boolean } };
const saved = vi.fn();

vi.mock("@/lib/owner/auth", () => ({ loadAccount: async () => account }));
vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: table === "restaurants" ? { owner_id: "o" } : id === "o1" ? order : null, error: null }) }) }),
      update: (values: object) => ({ eq: (_: string, id: string) => ({ is: () => ({ select: async () => (saved(id, values), { data: [{ id }], error: null }) }) }) }),
    }),
  }),
}));

const { billPhone, saveBillPhone } = await import("@/lib/orders/bill-phone");

beforeEach(() => {
  saved.mockClear();
  order = { id: "o1", restaurant_id: "r1", status: "confirmed", source: "guest", closed_at: null, customer_phone: "", access_token_hash: hashAccessToken("secret") };
  account = { suspended: false, modules: { billing: true } };
});

it("saves a guest's number on their own order, and takes it off again", async () => {
  expect(await saveBillPhone("o1", "secret", "+91 98111 12222")).toBe("2222");
  expect(saved).toHaveBeenLastCalledWith("o1", { customer_phone: "9811112222" });
  expect(await saveBillPhone("o1", "secret", "+1 415 555 0100")).toBe("0100");
  expect(saved).toHaveBeenLastCalledWith("o1", { customer_phone: "+14155550100" });
  expect(await saveBillPhone("o1", "secret", "")).toBe("");
  expect(saved).toHaveBeenLastCalledWith("o1", { customer_phone: "" });
});

it("tells only the last digits back", async () => {
  order.customer_phone = "9811112222";
  expect(await billPhone("o1", "secret")).toBe("2222");
});

it("saves nothing with a wrong key or number", async () => {
  expect(await saveBillPhone("o1", "guess", "9811112222")).toBeNull();
  expect(await saveBillPhone("nope", "secret", "9811112222")).toBeNull();
  expect(await saveBillPhone("o1", "secret", "12345")).toBeNull();
  expect(saved).not.toHaveBeenCalled();
});

it("isn't offered once the table is closed, for other orders, or where no bills are made", async () => {
  for (const change of [{ closed_at: "2027-01-02T10:00:00Z" }, { status: "declined" }, { status: "cancelled" }, { source: "staff" }, { source: "app" }]) {
    const before = { ...order };
    Object.assign(order, change);
    expect(await billPhone("o1", "secret")).toBeNull();
    order = before;
  }
  account.modules.billing = false;
  expect(await saveBillPhone("o1", "secret", "9811112222")).toBeNull();
  expect(saved).not.toHaveBeenCalled();
});
