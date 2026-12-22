import { z } from "zod";
import { createHash } from "crypto";
import { isServerConfigured } from "@/lib/supabase/env";
import { mapGuestOrderRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import {
  DEFAULT_ORDER_GEO_RADIUS_METERS,
  MAX_GPS_ACCURACY_METERS,
  MAX_GUEST_NOTE_LENGTH,
  MAX_ORDER_LINE_ITEMS,
  MAX_QTY_PER_LINE,
  ORDER_IDEMPOTENCY_TTL_MS,
  ORDER_LIMITS,
} from "@/constants/orders";
import {
  haversineDistanceMeters,
  isValidLatLng,
} from "@/lib/geo/distance";
import { limitKey, takeLimits, type LimitResult } from "@/lib/security/limits";
import { loadAccount } from "@/lib/owner/auth";
import {
  createAccessToken,
  createShortCode,
  hashAccessToken,
  tokensMatch,
} from "@/lib/orders/tokens";
import { nowIso } from "@/lib/utils/string";
import {
  MAX_ADDONS,
  MAX_VARIANTS,
  describeChoices,
  lineKey,
  parseChoices,
  unitPrice,
} from "@/lib/menu/choices";
import type {
  GuestOrderView,
  Order,
  OrderLineItem,
  RestaurantTable,
} from "@/types";

export const placeOrderBodySchema = z.object({
  restaurantId: z.string().min(1).max(128),
  tableId: z.string().min(1).max(64),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
        variantId: z.string().min(1).max(32).optional(),
        addonIds: z.array(z.string().min(1).max(32)).max(MAX_ADDONS).optional(),
      }),
    )
    .min(1)
    .max(MAX_ORDER_LINE_ITEMS),
  guestNote: z.string().max(MAX_GUEST_NOTE_LENGTH).optional(),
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
      "id, owner_id, status, ordering_enabled, require_guest_gps, location, order_geo_radius_meters, tables, currency",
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
  if (!account || account.suspended || !account.modules.orders) {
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
      return idempotencyReplay(String(existingKey.data.order_id ?? ""));
    }
    // Expired key: free it for reuse.
    await db.from("order_idempotency").delete().eq("id", idempotencyId);
  }

  // Re-load menu items and recompute totals server-side.
  const itemIds = [...new Set(body.items.map((i) => i.id))];
  const itemResult = await db
    .from("menu_items")
    .select("id, restaurant_id, name, price, is_available, variants, addons")
    .in("id", itemIds);
  throwIfError(itemResult.error);

  const itemById = new Map<string, Record<string, unknown>>();
  for (const row of itemResult.data ?? []) {
    if (row.restaurant_id !== body.restaurantId) continue;
    if (row.is_available === false) continue;
    itemById.set(String(row.id), row);
  }

  // Merge identical lines (same dish + same choices).
  const lines = new Map<
    string,
    { id: string; variantId?: string; addonIds: string[]; quantity: number }
  >();
  for (const line of body.items) {
    const addonIds = [...new Set(line.addonIds ?? [])].sort();
    const key = lineKey(line.id, line.variantId, addonIds);
    const prev = lines.get(key);
    lines.set(key, {
      id: line.id,
      variantId: line.variantId,
      addonIds,
      quantity: (prev?.quantity ?? 0) + line.quantity,
    });
  }

  const orderItems: OrderLineItem[] = [];
  let total = 0;
  const choicesChanged = {
    ok: false as const,
    status: 400,
    code: "INVALID_ITEMS" as const,
    message:
      "Some dish options have changed. Refresh the menu and choose again.",
  };

  for (const { id, variantId, addonIds, quantity } of lines.values()) {
    if (quantity > MAX_QTY_PER_LINE) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ITEMS",
        message: "One of the item quantities is too high.",
      };
    }
    const data = itemById.get(id);
    if (!data) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ITEMS",
        message:
          "Some items are no longer available. Refresh the menu and try again.",
      };
    }

    // Prices always come from the stored item, never from the request.
    const variants = parseChoices(data.variants, MAX_VARIANTS);
    const addons = parseChoices(data.addons, MAX_ADDONS);
    const variant = variants.find((v) => v.id === variantId);
    if (variants.length > 0 ? !variant : variantId !== undefined) {
      return choicesChanged;
    }
    const chosenAddons = addons.filter((a) => addonIds.includes(a.id));
    if (chosenAddons.length !== addonIds.length) return choicesChanged;

    const price = unitPrice(
      { price: Number(data.price ?? 0) },
      variant,
      chosenAddons,
    );
    const name = String(data.name ?? "Item");
    const detail = describeChoices(variant, chosenAddons);
    orderItems.push({
      id,
      name,
      price,
      quantity,
      ...(variant ? { variantId: variant.id } : {}),
      ...(chosenAddons.length ? { addonIds: chosenAddons.map((a) => a.id) } : {}),
      ...(detail ? { detail } : {}),
    });
    total += price * quantity;
  }

  if (orderItems.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_ITEMS",
      message: "Add at least one available item to order.",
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
    return idempotencyReplay(String(winner.data?.order_id ?? ""));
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

  return mapGuestOrderRow(data);
}
