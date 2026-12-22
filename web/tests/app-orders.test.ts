import { describe, expect, it } from "vitest";
import { sampleOrder, sampleRestaurant, sampleItems } from "@/features/demo/sample";
import { offlineOrder, orderPayload, type Op } from "@/features/pos/lib/outbox";
import { buildTabs, tabState } from "@/features/pos/lib/tabs";
import { appOrdersCsv, buildReport } from "@/features/reports/lib/report";
import { channelLabel, channelName, sameRef } from "@/lib/channels/names";
import { alreadyDone, readEvent, statusBody, type AppOrder } from "@/lib/channels/urbanpiper";
import { staffOrderSchema } from "@/lib/pos/schemas";
import { createDb, OWNER } from "./db";

/** The example in UrbanPiper's Order Relay page, cut to the parts that matter. */
const relay = (details: object = {}, platform: object = {}) => ({
  customer: { name: "testuser", phone: "9999991234", email: null, address: { line_1: "12 Main Rd", line_2: null, landmark: "Temple", sub_locality: "HSR Layout", city: "Bengaluru", pin: "560102" } },
  order: {
    details: {
      id: 3444567, channel: "zomato", merchant_ref_id: "1218004251", created: 1524666683480, delivery_datetime: 1524669383480,
      discount: 100, total_external_discount: 20, order_subtotal: 645, total_charges: 50, total_taxes: 30.25, order_total: 625.25,
      instructions: "Make it spicy", order_type: "delivery", state: "Placed", order_state: "Placed",
      ext_platforms: [{ id: "1218004251", name: "zomato", kind: "food_aggregator", delivery_type: "partner", extras: { order_otp: "9337", cash_to_be_collected: 252 }, ...platform }],
      ...details,
    },
    items: [
      { id: 46898, merchant_id: "13", title: "Margherita Pizza", price: 0, quantity: 2, total: 600, instructions: "extra spicy", options_to_add: [{ title: "Small", quantity: 1 }, { title: "Cheese", quantity: 2 }], options_to_remove: [{ title: "Onion" }] },
      { id: 134415, merchant_id: null, title: "Veg Biryani", price: 45, quantity: 1, total: 45, options_to_add: null, instructions: null },
    ],
    next_state: "Acknowledged", payment: [{ amount: 600, option: "cash" }], store: { id: 1712, merchant_ref_id: "r1", name: "HSR" },
  },
});
const read = (...args: Parameters<typeof relay>): AppOrder => {
  const event = readEvent("18", relay(...args));
  if (event?.kind !== "order") throw new Error("not an order");
  return event.order;
};

describe("reading an order from UrbanPiper", () => {
  it("keeps what the kitchen and the counter need", () => {
    const order = read();
    expect(order).toMatchObject({
      remoteId: "3444567", restaurantId: "r1", channel: "zomato", channelRef: "1218004251", status: "pending", orderType: "delivery",
      note: "Make it spicy", customerPhone: "", info: { pickupCode: "9337" },
    });
    expect(order.items).toEqual([
      { id: "13", name: "Margherita Pizza", price: 300, quantity: 2, detail: "Small · Cheese × 2 · No Onion · extra spicy" },
      { id: "134415", name: "Veg Biryani", price: 45, quantity: 1 },
    ]);
    // Food 645 + packing 50 − the restaurant's own 80 off. The app funds the other 20 and pays the GST.
    expect(order.total).toBe(615);
    expect(order.info.address).toBeUndefined();
  });
  it("tells a restaurant that delivers by itself where to go and what to collect", () => {
    const order = read({}, { delivery_type: "self" });
    expect(order.note).toBe("YOUR RIDER DELIVERS · COLLECT 252 CASH · Make it spicy");
    expect(order.customerPhone).toBe("9999991234");
    expect(order.info.address).toBe("12 Main Rd, Temple, HSR Layout, Bengaluru, 560102");
  });
  it("marks an order for later, a pickup, and one that comes after an outage", () => {
    expect(read({ delivery_datetime: 1524666683480 + 5 * 3_600_000 }).note).toMatch(/^FOR LATER: 26 Apr, 1:01/);
    expect(read({ order_type: "pickup" }).orderType).toBe("takeaway");
    expect(read({ order_state: "Acknowledged" }).status).toBe("confirmed");
    // Zomato's rider says the last 4 digits of the number sent along.
    expect(read({}, { extras: {} }).info.pickupCode).toBe("1234");
  });
  it("reads status, rider and cancel requests, and ignores the rest", () => {
    const status = { order_id: 3444567, store_id: "r1", new_state: "Dispatched", message: null };
    expect(readEvent("60008", status)).toMatchObject({ kind: "status", remoteId: "3444567", status: "completed" });
    expect(readEvent("60008", { ...status, new_state: "customer_cancelled", message: "Wrong address" })).toMatchObject({ kind: "cancel_asked", message: "Wrong address" });
    expect(readEvent("60012", { order_id: 1, store: { ref_id: "r1" }, delivery_info: { current_state: "assigned", delivery_person_details: { name: "Spock", phone: "98" } } }))
      .toMatchObject({ kind: "rider", rider: { name: "Spock", phone: "98", state: "assigned" } });
    expect(readEvent("60013", {})).toBeNull();
    expect(() => readEvent("18", { order: {} })).toThrow();
  });
  it("answers in their words", () => {
    const delivery = { orderType: "delivery" as const, cancelAsked: false };
    expect(statusBody("confirmed", delivery)).toEqual({ new_status: "Acknowledged" });
    expect(statusBody("completed", delivery)).toEqual({ new_status: "Dispatched" });
    expect(statusBody("completed", { ...delivery, orderType: "takeaway" })).toEqual({ new_status: "Completed" });
    expect(statusBody("cancelled", delivery)).toBeNull();
    expect(statusBody("cancelled", { ...delivery, cancelAsked: true })).toMatchObject({ extra: { accept_customer_cancellation: true } });
    expect(alreadyDone({ err_code: "err_order_already_in_status" })).toBe(true);
    expect(alreadyDone({ err_code: "err_order_missing_ack" })).toBe(false);
  });
});

describe("app orders at the counter", () => {
  const line = { id: "d", name: "Dosa", price: 80, quantity: 2 };
  const app = (more: object = {}) => sampleOrder([line], { orderType: "delivery", channel: "zomato", channelRef: "1218004251", tableLabel: "Zomato 4251", ...more });
  const counter = (order: ReturnType<typeof app>) => buildTabs({ tables: [], orders: [order], bills: [], billsTables: true, now: Date.now() }).counter;

  it("go by the end of their number", () => {
    expect(channelLabel("zomato", "121800 4251")).toBe("Zomato 4251");
    expect(channelName("magic_pin")).toBe("Magic pin");
    expect([sameRef("1218004251", "4251"), sameRef("4251", "4251"), sameRef("1218004251", "251"), sameRef("9994251", "1114251")]).toEqual([true, true, false, false]);
  });
  it("never ask for a bill, and leave once handed over", () => {
    const [tab] = counter(app({ status: "ready" }));
    expect([tab.label, tab.unbilled.length, tabState(tab)]).toEqual(["Zomato 4251", 0, "ready"]);
    expect(counter(app({ status: "completed" }))).toEqual([]);
  });
  it("are reported apart from the money received", () => {
    const orders = [app({ status: "completed" }), app({ total: 99 }), app({ channel: "swiggy" }), app({ status: "cancelled" })];
    const report = buildReport([], [], [], orders);
    expect(report.sales).toBe(0);
    expect(report.apps).toEqual([{ channel: "zomato", count: 2, amount: 259 }, { channel: "swiggy", count: 1, amount: 160 }]);
    expect(appOrdersCsv(orders)).toContain("Zomato,1218004251,");
    expect(appOrdersCsv(orders).trim().split("\r\n")).toHaveLength(5);
  });
  it("can be keyed in without internet", () => {
    const dish = sampleItems.find((x) => !x.variants.length)!;
    const input = { type: "delivery" as const, items: [{ id: dish.id, quantity: 1 }], app: { channel: "swiggy" as const, ref: "88 1234", total: 410 }, key: crypto.randomUUID() };
    const order = offlineOrder(sampleRestaurant, sampleItems, input, "Ravi", new Date().toISOString());
    expect(order).toMatchObject({ tableLabel: "Swiggy 1234", channel: "swiggy", total: 410 });
    const op = { uid: "u", restaurantId: "r", at: order.createdAt, kind: "order", order, input } as Extract<Op, { kind: "order" }>;
    expect(staffOrderSchema.parse(orderPayload(op)).app).toEqual(input.app);
    expect(staffOrderSchema.safeParse({ ...orderPayload(op), type: "dine_in", tableId: "t1" }).success).toBe(false);
  });
});

describe("app orders in the database", () => {
  it("can't be billed, moved past the app, or used to read its keys", async () => {
    const { as } = await createDb();
    const add = (id: string, source: string) =>
      as("service", `insert into orders (id, restaurant_id, short_code, table_id, table_label, items, total, access_token_hash, client_idempotency_key, status, source, order_type, channel, channel_ref)
        values ($1, 'r1', 'ZZ11', 'delivery', 'Zomato 4251', '[{"id":"i1","name":"Dal","price":500,"quantity":1}]', 500, 'h', $1, 'confirmed', $2, 'delivery', 'zomato', '4251')`, [id, source]);
    await add("typed", "staff");
    await add("sent", "app");
    const owner = { uid: OWNER };
    await expect(
      as("service", "select bill_orders('r1', $1, $1, array['typed'], '{}', '{}', 'cash', '2627')", [OWNER]),
    ).rejects.toThrow("can't be billed here");
    expect(await as("service", "select id from bills")).toEqual([]);
    expect(await as(owner, "update orders set status = 'ready' where id = 'typed' returning id")).toHaveLength(1);
    await expect(as(owner, "update orders set status = 'ready' where id = 'sent'")).rejects.toThrow("Refresh this page");
    await expect(as(owner, "update orders set status = 'completed', channel = '' where id = 'typed'")).rejects.toThrow("Only the order status");
    await expect(as(owner, "select * from channel_accounts")).rejects.toThrow("permission denied");
    await expect(as("anon", "select * from channel_accounts")).rejects.toThrow("permission denied");
  });
});
