import { beforeEach, expect, it, vi } from "vitest";

let billing = true;
let open = true;
const inserted = vi.fn();
const restaurant = { id: "r1", owner_id: "o", status: "published", ordering_enabled: true, require_guest_gps: false, tables: [{ id: "t1", label: "Table 1", isActive: true }], currency: "₹" };

vi.mock("@/lib/supabase/env", () => ({ isServerConfigured: () => true }));
vi.mock("@/lib/security/limits", () => ({ limitKey: (...parts: string[]) => parts.join(), takeLimits: async () => ({ ok: true }) }));
vi.mock("@/lib/owner/auth", () => ({ loadAccount: async () => ({ suspended: false, modules: { orders: true, billing } }), placeOpen: async () => open }));
vi.mock("@/lib/orders/price-items", async (original) => ({ ...(await original<object>()), priceItems: async () => ({ ok: true, items: [], total: 100 }) }));
vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    rpc: async () => ({ data: [], error: null }),
    from: (table: string) => {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: table === "restaurants" ? restaurant : null, error: null }), insert: async (row: object) => (table === "orders" && inserted(row), { error: null }) };
      return query;
    },
  }),
}));

const { placeOrder, placeOrderBodySchema } = await import("@/lib/orders/place-order");

const order = async (billPhone?: string) => {
  const body = placeOrderBodySchema.parse({ restaurantId: "r1", tableId: "t1", items: [{ id: "d1", quantity: 1 }], idempotencyKey: "12345678", billPhone });
  expect((await placeOrder(body, "ip")).ok).toBe(true);
  return inserted.mock.lastCall![0].customer_phone;
};

beforeEach(() => {
  billing = true;
  open = true;
  inserted.mockClear();
});

it("keeps the number given for the bill with the order", async () => {
  expect(await order("+91 98111 12222")).toBe("9811112222");
});

it("takes the order all the same without a number, or with a wrong one", async () => {
  expect(await order()).toBeUndefined();
  expect(await order("12345")).toBeUndefined();
});

it("doesn't keep a number where no bills are made", async () => {
  billing = false;
  expect(await order("9811112222")).toBeUndefined();
});

it("takes no order for a second restaurant the plan doesn't cover", async () => {
  open = false;
  const body = placeOrderBodySchema.parse({ restaurantId: "r1", tableId: "t1", items: [{ id: "d1", quantity: 1 }], idempotencyKey: "12345678" });
  expect(await placeOrder(body, "ip")).toMatchObject({ ok: false, code: "ORDERING_DISABLED" });
  expect(inserted).not.toHaveBeenCalled();
});
