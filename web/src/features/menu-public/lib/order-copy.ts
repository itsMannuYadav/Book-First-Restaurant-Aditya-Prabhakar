import type { GpsErrorCode } from "@/lib/geo/request-gps";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";
import { describeChoices } from "@/lib/menu/choices";
import type { MenuCategory, MenuItemChoice, OrderLineItem, OrderStatus } from "@/types";

/** Guest-facing title and body for each order status. */
export function orderStatusCopy(
  status: OrderStatus,
  t: Translate,
): { title: string; body: string } {
  const keys: Record<OrderStatus, [UiStringKey, UiStringKey]> = {
    pending: ["statusPendingTitle", "statusPendingBody"],
    confirmed: ["statusConfirmedTitle", "statusConfirmedBody"],
    ready: ["statusReadyTitle", "statusReadyBody"],
    completed: ["statusCompletedTitle", "statusCompletedBody"],
    declined: ["statusDeclinedTitle", "statusDeclinedBody"],
    cancelled: ["statusCancelledTitle", "statusCancelledBody"],
  };
  const pair = keys[status];
  return pair ? { title: t(pair[0]), body: t(pair[1]) } : { title: status, body: "" };
}

const GPS_KEYS: Record<GpsErrorCode, UiStringKey> = {
  UNSUPPORTED: "gpsUnsupported",
  PERMISSION_DENIED: "gpsDenied",
  UNAVAILABLE: "gpsUnavailable",
  TIMEOUT: "gpsTimeout",
  INACCURATE: "gpsInaccurate",
};

export function gpsErrorKey(code: GpsErrorCode): UiStringKey {
  return GPS_KEYS[code] ?? "gpsUnavailable";
}

/** Map an order API error code to a message in the guest's language. */
export function orderErrorKey(code: string | undefined): UiStringKey {
  switch (code) {
    case "RATE_LIMITED":
      return "errRateLimited";
    case "TOO_FAR":
      return "errTooFarPlain";
    case "INVALID_LOCATION":
    case "GPS_INACCURATE":
      return "gpsInaccurate";
    case "INVALID_TABLE":
      return "errChooseTable";
    case "INVALID_ITEMS":
      return "errItems";
    case "NOT_ENOUGH_LEFT":
      return "errNotEnough";
    case "NOT_PUBLISHED":
    case "ORDERING_DISABLED":
    case "NO_LOCATION":
    case "RESTAURANT_NOT_FOUND":
    case "ADMIN_NOT_CONFIGURED":
      return "errNotSetUp";
    case "IDEMPOTENCY_REPLAY":
      return "errAlreadySent";
    default:
      return "errOrderFailed";
  }
}

export type LocalizeOrderLine = (line: OrderLineItem) => {
  name: string;
  detail?: string;
};

/**
 * Orders keep the dish names they were placed with (the menu's base
 * language). Re-read names, portions and add-ons from the guest's current
 * menu by id; fall back to the stored text if the dish has since changed.
 */
export function createOrderLineLocalizer(categories: MenuCategory[]): LocalizeOrderLine {
  const byId = new Map(categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  return (line) => {
    const item = byId.get(line.id);
    if (!item) return { name: line.name, detail: line.detail };
    const variant = line.variantId
      ? item.variants?.find((v) => v.id === line.variantId)
      : undefined;
    const addons = (line.addonIds ?? [])
      .map((id) => item.addons?.find((a) => a.id === id))
      .filter((a): a is MenuItemChoice => Boolean(a));
    const choicesMatch =
      (!line.variantId || variant) && addons.length === (line.addonIds?.length ?? 0);
    return {
      name: item.name,
      detail: choicesMatch ? describeChoices(variant, addons) : line.detail,
    };
  };
}
