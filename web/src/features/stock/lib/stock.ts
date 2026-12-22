import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord } from "@/types";

export const UNITS = ["kg", "litre", "piece", "plate", "bottle", "packet"] as const;
export type Unit = (typeof UNITS)[number];

export type StockItem = {
  id: string;
  name: string;
  unit: Unit;
  quantity: number;
  /** Warn at or under this much; 0 = no warning. */
  lowAt: number;
  /** What one unit cost the last time it was bought; 0 = not known. */
  cost: number;
  stopsSale: boolean;
  countedAt: string;
};

/** What one portion of a dish takes. `choiceId` "" = every size. */
export type StockUse = { dishId: string; choiceId: string; itemId: string; quantity: number };

export type MoveKind = "opening" | "bought" | "sold" | "wasted" | "counted";
export type StockMove = {
  id: number;
  kind: MoveKind;
  day: string;
  change: number;
  leftAfter: number;
  value: number;
  note: string;
  byName: string;
};

export type StockTotals = {
  itemId: string;
  bought: number;
  boughtValue: number;
  sold: number;
  soldValue: number;
  wasted: number;
  wastedValue: number;
  /** Less than zero: counting found more than expected. */
  missing: number;
  missingValue: number;
};

const ONE: Record<Unit, string> = { kg: "kg", litre: "litre", piece: "piece", plate: "plate", bottle: "bottle", packet: "packet" };
const MANY: Record<Unit, string> = { kg: "kg", litre: "litre", piece: "pieces", plate: "plates", bottle: "bottles", packet: "packets" };
export const unitName = (unit: Unit) => t(MANY[unit]);
export const oneUnit = (unit: Unit) => t(ONE[unit]);

/** Recipes are written in grams and ml, purchases in kg and litres. */
export const SMALL_UNIT: Partial<Record<Unit, "g" | "ml">> = { kg: "g", litre: "ml" };

const number = (n: number, digits: number) => n.toLocaleString("en-IN", { maximumFractionDigits: digits });

/** "1.25 kg", "250 g", "40 plates". */
export function amountText(amount: number, unit: Unit): string {
  const small = SMALL_UNIT[unit];
  if (small && amount && Math.abs(amount) < 1) return `${number(amount * 1000, 1)} ${small}`;
  return `${number(amount, small ? 3 : 2)} ${Math.abs(amount) === 1 ? oneUnit(unit) : unitName(unit)}`;
}

export function stockState(item: StockItem): "out" | "low" | "ok" {
  if (item.quantity <= 0) return "out";
  return item.lowAt > 0 && item.quantity <= item.lowAt ? "low" : "ok";
}

const RANK = { out: 0, low: 1, ok: 2 };
/** What needs buying comes first. */
export const byNeed = (a: StockItem, b: StockItem) => RANK[stockState(a)] - RANK[stockState(b)] || a.name.localeCompare(b.name);

export type DishCost = { choiceId: string; label: string; price: number; cost: number; share: number };

/**
 * What the ingredients of each size cost at the last buying price. `unpriced`
 * names those never bought through the app: the cost is too low without them.
 */
export function dishCosts(
  dish: Pick<MenuItemRecord, "price" | "variants">,
  uses: ReadonlyArray<Omit<StockUse, "dishId">>,
  items: ReadonlyMap<string, StockItem>,
): { sizes: DishCost[]; unpriced: string[] } {
  const sizes = dish.variants.length ? dish.variants : [{ id: "", name: "", price: dish.price }];
  const counted = new Set(["", ...sizes.map((size) => size.id)]);
  const unpriced = new Set<string>();
  for (const use of uses) {
    const item = items.get(use.itemId);
    if (item && !item.cost && counted.has(use.choiceId)) unpriced.add(item.name);
  }
  return {
    sizes: sizes.map((size) => {
      const cost = uses
        .filter((use) => use.choiceId === "" || use.choiceId === size.id)
        .reduce((sum, use) => sum + use.quantity * (items.get(use.itemId)?.cost ?? 0), 0);
      return { choiceId: size.id, label: size.name, price: size.price, cost, share: size.price > 0 ? Math.round((cost / size.price) * 100) : 0 };
    }),
    unpriced: [...unpriced],
  };
}

export type StockLoss = { item: StockItem; totals: StockTotals };

/** Biggest losses first. */
export function lossRows(items: StockItem[], totals: StockTotals[]): StockLoss[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const loss = (x: StockTotals) => Math.max(x.missingValue, 0) + x.wastedValue;
  return totals
    .flatMap((row) => {
      const item = byId.get(row.itemId);
      return item ? [{ item, totals: row }] : [];
    })
    .sort((a, b) => loss(b.totals) - loss(a.totals) || b.totals.soldValue - a.totals.soldValue || a.item.name.localeCompare(b.item.name));
}

/** Common kitchen things and how they are bought, so adding one is two taps. */
export const COMMON_ITEMS: ReadonlyArray<[name: string, unit: Unit]> = [
  ["Chicken", "kg"], ["Boneless chicken", "kg"], ["Mutton", "kg"], ["Fish", "kg"], ["Prawns", "kg"], ["Eggs", "piece"],
  ["Paneer", "kg"], ["Milk", "litre"], ["Curd", "kg"], ["Butter", "kg"], ["Ghee", "kg"], ["Cheese", "kg"], ["Fresh cream", "litre"], ["Khoya", "kg"],
  ["Cooking oil", "litre"], ["Mustard oil", "litre"], ["Basmati rice", "kg"], ["Rice", "kg"], ["Atta", "kg"], ["Maida", "kg"], ["Besan", "kg"], ["Suji", "kg"], ["Poha", "kg"],
  ["Toor dal", "kg"], ["Urad dal", "kg"], ["Moong dal", "kg"], ["Chana dal", "kg"], ["Rajma", "kg"], ["Kabuli chana", "kg"],
  ["Onion", "kg"], ["Tomato", "kg"], ["Potato", "kg"], ["Ginger", "kg"], ["Garlic", "kg"], ["Green chilli", "kg"], ["Capsicum", "kg"], ["Cauliflower", "kg"], ["Mushroom", "kg"], ["Green peas", "kg"], ["Coriander leaves", "kg"], ["Lemon", "piece"],
  ["Cashew", "kg"], ["Sugar", "kg"], ["Salt", "kg"], ["Tea leaves", "kg"], ["Coffee powder", "kg"], ["Noodles", "kg"], ["Pasta", "kg"], ["Bread", "packet"], ["Pav", "piece"], ["Burger buns", "piece"], ["Pizza base", "piece"], ["Mayonnaise", "kg"],
  ["Water bottle", "bottle"], ["Soft drink", "bottle"], ["Soda", "bottle"], ["Ice cream", "litre"], ["Parcel box", "piece"], ["Gas cylinder", "piece"],
];
