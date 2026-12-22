import { financialYearKey, istNow } from "@/constants/billing";
import { loadAccount, OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { priceItems } from "@/lib/orders/price-items";
import { createAccessToken, createShortCode, hashAccessToken } from "@/lib/orders/tokens";
import type { BillOrdersInput, StaffOrderInput, TableActionInput } from "@/lib/pos/schemas";
import { mapBillRow } from "@/lib/supabase/bills";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { DbError, throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";
import type { Bill, OwnerOrderView, RestaurantTable } from "@/types";

const SETUP_NEEDED = "Run 20261224000000_tables_pos.sql in Supabase first, then try again.";
/** Column, table or function not there yet. */
const NOT_RUN = new Set(["42703", "42P01", "42883", "PGRST202", "PGRST204", "PGRST205"]);

const STATUS_FOR: Record<string, number> = { P0002: 404, "42501": 403, P0001: 409, "22023": 422 };

/** Our own database messages reach the person; anything else is a server error. */
function check(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code && NOT_RUN.has(error.code)) throw new OwnerAuthError(SETUP_NEEDED, 503);
  const status = error.code ? STATUS_FOR[error.code] : undefined;
  if (status) throw new OwnerAuthError(error.message, status);
  throw new DbError(error.message, error.code);
}

async function restaurantFor(actor: OwnerActor, restaurantId: string) {
  const { data, error } = await getServiceClient()
    .from("restaurants")
    .select("id, owner_id, tables, currency")
    .eq("id", restaurantId)
    .maybeSingle();
  throwIfError(error);
  const mine =
    data?.owner_id === actor.accountUid && (!actor.staff || actor.staff.restaurantId === restaurantId);
  if (!data || !mine) throw new OwnerAuthError("Restaurant not found.", 404);
  return {
    id: String(data.id),
    currency: String(data.currency ?? "₹"),
    tables: (data.tables as RestaurantTable[] | null) ?? [],
  };
}

function tableOf(tables: RestaurantTable[], id: string | undefined): RestaurantTable {
  const table = tables.find((t) => t.id === id && t.isActive);
  if (!table) throw new OwnerAuthError("Choose a table that is in use.", 400);
  return table;
}

const COUNTER = { takeaway: "Takeaway", delivery: "Delivery" } as const;

/** Staff key in an order. It goes straight to the kitchen: no confirming your own order. */
export async function placeStaffOrder(actor: OwnerActor, input: StaffOrderInput): Promise<OwnerOrderView> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const table =
    input.type === "dine_in" ? tableOf(restaurant.tables, input.tableId) : { id: input.type, label: COUNTER[input.type] };
  const priced = await priceItems(db, restaurant.id, input.items);
  if (!priced.ok) throw new OwnerAuthError(priced.message, 400);

  const timestamp = nowIso();
  const { data, error } = await db
    .from("orders")
    .insert({
      id: input.key,
      restaurant_id: restaurant.id,
      short_code: createShortCode(),
      table_id: table.id,
      table_label: table.label,
      items: priced.items,
      currency: restaurant.currency,
      total: priced.total,
      status: "confirmed",
      source: "staff",
      order_type: input.type,
      customer_name: input.customerName ?? "",
      customer_phone: input.customerPhone ?? "",
      taken_by: actor.staff?.name ?? "",
      guest_note: input.note || null,
      // Nobody holds this token: staff orders have no guest status page.
      access_token_hash: hashAccessToken(createAccessToken()),
      client_idempotency_key: input.key,
      status_history: [{ status: "confirmed", at: timestamp }],
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select("*")
    .single();
  if (error?.code === "23505") {
    const existing = await db.from("orders").select("*").eq("id", input.key).eq("restaurant_id", restaurant.id).maybeSingle();
    throwIfError(existing.error);
    if (existing.data) return mapOwnerOrderRow(existing.data);
  }
  check(error);
  return mapOwnerOrderRow(data);
}

/** One numbered bill for these orders, marked paid when a payment mode is given. */
export async function billOrders(actor: OwnerActor, input: BillOrdersInput): Promise<Bill> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const { data, error } = await db.rpc("bill_orders", {
    p_restaurant_id: restaurant.id,
    p_owner: actor.accountUid,
    p_by: actor.uid,
    p_order_ids: [...new Set(input.orderIds)],
    p_discount: input.discount,
    p_customer: { name: input.customerName ?? "", phone: input.customerPhone ?? "" },
    p_payment_mode: input.paymentMode ?? null,
    p_fy_key: financialYearKey(istNow()),
  });
  check(error);
  const bill = mapBillRow(data);
  const log = await db.from("bill_audit_logs").insert({
    actor_uid: actor.uid,
    actor_email: actor.email,
    action: input.paymentMode ? "bill.settle" : "bill.finalize",
    bill_id: bill.id,
    meta: { billLabel: bill.billLabel, orders: input.orderIds.length, paymentMode: input.paymentMode ?? null },
    created_at: nowIso(),
  });
  if (log.error) console.error("[bill audit] write failed", log.error);
  return bill;
}

/** Seats a tab at another table, or closes it without a bill. */
export async function changeTable(actor: OwnerActor, input: TableActionInput): Promise<void> {
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const timestamp = nowIso();
  let patch: Record<string, unknown>;
  if (input.action === "move") {
    const table = tableOf(restaurant.tables, input.toTableId);
    patch = { table_id: table.id, table_label: table.label };
  } else {
    // Food that leaves no bill is how cash goes missing: where tables are
    // billed, only someone trusted with bills may write one off.
    if (!actor.modules.billing && (await loadAccount(actor.accountUid)).modules.billing) {
      throw new OwnerAuthError("Only a cashier, manager or the owner can close a table without a bill.", 403);
    }
    patch = { closed_at: timestamp, closed_by: actor.staff?.name || "Owner" };
  }
  const { data, error } = await getServiceClient()
    .from("orders")
    .update({ ...patch, updated_at: timestamp })
    .eq("restaurant_id", restaurant.id)
    .eq("order_type", "dine_in")
    .in("id", input.orderIds)
    .is("closed_at", null)
    .is("bill_id", null)
    .select("id, status, status_history");
  check(error);
  if (!data?.length) throw new OwnerAuthError("This table was just changed on another device.", 409);
  if (input.action === "move") return;
  // The guests have left, so nothing is still cooking for them.
  const cooking = data.filter((row) => row.status === "confirmed" || row.status === "ready");
  const results = await Promise.all(
    cooking.map((row) =>
      getServiceClient()
        .from("orders")
        .update({
          status: "completed",
          status_history: [...((row.status_history as unknown[]) ?? []), { status: "completed", at: timestamp }],
        })
        .eq("id", row.id),
    ),
  );
  for (const result of results) check(result.error);
}
