import type { OrderLineItem, OrderStatusEvent, OwnerOrderView } from "@/types";

/** A part of the kitchen and the menu categories it cooks. */
export type Station = { id: string; name: string; categoryIds: string[] };
/** Dishes no station was given. */
export const OTHER_STATION = "other";
export const MAX_STATIONS = 12;

export type Kitchen = { stations: Station[]; /** Dish id to station id. */ stationOf: ReadonlyMap<string, string> };

export function makeKitchen(stations: Station[], dishes: { id: string; categoryId: string }[]): Kitchen {
  const byCategory = new Map(stations.flatMap((s) => s.categoryIds.map((id) => [id, s.id] as const)));
  return {
    stations,
    stationOf: new Map(dishes.flatMap(({ id, categoryId }) => (byCategory.has(categoryId) ? [[id, byCategory.get(categoryId)!] as const] : []))),
  };
}

export const linesAt = (kitchen: Kitchen, order: OwnerOrderView, station: string) =>
  order.items.filter((line) => (kitchen.stationOf.get(line.id) ?? OTHER_STATION) === station);

/** One ticket per station that has something to cook, in the owner's order. No stations: the whole order. */
export function tickets(kitchen: Kitchen | null, order: OwnerOrderView, otherName: string): { order: OwnerOrderView; station?: string }[] {
  if (!kitchen?.stations.length) return [{ order }];
  return [...kitchen.stations, { id: OTHER_STATION, name: otherName }].flatMap((station) => {
    const items = linesAt(kitchen, order, station.id);
    return items.length ? [{ order: { ...order, items }, station: station.name }] : [];
  });
}

/** Sent to the kitchen to wait: mains that follow the starters. */
export const isHeld = (order: Pick<OwnerOrderView, "items" | "status">) =>
  order.status === "confirmed" && order.items.length > 0 && order.items.every((line) => line.later);

const STARTED = "started";
/** The waiting is over: the kitchen starts now, and its clock too. */
export function startHeld<T extends { items: OrderLineItem[]; statusHistory: OrderStatusEvent[] }>(order: T, at: string): T {
  return {
    ...order,
    items: order.items.map((line) => {
      const next = { ...line };
      delete next.later;
      return next;
    }),
    statusHistory: [...order.statusHistory, { status: "confirmed", at, note: STARTED }],
  };
}

/** When the kitchen's clock began. */
export const cookingSince = (order: Pick<OwnerOrderView, "statusHistory" | "createdAt">) =>
  order.statusHistory?.find((event) => event.note === STARTED)?.at ?? order.createdAt;
