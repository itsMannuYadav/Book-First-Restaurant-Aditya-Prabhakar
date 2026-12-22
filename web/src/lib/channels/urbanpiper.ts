import { z } from "zod";
import { MAX_GUEST_NOTE_LENGTH } from "@/constants/orders";
import type { ChannelInfo, OrderLineItem, OrderStatus, OrderType } from "@/types";

/**
 * UrbanPiper's messages, as published at
 * api-docs.urbanpiper.com/downstream/api/endpoints/order-management.
 * Only what we use is checked, and loosely: refusing an order over a field we
 * don't need would cost the restaurant that order.
 */
const ref = z.union([z.string(), z.number()]).transform(String);
const text = z.string().nullish().transform((v) => v?.trim() ?? "");
const amount = z.coerce.number().catch(0);

const option = z.object({ title: text, quantity: z.number().nullish() });
const relaySchema = z.object({
  customer: z
    .object({
      name: text,
      phone: ref.nullish(),
      address: z.object({ line_1: text, line_2: text, landmark: text, sub_locality: text, city: text, pin: ref.nullish() }).nullish(),
    })
    .nullish(),
  order: z.object({
    details: z.object({
      id: ref,
      channel: z.string().min(1),
      merchant_ref_id: ref.nullish(),
      state: text,
      order_state: text,
      order_type: text,
      created: z.number().nullish(),
      delivery_datetime: z.number().nullish(),
      instructions: text,
      order_subtotal: amount,
      total_charges: amount,
      discount: amount,
      total_external_discount: amount,
      ext_platforms: z
        .array(z.object({ id: ref.nullish(), delivery_type: text, extras: z.record(z.string(), z.unknown()).nullish() }))
        .nullish(),
    }),
    items: z
      .array(
        z.object({
          id: ref.nullish(),
          merchant_id: ref.nullish(),
          title: z.string().min(1),
          quantity: z.coerce.number().positive(),
          price: amount,
          total: z.number().nullish(),
          instructions: text,
          options_to_add: z.array(option).nullish(),
          options_to_remove: z.array(option).nullish(),
        }),
      )
      .min(1),
    store: z.object({ merchant_ref_id: ref }),
  }),
});

const statusSchema = z.object({
  order_id: ref,
  store_id: ref,
  new_state: z.string(),
  message: text,
});

const riderSchema = z.object({
  order_id: ref,
  store: z.object({ ref_id: ref }),
  delivery_info: z.object({
    current_state: text,
    delivery_person_details: z.object({ name: text, phone: ref.nullish() }).nullish(),
  }),
});

export type AppOrder = {
  remoteId: string;
  restaurantId: string;
  channel: string;
  channelRef: string;
  orderType: Exclude<OrderType, "dine_in">;
  status: OrderStatus;
  items: OrderLineItem[];
  /** The restaurant's sale: food and packing less its own discount, before GST and commission. */
  total: number;
  note: string;
  customerName: string;
  customerPhone: string;
  info: ChannelInfo;
};

export type ChannelEvent =
  | { kind: "order"; restaurantId: string; order: AppOrder }
  | { kind: "status"; restaurantId: string; remoteId: string; status: OrderStatus; message: string }
  | { kind: "cancel_asked"; restaurantId: string; remoteId: string; message: string }
  | { kind: "rider"; restaurantId: string; remoteId: string; rider: NonNullable<ChannelInfo["rider"]> };

const STATES: Record<string, OrderStatus> = {
  placed: "pending",
  acknowledged: "confirmed",
  confirmed: "confirmed",
  "food ready": "ready",
  // With the rider: off the counter, whatever happens on the road.
  dispatched: "completed",
  completed: "completed",
  cancelled: "cancelled",
};
const stateOf = (state: string): OrderStatus | undefined => STATES[state.toLowerCase()];

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Ordered this far ahead, the kitchen must not start now. */
const LATER_MS = 2 * 60 * 60 * 1000;

function readOrder(body: unknown): AppOrder {
  const { customer, order } = relaySchema.parse(body);
  const d = order.details;
  const platform = d.ext_platforms?.[0];
  const extras = platform?.extras ?? {};
  const channel = d.channel.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);
  const phone = customer?.phone ?? "";
  // Without the app's own rider, the restaurant needs to know where to go.
  const own = platform?.delivery_type === "self";
  const cash = Number(extras.cash_to_be_collected ?? 0);
  const code = extras.order_otp ? String(extras.order_otp) : channel === "zomato" ? phone.replace(/\D/g, "").slice(-4) : "";
  const later = d.delivery_datetime && d.delivery_datetime - (d.created ?? Date.now()) >= LATER_MS;
  const address = customer?.address;
  const note = [
    later
      ? `FOR LATER: ${new Date(d.delivery_datetime!).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`
      : "",
    own ? "YOUR RIDER DELIVERS" : "",
    own && cash > 0 ? `COLLECT ${cash} CASH` : "",
    d.instructions,
  ].filter(Boolean);
  return {
    remoteId: d.id,
    restaurantId: order.store.merchant_ref_id,
    channel,
    channelRef: (platform?.id || d.merchant_ref_id || d.id).slice(0, 60),
    orderType: d.order_type.toLowerCase() === "pickup" ? "takeaway" : "delivery",
    // Sent again after an outage it may be further along than "Placed".
    status: stateOf(d.order_state || d.state) ?? "pending",
    items: order.items.map((item, i) => {
      const detail = [
        ...(item.options_to_add ?? []).map((o) => (o.quantity && o.quantity > 1 ? `${o.title} × ${o.quantity}` : o.title)),
        ...(item.options_to_remove ?? []).map((o) => `No ${o.title}`),
        item.instructions,
      ].filter(Boolean).join(" · ");
      return {
        id: item.merchant_id || item.id || `line-${i + 1}`,
        name: item.title.slice(0, 200),
        price: round2(item.total != null ? item.total / item.quantity : item.price),
        quantity: item.quantity,
        ...(detail ? { detail: detail.slice(0, 400) } : {}),
      };
    }),
    total: Math.max(0, round2(d.order_subtotal + d.total_charges - Math.max(0, d.discount - d.total_external_discount))),
    note: note.join(" · ").slice(0, MAX_GUEST_NOTE_LENGTH * 2),
    customerName: customer?.name.slice(0, 80) ?? "",
    customerPhone: own ? phone.slice(0, 20) : "",
    info: {
      remoteId: d.id,
      ...(code ? { pickupCode: code } : {}),
      ...(own && address
        ? { address: [address.line_1, address.line_2, address.landmark, address.sub_locality, address.city, address.pin].filter(Boolean).join(", ").slice(0, 400) }
        : {}),
    },
  };
}

/** `X-UPR-Event-Type` of the messages we act on. */
const ORDER_PLACED = "18";
const STATUS_CHANGED = "60008";
const RIDER_CHANGED = "60012";

/** Reads one webhook call. Null: an event we have no use for. Throws on a message we can't read. */
export function readEvent(type: string | null, body: unknown): ChannelEvent | null {
  if (type === ORDER_PLACED) {
    const order = readOrder(body);
    return { kind: "order", restaurantId: order.restaurantId, order };
  }
  if (type === STATUS_CHANGED) {
    const { order_id: remoteId, store_id: restaurantId, new_state, message } = statusSchema.parse(body);
    if (new_state === "customer_cancelled") return { kind: "cancel_asked", restaurantId, remoteId, message };
    const status = stateOf(new_state);
    return status ? { kind: "status", restaurantId, remoteId, status, message } : null;
  }
  if (type === RIDER_CHANGED) {
    const { order_id: remoteId, store, delivery_info: info } = riderSchema.parse(body);
    const person = info.delivery_person_details;
    return {
      kind: "rider",
      restaurantId: store.ref_id,
      remoteId,
      rider: { name: person?.name ?? "", phone: person?.phone ?? "", state: info.current_state },
    };
  }
  return null;
}

/** What UrbanPiper calls each of our steps. */
export function statusBody(status: OrderStatus, order: { orderType: OrderType; cancelAsked: boolean }) {
  switch (status) {
    case "confirmed":
      return { new_status: "Acknowledged" };
    case "ready":
      return { new_status: "Food Ready" };
    case "completed":
      // Only the app itself may complete an order its own rider carries.
      return { new_status: order.orderType === "takeaway" ? "Completed" : "Dispatched" };
    case "cancelled":
      return order.cancelAsked
        ? { new_status: "Cancelled", message: "Accepted the customer's request", extra: { accept_customer_cancellation: true } }
        : null;
    default:
      return null;
  }
}

/** A "no" that means it is already so: nothing went wrong. */
export function alreadyDone(answer: { err_code?: string; message?: string } | null): boolean {
  return answer?.err_code === "err_order_already_in_status" || /state updated? ignored/i.test(answer?.message ?? "");
}
