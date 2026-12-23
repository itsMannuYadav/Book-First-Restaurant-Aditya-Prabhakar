import type { MenuItemChoice, RestaurantTable } from "@/types";

/** "+10% in the AC hall" at most doubles a price. */
export const MAX_AREA_EXTRA = 100;

type AreaTable = Pick<RestaurantTable, "area" | "extra">;

/** What this table's area adds to every price, in percent. Read from stored JSON, so checked. */
export function extraOf(table: AreaTable | null | undefined): number {
  const extra = Number(table?.extra ?? 0);
  return table?.area && extra > 0 ? Math.min(extra, MAX_AREA_EXTRA) : 0;
}

/** Whole rupees: nobody wants ₹175.45 on a menu. */
export const raise = (price: number, extra: number) => (extra ? Math.round(price * (1 + extra / 100)) : price);

type Dish = { price: number; variants?: MenuItemChoice[]; addons?: MenuItemChoice[] };

/** The same dish at an area's prices: its price, sizes and add-ons alike. */
export function dishAt<T extends Dish>(dish: T, extra: number): T {
  if (!extra) return dish;
  const up = (choices: MenuItemChoice[] | undefined) => choices?.map((c) => ({ ...c, price: raise(c.price, extra) }));
  return {
    ...dish,
    price: raise(dish.price, extra),
    ...(dish.variants ? { variants: up(dish.variants) } : {}),
    ...(dish.addons ? { addons: up(dish.addons) } : {}),
  };
}

export type Area = { name: string; extra: number; tableIds: string[] };

/** The areas in the order their first table comes. */
export function areasOf(tables: (AreaTable & { id: string })[]): Area[] {
  const areas = new Map<string, Area>();
  for (const table of tables) {
    if (!table.area) continue;
    const area = areas.get(table.area) ?? { name: table.area, extra: extraOf(table), tableIds: [] };
    area.tableIds.push(table.id);
    areas.set(table.area, area);
  }
  return [...areas.values()];
}

/** Puts an area on its tables, in place of the one called `was`. */
export function setArea<T extends RestaurantTable>(tables: T[], area: Area | null, was?: string): T[] {
  return tables.map((table) => {
    const mine = area?.tableIds.includes(table.id);
    if (!mine && table.area !== was) return table;
    if (!mine && !table.area) return table;
    const next = { ...table };
    delete next.area;
    delete next.extra;
    return mine ? { ...next, area: area!.name, ...(area!.extra ? { extra: area!.extra } : {}) } : next;
  });
}
