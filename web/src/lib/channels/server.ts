import { canStep } from "@/features/pos/lib/outbox";
import { channelLabel, channelName } from "@/lib/channels/names";
import { alreadyDone, readEvent, statusBody, type AppOrder } from "@/lib/channels/urbanpiper";
import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { createAccessToken, createShortCode, hashAccessToken, tokensMatch } from "@/lib/orders/tokens";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";
import type { ChannelInfo, OrderStatus, OwnerOrderView } from "@/types";

export type Answer = { status: number; body: Record<string, unknown> };

/** Our id for a partner's order: the same order sent twice is one row. */
const orderId = (restaurantId: string, remoteId: string) => `up-${restaurantId}-${remoteId}`.slice(0, 128);

async function loadOrder(restaurantId: string, id: string): Promise<OwnerOrderView | null> {
  const { data, error } = await getServiceClient()
    .from("orders").select("*").eq("id", id).eq("restaurant_id", restaurantId).eq("source", "app").maybeSingle();
  throwIfError(error);
  return data ? mapOwnerOrderRow(data) : null;
}

/** Moves an order on, unless someone else just did: then the answer is false. */
async function moveOrder(order: OwnerOrderView, status: OrderStatus, note?: string): Promise<boolean> {
  const at = nowIso();
  const { data, error } = await getServiceClient()
    .from("orders")
    .update({
      status,
      updated_at: at,
      status_history: [...order.statusHistory, { status, at, ...(note ? { note } : {}) }],
      ...(note ? { owner_note: note.slice(0, 500) } : {}),
      ...(status === "completed" || status === "cancelled" ? { closed_at: at } : {}),
    })
    .eq("id", order.id)
    .eq("status", order.status)
    .select("id");
  throwIfError(error);
  return Boolean(data?.length);
}

async function saveOrder(order: AppOrder): Promise<string> {
  const db = getServiceClient();
  const id = orderId(order.restaurantId, order.remoteId);
  if (await loadOrder(order.restaurantId, id)) return id;
  const restaurant = await db.from("restaurants").select("currency").eq("id", order.restaurantId).single();
  throwIfError(restaurant.error);
  const at = nowIso();
  const { error } = await db.from("orders").insert({
    id,
    restaurant_id: order.restaurantId,
    short_code: createShortCode(),
    table_id: order.orderType,
    table_label: channelLabel(order.channel, order.channelRef),
    items: order.items,
    currency: restaurant.data?.currency ?? "₹",
    total: order.total,
    status: order.status,
    source: "app",
    order_type: order.orderType,
    channel: order.channel,
    channel_ref: order.channelRef,
    channel_info: order.info,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    guest_note: order.note || null,
    access_token_hash: hashAccessToken(createAccessToken()),
    client_idempotency_key: id,
    status_history: [{ status: order.status, at }],
    created_at: at,
    updated_at: at,
  });
  // Sent twice at the same moment: the other one saved it.
  if (error?.code !== "23505") throwIfError(error);
  return id;
}

const patchInfo = async (order: OwnerOrderView, change: Partial<ChannelInfo>) => {
  const { error } = await getServiceClient()
    .from("orders").update({ channel_info: { ...order.channelInfo, ...change }, updated_at: nowIso() }).eq("id", order.id);
  throwIfError(error);
};

/**
 * One call from UrbanPiper. Anything but a 2xx makes them send it again, so an
 * answer is only "fine" once the order is safely stored.
 */
export async function receiveUrbanPiper(type: string | null, secret: string | null, body: unknown): Promise<Answer> {
  let event;
  try {
    event = readEvent(type, body);
  } catch (err) {
    console.error("[urbanpiper] unreadable message", type, err);
    return { status: 400, body: { message: "Unreadable message." } };
  }
  if (!event) return { status: 200, body: { ignored: true } };

  const account = await getServiceClient()
    .from("channel_accounts").select("webhook_hash, active").eq("restaurant_id", event.restaurantId).maybeSingle();
  throwIfError(account.error);
  if (!account.data?.active || !secret || !tokensMatch(secret, String(account.data.webhook_hash))) {
    return { status: 401, body: { message: "Unknown store or key." } };
  }

  if (event.kind === "order") return { status: 200, body: { order_ref_id: await saveOrder(event.order) } };

  const order = await loadOrder(event.restaurantId, orderId(event.restaurantId, event.remoteId));
  // The order itself may still be on its way: ask for this one again.
  if (!order) return { status: 404, body: { message: "Order not here yet." } };
  if (event.kind === "rider") await patchInfo(order, { rider: event.rider });
  else if (event.kind === "cancel_asked") await patchInfo(order, { cancelAsked: event.message || "-" });
  else {
    // The app may cancel even after the food has left.
    const moves = event.status === "cancelled" ? order.status !== "cancelled" : canStep(order.status, event.status);
    if (moves && !(await moveOrder(order, event.status, event.status === "cancelled" ? event.message : undefined))) {
      return { status: 409, body: { message: "Busy, send again." } };
    }
  }
  return { status: 200, body: { ok: true } };
}

/** Longer than this and staff are better off tapping it in the app itself. */
const PATIENCE_MS = 6_000;

/** Staff moved an order a partner sent: the app hears it first, then we save it. */
export async function moveAppOrder(actor: OwnerActor, input: { orderId: string; status: OrderStatus }): Promise<void> {
  const db = getServiceClient();
  const found = await db.from("orders").select("restaurant_id").eq("id", input.orderId).maybeSingle();
  throwIfError(found.error);
  const restaurantId = String(found.data?.restaurant_id ?? "");
  const owner = await db.from("restaurants").select("owner_id").eq("id", restaurantId).maybeSingle();
  throwIfError(owner.error);
  const mine = owner.data?.owner_id === actor.accountUid && (!actor.staff || actor.staff.restaurantId === restaurantId);
  const order = mine ? await loadOrder(restaurantId, input.orderId) : null;
  if (!order) throw new OwnerAuthError("Order not found.", 404);
  if (!canStep(order.status, input.status)) throw new OwnerAuthError("This order was already updated on another device. The board will refresh.", 409);

  const app = channelName(order.channel ?? "");
  const body = statusBody(input.status, { orderType: order.orderType, cancelAsked: Boolean(order.channelInfo?.cancelAsked) });
  if (!body) throw new OwnerAuthError(`Reject or cancel this order in the ${app} app. It updates here by itself.`, 409);
  const account = await db.from("channel_accounts").select("biz_id, api_user, api_key").eq("restaurant_id", restaurantId).eq("active", true).maybeSingle();
  throwIfError(account.error);
  const base = process.env.URBANPIPER_BASE_URL;
  if (!account.data || !base) throw new OwnerAuthError(`${app} isn’t connected any more. Update this order in the ${app} app.`, 503);

  let answer: { err_code?: string; message?: string } | null = null;
  let ok = false;
  try {
    const res = await fetch(new URL(`/external/api/v1/orders/${encodeURIComponent(order.channelInfo!.remoteId!)}/status/`, base), {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        authorization: `apikey ${account.data.api_user}:${account.data.api_key}`,
        "X-UPR-Biz-Id": String(account.data.biz_id),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    ok = res.ok;
    answer = await res.json().catch(() => null);
  } catch (err) {
    console.error("[urbanpiper] no answer", err);
  }
  if (!ok && !alreadyDone(answer)) {
    console.error("[urbanpiper] refused", order.id, body.new_status, answer);
    throw new OwnerAuthError(`${app} didn’t take this update. Try again, or do it in the ${app} app.`, 409);
  }
  if (!(await moveOrder(order, input.status))) {
    // Their own news about this step can arrive before their answer does.
    const now = await loadOrder(restaurantId, order.id);
    if (now && canStep(now.status, input.status)) await moveOrder(now, input.status);
  }
}
