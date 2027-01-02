import { describe, expect, it } from "vitest";
import { amountText, byNeed, dishCosts, lossRows, stockState, type StockItem } from "@/features/stock/lib/stock";
import { amountOf, toAmount, toNumber } from "@/features/stock/components/fields";
import { countResult } from "@/features/stock/components/item-dialog";
import { MODULE_PRESETS } from "@/constants/modules";
import { staffCanAccess } from "@/constants/staff";

const item = (more: Partial<StockItem>): StockItem => ({ id: "a", name: "Chicken", unit: "kg", quantity: 5, lowAt: 0, cost: 0, stopsSale: false, countedAt: "", ...more });

describe("stock amounts", () => {
  it("reads naturally", () => {
    expect([amountText(1.25, "kg"), amountText(0.25, "kg"), amountText(-0.5, "litre"), amountText(0, "kg"), amountText(1, "plate"), amountText(40, "plate")])
      .toEqual(["1.25 kg", "250 g", "-500 ml", "0 kg", "1 plate", "40 plates"]);
  });
  it("takes grams for kg, and nothing that isn't a number", () => {
    expect(amountOf({ text: "250", small: true }, "kg")).toBe(0.25);
    expect(amountOf({ text: "3", small: true }, "plate")).toBe(3);
    expect(amountOf(toAmount(0.0375, "kg"), "kg")).toBe(0.0375);
    expect([toNumber("1,5"), toNumber(""), toNumber("abc"), toNumber("-2"), toNumber("0")]).toEqual([1.5, null, null, null, 0]);
  });
});

describe("stock sums", () => {
  it("prices each size of a dish, and says what it can't price", () => {
    const items = new Map([["a", item({ cost: 240 })], ["b", item({ id: "b", name: "Butter" })]]);
    const dish = { price: 220, variants: [{ id: "h", name: "Half", price: 220 }, { id: "f", name: "Full", price: 380 }] };
    const { sizes, unpriced } = dishCosts(dish, [
      { itemId: "a", choiceId: "h", quantity: 0.125 }, { itemId: "a", choiceId: "f", quantity: 0.25 }, { itemId: "a", choiceId: "extra", quantity: 9 }, { itemId: "b", choiceId: "", quantity: 0.02 },
    ], items);
    expect(sizes.map((s) => [s.label, s.cost, s.share])).toEqual([["Half", 30, 14], ["Full", 60, 16]]);
    expect(unpriced).toEqual(["Butter"]);
  });
  it("puts what needs buying, and what lost most, first", () => {
    const low = item({ id: "l", name: "Oil", quantity: 1, lowAt: 2 }), out = item({ id: "o", name: "Ghee", quantity: 0 });
    expect([item({}), low, out].sort(byNeed).map(stockState)).toEqual(["out", "low", "ok"]);
    const none = { bought: 0, boughtValue: 0, sold: 0, soldValue: 0, wasted: 0, wastedValue: 0, missing: 0, missingValue: 0 };
    const rows = lossRows([low, out], [{ ...none, itemId: "l" }, { ...none, itemId: "o", missing: 1, missingValue: 600 }, { ...none, itemId: "gone" }]);
    expect(rows.map((r) => r.item.name)).toEqual(["Ghee", "Oil"]);
  });
  it("says what a count found", () => {
    expect([countResult(item({}), -1.2, -480, "₹"), countResult(item({}), -1, 0, "₹"), countResult(item({}), 2, 10, "₹"), countResult(item({}), 0, 0, "₹")])
      .toEqual(["Chicken: 1.2 kg missing, worth ₹480", "Chicken: 1 kg missing", "Chicken: 2 kg more than expected", "Chicken: nothing missing"]);
  });
  it("opens for a manager only", () => {
    const all = { ...MODULE_PRESETS.full, staff: false };
    expect((["manager", "cashier", "waiter"] as const).map((role) => staffCanAccess(role, all, "/stock"))).toEqual([true, false, false]);
  });
});
