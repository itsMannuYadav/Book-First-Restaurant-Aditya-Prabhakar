import { z } from "zod";
import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isServerConfigured } from "@/lib/supabase/env";
import { mapGuestOrderRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import {
  DEFAULT_ORDER_GEO_RADIUS_METERS,
  MAX_GPS_ACCURACY_METERS,
  MAX_GUEST_NOTE_LENGTH,
  ORDER_IDEMPOTENCY_TTL_MS,
  ORDER_LIMITS,
} from "@/constants/orders";
import {
  haversineDistanceMeters,
  isValidLatLng,
} from "@/lib/geo/distance";
import { limitKey, takeLimits, type LimitResult } from "@/lib/security/limits";
import { loadAccount, placeOpen } from "@/lib/owner/auth";
import {
  createAccessToken,
  createShortCode,
  hashAccessToken,
  tokensMatch,
} from "@/lib/orders/tokens";
import { tidyPhone } from "@/lib/orders/bill-phone";
import { nowIso } from "@/lib/utils/string";
import { extraOf } from "@/lib/menu/areas";
import { orderItemsSchema, priceItems } from "@/lib/orders/price-items";
import type {
  GuestOrderView,
  Order,
  RestaurantTable,
} from "@/types";

export const placeOrderBodySchema = z.object({
  restaurantId: z.string().min(1).max(128),
  tableId: z.string().min(1).max(64),
  items: orderItemsSchema,
  guestNote: z.string().max(MAX_GUEST_NOTE_LENGTH).optional(),
  /** Given for the bill on WhatsApp. */
  billPhone: z.string().trim().max(20).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  accuracyMeters: z.number().positive().optional(),
  idempotencyKey: z.string().min(8).max(128),
  /** Honeypot — bots fill this; humans leave it empty. */
  website: z.string().max(200).optional(),
});

export type PlaceOrderBody = z.infer<typeof placeOrderBodySchema>;

export type PlaceOrderErrorCode =
  | "ADMIN_NOT_CONFIGURED"
  | "HONEYPOT"
  | "RATE_LIMITED"
  | "INVALID_LOCATION"
  | "GPS_INACCURATE"
  | "RESTAURANT_NOT_FOUND"
  | "ORDERING_DISABLED"
  | "NOT_PUBLISHED"
  | "NO_LOCATION"
  | "TOO_FAR"
  | "INVALID_TABLE"
  | "INVALID_ITEMS"
  | "NOT_ENOUGH_LEFT"
  | "IDEMPOTENCY_REPLAY";

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      accessToken: string;
      shortCode: string;
      total: number;
      currency: string;
    }
  | {
      ok: false;
      status: number;
      code: PlaceOrderErrorCode;
      message: string;
      meta?: Record<string, number | string>;
    };

export async function placeOrder(
  body: PlaceOrderBody,
  clientIp: string,
): Promise<PlaceOrderResult> {
  if (!isServerConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "ADMIN_NOT_CONFIGURED",
      message:
        "Ordering is temporarily unavailable. The restaurant can still take your request at the counter.",
    };
  }

  // Bots that autofill hidden fields.
  if (body.website !== undefined && body.website.length > 0) {
    return {
      ok: false,
      status: 400,
      code: "HONEYPOT",
      message: "Unable to place order.",
    };
  }

  const { windowSeconds, perAddress, perTable, perRestaurant } = ORDER_LIMITS;
  const byAddress = await takeLimits([
    [limitKey("order-ip", clientIp), perAddress, windowSeconds],
  ]);
  if (!byAddress.ok) return tooManyOrders(byAddress);

  const { getServiceClient } = await import("@/lib/supabase/server");
  const db = getServiceClient();
  const restaurantResult = await db
    .from("restaurants")
    .select(
      "id, owner_id, status, ordering_enabled, require_guest_gps, location, order_geo_radius_meters, tables, currency, branch_number",
    )
    .eq("id", body.restaurantId)
    .maybeSingle();
  throwIfError(restaurantResult.error);
  const restaurantRow = restaurantResult.data;

  if (!restaurantRow) {
    return {
      ok: false,
      status: 404,
      code: "RESTAURANT_NOT_FOUND",
      message: "Restaurant not found.",
    };
  }

  const status = String(restaurantRow.status ?? "draft");
  const orderingEnabled = Boolean(restaurantRow.ordering_enabled);
  const requireGuestGps = restaurantRow.require_guest_gps !== false;
  const location = (restaurantRow.location ?? undefined) as
    | { lat?: number; lng?: number }
    | undefined;
  const radius =
    typeof restaurantRow.order_geo_radius_meters === "number"
      ? restaurantRow.order_geo_radius_meters
      : DEFAULT_ORDER_GEO_RADIUS_METERS;
  const tables = (restaurantRow.tables as RestaurantTable[] | null) ?? [];
  const currency = String(restaurantRow.currency ?? "₹");

  if (status !== "published") {
    return {
      ok: false,
      status: 403,
      code: "NOT_PUBLISHED",
      message: "This restaurant isn’t accepting online orders right now.",
    };
  }

  // The switch can outlive the plan: check the add-on is still running too.
  const account = orderingEnabled ? await loadAccount(String(restaurantRow.owner_id)) : null;
  if (!account || account.suspended || !account.modules.orders || !(await placeOpen(restaurantRow))) {
    return {
      ok: false,
      status: 403,
      code: "ORDERING_DISABLED",
      message: "Dine-in ordering isn’t enabled for this restaurant yet.",
    };
  }

  let guestLocation: Order["guestLocation"];

  if (requireGuestGps) {
    if (
      typeof body.lat !== "number" ||
      typeof body.lng !== "number" ||
      typeof body.accuracyMeters !== "number"
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_LOCATION",
        message: "Location is required to place a dine-in order here.",
      };
    }

    if (!isValidLatLng(body.lat, body.lng)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_LOCATION",
        message: "Your location looks invalid. Please try again.",
      };
    }

    if (body.accuracyMeters > MAX_GPS_ACCURACY_METERS) {
      return {
        ok: false,
        status: 400,
        code: "GPS_INACCURATE",
        message:
          "Your GPS signal isn’t clear enough. Step closer to a window or outdoors and try again.",
        meta: {
          accuracyMeters: body.accuracyMeters,
          max: MAX_GPS_ACCURACY_METERS,
        },
      };
    }

    if (
      !location ||
      typeof location.lat !== "number" ||
      typeof location.lng !== "number" ||
      !isValidLatLng(location.lat, location.lng)
    ) {
      return {
        ok: false,
        status: 403,
        code: "NO_LOCATION",
        message: "Ordering isn’t set up yet. Please ask staff for help.",
      };
    }

    const distanceMeters = haversineDistanceMeters(
      { lat: body.lat, lng: body.lng },
      { lat: location.lat, lng: location.lng },
    );

    if (distanceMeters > radius) {
      return {
        ok: false,
        status: 403,
        code: "TOO_FAR",
        message: "You need to be at the restaurant to place a dine-in order.",
        meta: {
          distanceMeters: Math.round(distanceMeters),
          radiusMeters: radius,
        },
      };
    }

    guestLocation = {
      lat: body.lat,
      lng: body.lng,
      accuracyMeters: body.accuracyMeters,
      distanceMeters: Math.round(distanceMeters),
    };
  } else if (
    typeof body.lat === "number" &&
    typeof body.lng === "number" &&
    typeof body.accuracyMeters === "number" &&
    isValidLatLng(body.lat, body.lng)
  ) {
    // Optional soft capture when GPS is not required.
    const distanceMeters =
      location &&
      typeof location.lat === "number" &&
      typeof location.lng === "number" &&
      isValidLatLng(location.lat, location.lng)
        ? Math.round(
            haversineDistanceMeters(
              { lat: body.lat, lng: body.lng },
              { lat: location.lat, lng: location.lng },
            ),
          )
        : -1;
    guestLocation = {
      lat: body.lat,
      lng: body.lng,
      accuracyMeters: body.accuracyMeters,
      distanceMeters,
    };
  }

  const table = tables.find((t) => t.id === body.tableId && t.isActive);
  if (!table) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_TABLE",
      message: "Please choose a valid table or seat.",
    };
  }

  // Idempotency key per restaurant. The primary key makes the claim atomic:
  // two taps on "Place order" can't both get through.
  const idempotencyId = createHash("sha256")
    .update(`${body.restaurantId}:${body.idempotencyKey}`)
    .digest("hex");

  const existingKey = await db
    .from("order_idempotency")
    .select("order_id, created_at")
    .eq("id", idempotencyId)
    .maybeSingle();
  throwIfError(existingKey.error);

  if (existingKey.data) {
    const createdAt = Date.parse(String(existingKey.data.created_at ?? ""));
    if (
      Number.isFinite(createdAt) &&
      Date.now() - createdAt < ORDER_IDEMPOTENCY_TTL_MS
    ) {
      return replay(db, String(existingKey.data.order_id ?? ""), body.idempotencyKey);
    }
    // Expired key: free it for reuse.
    await db.from("order_idempotency").delete().eq("id", idempotencyId);
  }

  const priced = await priceItems(db, body.restaurantId, body.items, extraOf(table));
  if (!priced.ok) {
    return { ok: false, status: 400, code: "INVALID_ITEMS", message: priced.message };
  }
  const { items: orderItems, total } = priced;

  // A counted dish with 2 plates left can't take an order for 5. If the check
  // itself fails, the order goes through and the kitchen decides.
  const short = await db.rpc("stock_short", { p_restaurant: body.restaurantId, p_items: orderItems });
  const few = (short.data as Array<{ name: string; quantity: number; unit: string }> | null)?.[0];
  if (few) {
    const countable = few.unit !== "kg" && few.unit !== "litre";
    return {
      ok: false,
      status: 400,
      code: "NOT_ENOUGH_LEFT",
      ...(countable ? { meta: { name: few.name, left: Math.floor(few.quantity) } } : {}),
      message: countable
        ? `Only ${Math.floor(few.quantity)} left of ${few.name}. Choose fewer and try again.`
        : "The kitchen doesn't have enough left for this order. Choose fewer and try again.",
    };
  }

  // Counted only once the order is known to be good, so junk requests can't
  // use up the restaurant's allowance.
  const byPlace = await takeLimits([
    [limitKey("order-table", body.restaurantId, table.id), perTable, windowSeconds],
    [limitKey("order-restaurant", body.restaurantId), perRestaurant, windowSeconds],
  ]);
  if (!byPlace.ok) return tooManyOrders(byPlace);

  const accessToken = createAccessToken();
  const accessTokenHash = hashAccessToken(accessToken);
  const shortCode = createShortCode();
  const timestamp = nowIso();
  const guestNote = body.guestNote?.trim() || undefined;

  // Optional, so a number we can't use never stops the food.
  const billPhone = account.modules.billing && body.billPhone ? tidyPhone(body.billPhone) : null;

  const orderId = crypto.randomUUID();

  // Claim the idempotency key first; a conflict means a parallel request won.
  const claim = await db.from("order_idempotency").insert({
    id: idempotencyId,
    order_id: orderId,
    restaurant_id: body.restaurantId,
    created_at: timestamp,
  });
  if (claim.error?.code === "23505") {
    const winner = await db
      .from("order_idempotency")
      .select("order_id")
      .eq("id", idempotencyId)
      .maybeSingle();
    return replay(db, String(winner.data?.order_id ?? ""), body.idempotencyKey);
  }
  throwIfError(claim.error);

  const insert = await db.from("orders").insert({
    id: orderId,
    restaurant_id: body.restaurantId,
    short_code: shortCode,
    table_id: table.id,
    table_label: table.label,
    items: orderItems,
    currency,
    total,
    status: "pending",
    guest_note: guestNote ?? null,
    ...(billPhone ? { customer_phone: billPhone } : {}),
    guest_location: guestLocation ?? null,
    access_token_hash: accessTokenHash,
    client_idempotency_key: body.idempotencyKey,
    status_history: [{ status: "pending", at: timestamp }],
    created_at: timestamp,
    updated_at: timestamp,
  });
  if (insert.error) {
    // Release the key so the guest can retry.
    await db.from("order_idempotency").delete().eq("id", idempotencyId);
    throwIfError(insert.error);
  }

  return {
    ok: true,
    orderId,
    accessToken,
    shortCode,
    total,
    currency,
  };
}

function tooManyOrders(limited: Extract<LimitResult, { ok: false }>): PlaceOrderResult {
  return {
    ok: false,
    status: 429,
    code: "RATE_LIMITED",
    message: "Too many order attempts. Please wait a few minutes and try again.",
    meta: { retryAfterMs: limited.retryAfterMs },
  };
}

/**
 * The guest's phone never heard back and sent the order again. Only that phone
 * knows the key, so it gets a new ticket for the order it already placed.
 */
async function replay(db: SupabaseClient, orderId: string, key: string): Promise<PlaceOrderResult> {
  const accessToken = createAccessToken();
  const { data, error } = await db
    .from("orders")
    .update({ access_token_hash: hashAccessToken(accessToken) })
    .eq("id", orderId)
    .eq("client_idempotency_key", key)
    .select("id, short_code, total, currency")
    .maybeSingle();
  // Still being written by the first try.
  if (error || !data) return idempotencyReplay(orderId);
  return {
    ok: true,
    orderId,
    accessToken,
    shortCode: String(data.short_code ?? ""),
    total: Number(data.total),
    currency: String(data.currency ?? "₹"),
  };
}

function idempotencyReplay(orderId: string): PlaceOrderResult {
  return {
    ok: false,
    status: 409,
    code: "IDEMPOTENCY_REPLAY",
    message:
      "This order was already submitted. Check your order ticket on this device.",
    meta: { orderId },
  };
}

export async function getGuestOrder(
  orderId: string,
  token: string,
): Promise<GuestOrderView | null> {
  if (!isServerConfigured()) return null;
  if (!orderId || !token) return null;

  const { getServiceClient } = await import("@/lib/supabase/server");
  const { data, error } = await getServiceClient()
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  throwIfError(error);
  if (!data) return null;

  const hash = String(data.access_token_hash ?? "");
  if (!tokensMatch(token, hash)) return null;

  const order = mapGuestOrderRow(data);
  if (order.status !== "completed") return order;
  const { feedbackState } = await import("@/lib/orders/feedback");
  return { ...order, feedback: await feedbackState(orderId) };
}
