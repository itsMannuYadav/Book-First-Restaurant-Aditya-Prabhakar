"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SuggestInput } from "@/components/shared/suggest-input";
import { AmountInput, amountOf, Field, noAmount, toNumber } from "@/features/stock/components/fields";
import { COMMON_ITEMS, oneUnit, UNITS, unitName, type StockItem, type Unit } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { addStockItem } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { MenuItemRecord } from "@/types";

export type AddKind = "dish" | "ingredient";

const DISH_UNITS: Unit[] = ["plate", "piece", "bottle", "packet"];
const fold = (text: string) => text.trim().toLowerCase();

export function AddItemDialog({
  kind, restaurantId, currency, items, dishes, countedDishes, onClose, onAdded,
}: {
  kind: AddKind;
  restaurantId: string;
  currency: string;
  items: StockItem[];
  dishes: MenuItemRecord[];
  /** Dishes that already have something counted for them. */
  countedDishes: ReadonlySet<string>;
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const dish = kind === "dish";
  const [name, setName] = useState("");
  const [dishId, setDishId] = useState("");
  const [unit, setUnit] = useState<Unit>(dish ? "plate" : "kg");
  const [amount, setAmount] = useState(noAmount);
  const [low, setLow] = useState(noAmount);
  const [cost, setCost] = useState("");
  const [busy, setBusy] = useState(false);

  const have = useMemo(() => new Set(items.map((item) => fold(item.name))), [items]);
  const needle = fold(name);
  const suggestions = dish
    ? dishes
        .filter((d) => !countedDishes.has(d.id) && (!needle || fold(d.name).includes(needle)) && d.id !== dishId)
        .slice(0, 8)
        .map((d) => ({ key: d.id, label: d.name }))
    : COMMON_ITEMS.filter(([n]) => !have.has(fold(n)) && fold(n) !== needle && (!needle || fold(n).includes(needle)))
        .slice(0, 6)
        .map(([n]) => ({ key: n, label: n }));

  async function save(another: boolean) {
    const quantity = amountOf(amount, unit);
    const lowAt = low.text.trim() ? amountOf(low, unit) : 0;
    const price = cost.trim() ? toNumber(cost) : 0;
    if (dish && !dishId) return void toast.error(t("Choose a dish from your menu."));
    if (!name.trim()) return void toast.error(t("Type a name."));
    if (quantity === null) return void toast.error(t("Type how much there is now. 0 is fine."));
    if (lowAt === null || price === null) return void toast.error(t("Use numbers only."));
    setBusy(true);
    try {
      await addStockItem(restaurantId, { name: name.trim(), unit, quantity, cost: price, lowAt, ...(dish ? { dishId } : {}) });
      await onAdded();
      toast.success(t("{name} added", { name: name.trim() }));
      if (!another) return onClose();
      setName("");
      setDishId("");
      setAmount(noAmount);
      setLow(noAmount);
      setCost("");
      document.getElementById("stock-name")?.focus();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{dish ? t("Count a dish") : t("Add an ingredient")}</DialogTitle>
          <DialogDescription>
            {dish
              ? t("Each order takes one off. At zero the dish goes to sold out by itself.")
              : t("Something you buy: chicken, oil, paneer. Recipes can take it off as dishes sell.")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save(false);
          }}
        >
          <Field id="stock-name" label={dish ? t("Dish or drink") : t("Name")}>
            <SuggestInput
              id="stock-name"
              value={name}
              onChange={(value) => {
                setName(value);
                if (dish) setDishId(dishes.find((d) => fold(d.name) === fold(value) && !countedDishes.has(d.id))?.id ?? "");
                else setUnit(COMMON_ITEMS.find(([n]) => fold(n) === fold(value))?.[1] ?? unit);
              }}
              suggestions={suggestions}
              onPick={(key) => {
                if (dish) {
                  setDishId(key);
                  setName(dishes.find((d) => d.id === key)?.name ?? "");
                } else {
                  setName(key);
                  setUnit(COMMON_ITEMS.find(([n]) => n === key)?.[1] ?? unit);
                }
              }}
              placeholder={dish ? t("Search your dishes") : "Paneer"}
            />
          </Field>
          <Field label={t("Counted in")}>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("Counted in")}>
              {(dish ? DISH_UNITS : UNITS).map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                  className={cn(
                    "h-10 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    unit === u ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
                  )}
                >
                  {unitName(u)}
                </button>
              ))}
            </div>
          </Field>
          <Field id="stock-now" label={t("How much is there now?")}>
            <AmountInput id="stock-now" unit={unit} value={amount} onChange={setAmount} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="stock-low" label={t("Warn me at (optional)")}>
              <AmountInput id="stock-low" unit={unit} value={low} onChange={setLow} />
            </Field>
            <Field id="stock-cost" label={t("Buying price for 1 {unit} (optional)", { unit: oneUnit(unit) })}>
              <Input id="stock-cost" inputMode="decimal" autoComplete="off" placeholder={currency} value={cost} onChange={(e) => setCost(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
            <Button type="button" size="lg" variant="outline" disabled={busy} onClick={() => void save(true)}>{t("Save and add another")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
