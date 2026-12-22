import type { MenuItemRecord } from "@/types";

type Prices = Pick<MenuItemRecord, "price" | "variants" | "addons">;

/** The main branch's price when this branch charges another one, otherwise undefined. */
export function sharedPriceIfOther(item: Pick<MenuItemRecord, "sharedPrices">, choiceId: string, price: number): number | undefined {
  const shared = item.sharedPrices?.[choiceId];
  return shared !== undefined && Number(shared) !== price ? Number(shared) : undefined;
}

/** Does this branch charge its own price for anything on a shared dish? */
export function hasOwnPrice(item: MenuItemRecord): boolean {
  if (!item.sharedId) return false;
  // With sizes, the dish's own price is only the lowest of them.
  if (!item.variants.length && sharedPriceIfOther(item, "", item.price) !== undefined) return true;
  return [...item.variants, ...item.addons].some((choice) => sharedPriceIfOther(item, choice.id, choice.price) !== undefined);
}

/** The same dish at the main branch's prices. */
export function atSharedPrices(item: MenuItemRecord): Prices {
  const at = (id: string, price: number) => Number(item.sharedPrices?.[id] ?? price);
  const variants = item.variants.map((v) => ({ ...v, price: at(v.id, v.price) }));
  return {
    price: variants.length ? Math.min(...variants.map((v) => v.price)) : at("", item.price),
    variants,
    addons: item.addons.map((a) => ({ ...a, price: at(a.id, a.price) })),
  };
}
