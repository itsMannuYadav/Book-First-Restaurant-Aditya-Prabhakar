import { beforeEach, expect, it, vi } from "vitest";

let billing = true;
let open = true;
/** An order this key already placed. */
let placed: { order_id: string; created_at: string } | null = null;
const updated = vi.fn();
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
      const query = { select: () => query, eq: () => query, update: (row: object) => (updated(row), query), maybeSingle: async () => ({ data: table === "restaurants" ? restaurant : table === "orders" ? { id: "o9", short_code: "AB12", total: 100, currency: "₹" } : placed, error: null }), insert: async (row: object) => (table === "orders" && inserted(row), { error: null }) };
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
  placed = null;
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

it("gives an order sent again after a lost answer its ticket, and doesn't cook it twice", async () => {
  placed = { order_id: "o9", created_at: new Date().toISOString() };
  const body = placeOrderBodySchema.parse({ restaurantId: "r1", tableId: "t1", items: [{ id: "d1", quantity: 1 }], idempotencyKey: "12345678" });
  const result = await placeOrder(body, "ip");
  expect(result).toMatchObject({ ok: true, orderId: "o9", shortCode: "AB12" });
  expect(updated.mock.lastCall![0].access_token_hash).toBeTruthy();
  expect(inserted).not.toHaveBeenCalled();
});
