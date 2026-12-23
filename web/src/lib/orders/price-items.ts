import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MAX_ORDER_LINE_ITEMS, MAX_QTY_PER_LINE } from "@/constants/orders";
import {
  MAX_ADDONS,
  MAX_VARIANTS,
  describeChoices,
  lineKey,
  parseChoices,
  unitPrice,
} from "@/lib/menu/choices";
import { raise } from "@/lib/menu/areas";
import { throwIfError } from "@/lib/supabase/rows";
import type { OrderLineItem } from "@/types";

export const orderItemsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(128),
      quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
      variantId: z.string().min(1).max(32).optional(),
      addonIds: z.array(z.string().min(1).max(32)).max(MAX_ADDONS).optional(),
    }),
  )
  .min(1)
  .max(MAX_ORDER_LINE_ITEMS);

export type OrderItemInput = z.infer<typeof orderItemsSchema>[number];

export type PricedItems =
  | { ok: true; items: OrderLineItem[]; total: number }
  | { ok: false; message: string };

/**
 * Turns "this dish, these choices, this many" into order lines. Names and
 * prices always come from the stored menu, never from the request.
 */
export async function priceItems(
  db: SupabaseClient,
  restaurantId: string,
  wanted: OrderItemInput[],
  /** What the table's area adds, in percent. */
  extra = 0,
): Promise<PricedItems> {
  const { data, error } = await db
    .from("menu_items")
    .select("id, restaurant_id, name, price, is_available, variants, addons")
    .in("id", [...new Set(wanted.map((line) => line.id))]);
  throwIfError(error);
  return priceLines(
    new Map(
      (data ?? [])
        .filter((row) => row.restaurant_id === restaurantId && row.is_available !== false)
        .map((row) => [String(row.id), row]),
    ),
    wanted,
    extra,
  );
}

type Dish = { name?: unknown; price?: unknown; variants?: unknown; addons?: unknown };

/** The same sums from a menu already in hand, for orders taken without internet. */
export function priceLines(dishes: ReadonlyMap<string, Dish>, wanted: OrderItemInput[], extra = 0): PricedItems {
  // Merge identical lines (same dish + same choices).
  const lines = new Map<string, { id: string; variantId?: string; addonIds: string[]; quantity: number }>();
  for (const line of wanted) {
    const addonIds = [...new Set(line.addonIds ?? [])].sort();
    const key = lineKey(line.id, line.variantId, addonIds);
    lines.set(key, {
      id: line.id,
      variantId: line.variantId,
      addonIds,
      quantity: (lines.get(key)?.quantity ?? 0) + line.quantity,
    });
  }

  const items: OrderLineItem[] = [];
  let total = 0;
  const choicesChanged = {
    ok: false as const,
    message: "Some dish options have changed. Refresh the menu and choose again.",
  };
  for (const { id, variantId, addonIds, quantity } of lines.values()) {
    if (quantity > MAX_QTY_PER_LINE) {
      return { ok: false, message: "One of the item quantities is too high." };
    }
    const dish = dishes.get(id);
    if (!dish) {
      return { ok: false, message: "Some items are no longer available. Refresh the menu and try again." };
    }
    const variants = parseChoices(dish.variants, MAX_VARIANTS);
    const variant = variants.find((v) => v.id === variantId);
    if (variants.length > 0 ? !variant : variantId !== undefined) return choicesChanged;
    const addons = parseChoices(dish.addons, MAX_ADDONS).filter((a) => addonIds.includes(a.id));
    if (addons.length !== addonIds.length) return choicesChanged;

    const price = unitPrice(
      { price: raise(Number(dish.price ?? 0), extra) },
      variant && { ...variant, price: raise(variant.price, extra) },
      addons.map((a) => ({ ...a, price: raise(a.price, extra) })),
    );
    const detail = describeChoices(variant, addons);
    items.push({
      id,
      name: String(dish.name ?? "Item"),
      price,
      quantity,
      ...(variant ? { variantId: variant.id } : {}),
      ...(addons.length ? { addonIds: addons.map((a) => a.id) } : {}),
      ...(detail ? { detail } : {}),
    });
    total += price * quantity;
  }
  return { ok: true, items, total };
}

/** The same dishes at the same prices, in any order. */
export function sameLines(a: OrderLineItem[], b: OrderLineItem[]): boolean {
  const list = (lines: OrderLineItem[]) =>
    lines
      .map((l) => `${lineKey(l.id, l.variantId, [...(l.addonIds ?? [])].sort())}|${l.name}|${l.detail ?? ""}|${l.price}|${l.quantity}`)
      .sort()
      .join("\n");
  return list(a) === list(b);
}
