import { financialYearKey, istNow } from "@/constants/billing";
import { isHeld, startHeld } from "@/features/orders/lib/kitchen";
import { loadAccount, OwnerAuthError, placeOpen, type OwnerActor } from "@/lib/owner/auth";
import { channelLabel } from "@/lib/channels/names";
import { extraOf } from "@/lib/menu/areas";
import { priceItems, sameLines } from "@/lib/orders/price-items";
import { createAccessToken, createShortCode, hashAccessToken } from "@/lib/orders/tokens";
import type { BillOrdersInput, OfflineBillInput, SplitOrdersInput, StaffOrderInput, TableActionInput } from "@/lib/pos/schemas";
import { assertDiscount, discountLimit, logMoney } from "@/lib/pos/money-log-server";
import { discountPercent, overLimit } from "@/lib/pos/reasons";
import { mapBillRow } from "@/lib/supabase/bills";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { DbError, throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";
import type { Bill, OrderLineItem, OwnerOrderView, RestaurantTable } from "@/types";

const SETUP_NEEDED = "Run 20261224000000_tables_pos.sql, 20261225000000_offline_billing.sql, 20261226000000_split_bills.sql and 20261227000000_app_orders.sql in Supabase first, then try again.";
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
    .select("id, owner_id, tables, currency, branch_number")
    .eq("id", restaurantId)
    .maybeSingle();
  throwIfError(error);
  const mine =
    data?.owner_id === actor.accountUid && (!actor.staff || actor.staff.restaurantId === restaurantId);
  if (!data || !mine) throw new OwnerAuthError("Restaurant not found.", 404);
  return {
    id: String(data.id),
    branch_number: data.branch_number,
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

/** A device's clock may run ahead; nothing was sold in the future. */
const notAfterNow = (iso: string) => new Date(Math.min(Date.parse(iso), Date.now())).toISOString();

/**
 * Staff key in an order. It goes straight to the kitchen: no confirming your
 * own order. One taken without internet was cooked and maybe paid already, so
 * it is kept exactly as it was; a price the menu doesn't have is flagged.
 */
/** An order taken without internet may arrive through someone else's device. */
async function takenBy(db: ReturnType<typeof getServiceClient>, actor: OwnerActor, restaurantId: string, name: string | undefined): Promise<string> {
  const own = actor.staff?.name ?? "";
  if (name === undefined || name === own || name === "") return name ?? own;
  const { data, error } = await db.from("staff").select("name").eq("restaurant_id", restaurantId).eq("name", name).limit(1);
  throwIfError(error);
  return data?.length ? name : own;
}

export async function placeStaffOrder(actor: OwnerActor, input: StaffOrderInput): Promise<OwnerOrderView> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const saved = await db.from("orders").select("*").eq("id", input.key).eq("restaurant_id", restaurant.id).maybeSingle();
  throwIfError(saved.error);
  if (saved.data) return mapOwnerOrderRow(saved.data);

  const { offline, app } = input;
  // What was already cooked without internet is always kept.
  if (!offline && !(await placeOpen(restaurant))) throw new OwnerAuthError("Your plan doesn’t cover this restaurant. Add it on the Plan page to take orders here.", 403);
  const table =
    app
      ? { id: input.type, label: channelLabel(app.channel, app.ref) }
      : input.type !== "dine_in"
      ? { id: input.type, label: COUNTER[input.type] }
      : offline
        ? { id: input.tableId!, label: offline.tableLabel }
        : tableOf(restaurant.tables, input.tableId);
  const menu = await priceItems(db, restaurant.id, input.items, input.type === "dine_in" ? extraOf(restaurant.tables.find((x) => x.id === input.tableId)) : 0);
  let priced: { items: OrderLineItem[]; total: number };
  if (offline) {
    priced = { items: offline.lines, total: offline.lines.reduce((sum, l) => sum + l.price * l.quantity, 0) };
  } else {
    if (!menu.ok) throw new OwnerAuthError(menu.message, 400);
    priced = menu;
  }
  const items = input.later ? priced.items.map((line) => ({ ...line, later: true })) : priced.items;
  const flagged = offline && !(menu.ok && sameLines(menu.items, offline.lines));

  const timestamp = offline ? notAfterNow(offline.at) : nowIso();
  const { data, error } = await db
    .from("orders")
    .insert({
      id: input.key,
      restaurant_id: restaurant.id,
      short_code: offline?.shortCode ?? createShortCode(),
      table_id: table.id,
      table_label: table.label,
      items,
      currency: restaurant.currency,
      total: app?.total ?? priced.total,
      status: "confirmed",
      source: "staff",
      order_type: input.type,
      customer_name: input.customerName ?? "",
      customer_phone: input.customerPhone ?? "",
      taken_by: await takenBy(db, actor, restaurant.id, offline?.takenBy),
      guest_note: input.note || null,
      // Nobody holds this token: staff orders have no guest status page.
      access_token_hash: hashAccessToken(createAccessToken()),
      client_idempotency_key: input.key,
      status_history: [{ status: "confirmed", at: timestamp }],
      created_at: timestamp,
      updated_at: nowIso(),
      ...(flagged ? { checks: ["price_differs"] } : {}),
      // Named only when used, so other orders don't need the newest SQL file.
      ...(app ? { channel: app.channel, channel_ref: app.ref } : {}),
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

/** Discounts, for the owner's list of money that didn't come in. A reward isn't one: the guest earned it. */
const discountEntries = (bills: Bill[], reason: string | undefined, at?: string) =>
  bills
    .filter((bill) => bill.discount.amount > 0 && !bill.reward)
    .map((bill) => ({ kind: "discount" as const, refId: bill.id, label: bill.billLabel, amount: bill.discount.amount, reason, at }));

/** One numbered bill for these orders, marked paid when a payment mode is given. */
export async function billOrders(actor: OwnerActor, input: BillOrdersInput): Promise<Bill> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const { reason, ...discount } = input.discount;
  if (discount.value > 0 && !discount.reward && actor.staff?.role === "cashier") {
    const { data, error } = await db.from("orders").select("total").eq("restaurant_id", restaurant.id).in("id", input.orderIds);
    throwIfError(error);
    await assertDiscount(actor, restaurant.id, [{ discount, subtotal: (data ?? []).reduce((sum, row) => sum + Number(row.total), 0) }]);
  }
  const params = {
    p_restaurant_id: restaurant.id,
    p_owner: actor.accountUid,
    p_by: actor.uid,
    p_order_ids: [...new Set(input.orderIds)],
    p_discount: discount,
    p_customer: { name: input.customerName ?? "", phone: input.customerPhone ?? "" },
    p_payment_mode: input.paymentMode ?? null,
    p_fy_key: financialYearKey(istNow()),
  };
  let result = await db.rpc(input.key ? "bill_orders_once" : "bill_orders", input.key ? { ...params, p_key: input.key } : params);
  // Billing keeps working until the newest SQL file has been run.
  if (input.key && result.error?.code === "PGRST202") result = await db.rpc("bill_orders", params);
  check(result.error);
  const bill = mapBillRow(result.data);
  await logMoney(actor, restaurant.id, discountEntries([bill], reason));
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

/** Puts a finished bill on a regular's account. The database checks the limit; the owner and managers may pass it. */
export async function chargeToAccount(actor: OwnerActor, input: { restaurantId: string; accountId: string; billId: string }): Promise<Bill> {
  const restaurant = await restaurantFor(actor, input.restaurantId);
  const { data, error } = await getServiceClient().rpc("credit_charge", {
    p_restaurant: restaurant.id,
    p_account: input.accountId,
    p_bill: input.billId,
    p_by: actor.staff?.name ?? "",
    p_boss: !actor.staff || actor.modules.menu,
  });
  if (error?.code && NOT_RUN.has(error.code)) throw new OwnerAuthError("Khata isn’t switched on yet. Run 20270105000000_khata.sql in Supabase first.", 503);
  check(error);
  return mapBillRow(data);
}

/** Takes a guest's name and number off the list, bills and orders. The bills stay. */
export async function forgetCustomer(actor: OwnerActor, restaurantId: string, phone: string): Promise<void> {
  const restaurant = await restaurantFor(actor, restaurantId);
  const { error } = await getServiceClient().rpc("customer_forget", { p_restaurant: restaurant.id, p_phone: phone });
  check(error);
}

/** Separate numbered bills for the same orders: all of them or none. */
export async function splitOrders(actor: OwnerActor, input: SplitOrdersInput): Promise<Bill[]> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, input.restaurantId);
  await assertDiscount(
    actor,
    restaurant.id,
    input.parts.map(({ discount, lines }) => ({ discount, subtotal: lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) })),
  );
  const { data, error } = await db.rpc("split_bill_orders", {
    p_key: input.key,
    p_restaurant_id: restaurant.id,
    p_owner: actor.accountUid,
    p_by: actor.uid,
    p_order_ids: [...new Set(input.orderIds)],
    p_parts: input.parts,
    p_customer: { name: input.customerName ?? "", phone: input.customerPhone ?? "" },
    p_fy_key: financialYearKey(istNow()),
  });
  check(error);
  const bills = (data as unknown[]).map(mapBillRow);
  await logMoney(actor, restaurant.id, discountEntries(bills, input.parts.find((part) => part.discount.reason)?.discount.reason));
  const log = await db.from("bill_audit_logs").insert(
    bills.map((bill) => ({
      actor_uid: actor.uid,
      actor_email: actor.email,
      action: "bill.finalize",
      bill_id: bill.id,
      meta: { billLabel: bill.billLabel, orders: input.orderIds.length, part: bill.splitIndex, of: bill.splitCount },
      created_at: nowIso(),
    })),
  );
  if (log.error) console.error("[bill audit] write failed", log.error);
  return bills;
}

/** Gives this browser its own series of bill numbers for when the internet is down. */
export async function registerDevice(actor: OwnerActor, restaurantId: string): Promise<number> {
  const restaurant = await restaurantFor(actor, restaurantId);
  const { data, error } = await getServiceClient().rpc("register_billing_device", {
    p_restaurant_id: restaurant.id,
    p_by: actor.uid,
  });
  check(error);
  return Number(data);
}

/** Stores a bill the device already numbered and handed over. */
export async function saveOfflineBill(actor: OwnerActor, { restaurantId, ...input }: OfflineBillInput): Promise<Bill> {
  const db = getServiceClient();
  const restaurant = await restaurantFor(actor, restaurantId);
  const { data, error } = await db.rpc("save_offline_bill", {
    p_restaurant_id: restaurant.id,
    p_owner: actor.accountUid,
    p_by: actor.uid,
    p_bill: { ...input, orderIds: [...new Set(input.orderIds)] },
  });
  check(error);
  let bill = mapBillRow(data);
  await logMoney(actor, restaurant.id, discountEntries([bill], input.discount.reason, notAfterNow(input.madeAt)));
  if (input.discount.value > 0) {
    // Printed and handed over already, so it is kept, and the owner is told.
    const limit = await discountLimit(actor, restaurant.id);
    if (limit !== null && overLimit(discountPercent(input.discount, bill.subtotal), limit) && !bill.checks?.includes("discount_high")) {
      const flagged = await db.from("bills").update({ checks: [...(bill.checks ?? []), "discount_high"] }).eq("id", bill.id).select("*").single();
      check(flagged.error);
      bill = mapBillRow(flagged.data);
    }
  }
  const log = await db.from("bill_audit_logs").insert({
    actor_uid: actor.uid,
    actor_email: actor.email,
    action: "bill.offline",
    bill_id: bill.id,
    meta: { billLabel: bill.billLabel, madeAt: input.madeAt, paymentMode: input.paymentMode ?? null, checks: bill.checks ?? [] },
    created_at: nowIso(),
  });
  if (log.error) console.error("[bill audit] write failed", log.error);
  return bill;
}

/** The kitchen had it already, so it is written down with the reason. */
async function cancelOrder(actor: OwnerActor, restaurantId: string, orderId: string, reason: string | undefined): Promise<void> {
  const db = getServiceClient();
  const found = await db.from("orders").select("status, source, bill_id, status_history").eq("id", orderId).eq("restaurant_id", restaurantId).maybeSingle();
  throwIfError(found.error);
  if (!found.data) throw new OwnerAuthError("Order not found.", 404);
  const { status, source, bill_id: billId, status_history: history } = found.data;
  if (source === "app") throw new OwnerAuthError("Refresh this page first, then update the order again.", 409);
  // Sent again because its answer got lost.
  if (status === "cancelled") return;
  if (billId) throw new OwnerAuthError("This order is already on a bill. Void the bill first.", 409);
  const at = nowIso();
  const { data, error } = await db
    .from("orders")
    .update({ status: "cancelled", updated_at: at, status_history: [...((history as unknown[]) ?? []), { status: "cancelled", at }] })
    .eq("id", orderId)
    .in("status", ["confirmed", "ready"])
    .is("bill_id", null)
    .select("table_label, short_code, total");
  check(error);
  const row = data?.[0];
  if (!row) throw new OwnerAuthError("This order was already updated on another device. The board will refresh.", 409);
  await logMoney(actor, restaurantId, [{ kind: "cancel", refId: orderId, label: `${row.table_label} · ${row.short_code}`, amount: Number(row.total), reason }]);
}

/** Starts an order that was told to wait, or ticks off the dishes one station has cooked. */
async function cookOrder(restaurantId: string, orderId: string, itemIds?: string[]): Promise<void> {
  const db = getServiceClient();
  // Two stations may tick at the same moment: the second reads again.
  for (let attempt = 0; attempt < 4; attempt++) {
    const found = await db.from("orders").select("*").eq("id", orderId).eq("restaurant_id", restaurantId).maybeSingle();
    throwIfError(found.error);
    if (!found.data) throw new OwnerAuthError("Order not found.", 404);
    const order = mapOwnerOrderRow(found.data);
    if (order.status !== "confirmed" || (!itemIds && !isHeld(order))) return;
    const at = nowIso();
    let next = order;
    if (itemIds) {
      const items = order.items.map((line) => (itemIds.includes(line.id) ? { ...line, done: true as const } : line));
      // A partner's app has to hear "ready", so for its orders that stays a step of its own.
      const ready = order.source !== "app" && items.every((line) => line.done);
      next = { ...order, items, ...(ready ? { status: "ready", statusHistory: [...order.statusHistory, { status: "ready", at }] } : {}) };
    } else next = startHeld(order, at);
    const { data, error } = await db
      .from("orders")
      .update({ items: next.items, status: next.status, status_history: next.statusHistory, updated_at: at })
      .eq("id", orderId)
      .eq("status", "confirmed")
      .eq("updated_at", found.data.updated_at)
      .select("id");
    check(error);
    if (data?.length) return;
  }
  throw new OwnerAuthError("This order was already updated on another device. The board will refresh.", 409);
}

/** Seats a tab at another table, closes it without a bill, or cancels one of its orders. */
export async function changeTable(actor: OwnerActor, input: TableActionInput): Promise<void> {
  const restaurant = await restaurantFor(actor, input.restaurantId);
  if (input.action === "cancel") return cancelOrder(actor, restaurant.id, input.orderIds[0], input.reason);
  if (input.action === "start") return cookOrder(restaurant.id, input.orderIds[0]);
  if (input.action === "cooked") return cookOrder(restaurant.id, input.orderIds[0], input.itemIds);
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
    .select("id, status, status_history, table_label, short_code, total");
  check(error);
  if (!data?.length) throw new OwnerAuthError("This table was just changed on another device.", 409);
  if (input.action === "move") return;
  await logMoney(
    actor,
    restaurant.id,
    data
      .filter((row) => row.status !== "cancelled" && row.status !== "declined")
      .map((row) => ({ kind: "close" as const, refId: String(row.id), label: `${row.table_label} · ${row.short_code}`, amount: Number(row.total), reason: input.reason })),
  );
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
