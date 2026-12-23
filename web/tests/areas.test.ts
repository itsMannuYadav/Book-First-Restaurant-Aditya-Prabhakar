import { describe, expect, it } from "vitest";
import { sampleItems, sampleRestaurant } from "@/features/demo/sample";
import { offlineOrder } from "@/features/pos/lib/outbox";
import { buildTabs } from "@/features/pos/lib/tabs";
import { areasOf, dishAt, extraOf, setArea } from "@/lib/menu/areas";
import { priceLines } from "@/lib/orders/price-items";
import { restaurantSchema } from "@/lib/validators/forms";
import { mapRestaurantRow } from "@/lib/supabase/mappers";

const table = (n: number, more = {}) => ({ id: `t${n}`, label: `Table ${n}`, isActive: true, ...more });
const ac = { area: "AC hall", extra: 10 };

describe("areas", () => {
  it("raises a dish, its sizes and its add-ons to whole rupees", () => {
    const dish = { price: 175, variants: [{ id: "a", name: "Half", price: 95 }], addons: [{ id: "b", name: "Cheese", price: 33 }] };
    expect(dishAt(dish, 10)).toEqual({ price: 193, variants: [{ id: "a", name: "Half", price: 105 }], addons: [{ id: "b", name: "Cheese", price: 36 }] });
    expect(dishAt(dish, 0)).toBe(dish);
  });

  it("charges what the menu shows", () => {
    for (const item of sampleItems) {
      const variant = item.variants[0];
      const addon = item.addons[0];
      const priced = priceLines(new Map([[item.id, item]]), [{ id: item.id, quantity: 1, variantId: variant?.id, addonIds: addon ? [addon.id] : [] }], 12.5);
      const shown = dishAt(item, 12.5);
      expect(priced.ok && priced.total).toBe((shown.variants[0]?.price ?? shown.price) + (shown.addons[0]?.price ?? 0));
    }
  });

  it("trusts no stored number, and needs an area", () => {
    expect([extraOf({ area: "x", extra: 900 }), extraOf({ area: "x", extra: -5 }), extraOf({ extra: 10 }), extraOf(null), extraOf({ area: "x", extra: Number.NaN })]).toEqual([100, 0, 0, 0, 0]);
    const { tables } = mapRestaurantRow({ id: "r", tables: [table(1, ac), table(2, { extra: 10 }), table(3, { area: "Garden" })] });
    expect(tables).toEqual([table(1, ac), table(2), table(3, { area: "Garden" })]);
    expect(restaurantSchema.shape.tables.parse(tables)).toEqual(tables);
  });

  it("moves tables between areas, and lets an area go", () => {
    let tables = setArea([table(1), table(2), table(3)], { name: "AC hall", extra: 10, tableIds: ["t1", "t2"] });
    expect(areasOf(tables)).toEqual([{ name: "AC hall", extra: 10, tableIds: ["t1", "t2"] }]);
    tables = setArea(tables, { name: "Garden", extra: 0, tableIds: ["t2", "t3"] });
    expect(areasOf(tables).map((a) => a.tableIds)).toEqual([["t1"], ["t2", "t3"]]);
    tables = setArea(tables, { name: "AC", extra: 5, tableIds: ["t3"] }, "AC hall");
    expect(tables).toEqual([table(1), table(2, { area: "Garden" }), table(3, { area: "AC", extra: 5 })]);
    expect(setArea(tables, null, "Garden")[1]).toEqual(table(2));
  });

  it("uses the area without internet too, but not for takeaway", () => {
    const item = sampleItems.find((x) => !x.variants.length)!;
    const at = (input: object) => offlineOrder({ ...sampleRestaurant, tables: [table(1, ac)] }, sampleItems, { key: "k", items: [{ id: item.id, quantity: 1 }], ...input } as Parameters<typeof offlineOrder>[2], "", "2026-01-01T00:00:00Z").total;
    expect(at({ type: "dine_in", tableId: "t1" })).toBe(Math.round(item.price * 1.1));
    expect(at({ type: "takeaway" })).toBe(item.price);
    expect(buildTabs({ tables: [table(1, ac)], orders: [], bills: [], billsTables: true, now: 0 }).tables[0].area).toBe("AC hall");
  });
});
