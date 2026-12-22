import { ownerFetch } from "@/lib/owner/api-client";
import { requireSupabase } from "@/lib/supabase/require";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import {
  subscribeRestaurantTable,
  type Unsubscribe,
} from "@/lib/supabase/realtime";
import { nowIso } from "@/lib/utils/string";
import type { OrderStatus, OrderStatusEvent, OwnerOrderView } from "@/types";

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "declined", "cancelled"],
  confirmed: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  declined: [],
  completed: [],
  cancelled: [],
};

/** Columns owners see — never the guest's access-token hash. */
const BASE_ORDER_COLUMNS =
  "id, restaurant_id, short_code, table_id, table_label, items, currency, total, status, guest_note, owner_note, guest_location, status_history, created_at, updated_at";
const TAB_COLUMNS =
  `${BASE_ORDER_COLUMNS}, source, order_type, customer_name, customer_phone, taken_by, bill_id, closed_at, closed_by`;

/** Newest first: until a SQL file has been run, everything it isn't about still works. */
const COLUMN_SETS = [`${TAB_COLUMNS}, channel, channel_ref, channel_info`, TAB_COLUMNS, BASE_ORDER_COLUMNS];
export const COLUMN_MISSING = "42703";

async function withKnownColumns<R extends { error: { code?: string } | null }>(load: (columns: string) => PromiseLike<R>): Promise<R> {
  let result = await load(COLUMN_SETS[0]);
  for (const columns of COLUMN_SETS.slice(1)) {
    if (result.error?.code !== COLUMN_MISSING) break;
    result = await load(columns);
  }
  return result;
}

export async function listOwnerOrders(
  restaurantId: string,
): Promise<OwnerOrderView[]> {
  const load = (columns: string) =>
    requireSupabase()
      .from("orders")
      .select(columns)
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(500);
  const result = await withKnownColumns(load);
  throwIfError(result.error);
  return (result.data ?? []).map(mapOwnerOrderRow);
}

export function subscribeOwnerOrders(
  restaurantId: string,
  onOrders: (orders: OwnerOrderView[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  return subscribeRestaurantTable({
    table: "orders",
    restaurantId,
    load: () => listOwnerOrders(restaurantId),
    onRows: onOrders,
    onError,
    errorText: "Failed to load orders",
  });
}

export async function updateOrderStatus(
  order: OwnerOrderView,
  nextStatus: OrderStatus,
  ownerNote?: string,
): Promise<void> {
  const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Cannot move order from ${order.status} to ${nextStatus}`);
  }

  // The app has to hear about it, which only the server can do.
  if (order.source === "app") {
    await ownerFetch("/api/pos/app-order", { method: "POST", body: JSON.stringify({ orderId: order.id, status: nextStatus }) });
    return;
  }

  const timestamp = nowIso();
  const note = ownerNote?.trim();
  const statusHistory: OrderStatusEvent[] = [
    ...(order.statusHistory ?? []),
    {
      status: nextStatus,
      at: timestamp,
      ...(note ? { note } : {}),
    },
  ];

  const result = await requireSupabase()
    .from("orders")
    .update({
      status: nextStatus,
      updated_at: timestamp,
      status_history: statusHistory,
      ...(note !== undefined ? { owner_note: note } : {}),
    })
    .eq("id", order.id)
    // Only move it if nobody else already did (two devices on one board).
    .eq("status", order.status)
    .select("id");
  expectAffected(
    result,
    "This order was already updated on another device. The board will refresh.",
  );
}

export function countPendingOrders(orders: OwnerOrderView[]): number {
  return orders.filter((o) => o.status === "pending").length;
}

export async function getOwnerOrder(orderId: string): Promise<OwnerOrderView | null> {
  const load = (columns: string) =>
    requireSupabase().from("orders").select(columns).eq("id", orderId).maybeSingle();
  const result = await withKnownColumns(load);
  throwIfError(result.error);
  return result.data ? mapOwnerOrderRow(result.data) : null;
}
