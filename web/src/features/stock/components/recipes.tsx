"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { money } from "@/features/pos/lib/pos";
import { AmountInput, amountOf, noAmount, toAmount, type Amount } from "@/features/stock/components/fields";
import { dishCosts, type StockItem, type StockUse } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { saveRecipe } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord } from "@/types";

type Uses = Array<Omit<StockUse, "dishId">>;

function CostText({ dish, uses, items, currency }: { dish: MenuItemRecord; uses: Uses; items: ReadonlyMap<string, StockItem>; currency: string }) {
  const { sizes, unpriced } = dishCosts(dish, uses, items);
  const known = sizes.filter((size) => size.cost > 0);
  return (
    <>
      {known.map((size) => (
        <span key={size.choiceId} className="block">
          {size.label ? `${size.label}: ` : ""}
          {t("ingredients cost {cost}, {share}% of the price", { cost: money(currency, Math.round(size.cost * 100) / 100), share: size.share })}
        </span>
      ))}
      {unpriced.length ? <span className="block">{t("Without {names}: no buying price yet", { names: unpriced.join(", ") })}</span> : null}
    </>
  );
}

export function Recipes({
  dishes, items, uses, currency, onChanged,
}: {
  dishes: MenuItemRecord[];
  items: StockItem[];
  uses: StockUse[];
  currency: string;
  onChanged: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<MenuItemRecord | null>(null);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const nameOf = (use: StockUse) => byId.get(use.itemId)?.name ?? "";
  const usesOf = (dishId: string) => uses.filter((use) => use.dishId === dishId).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const needle = query.trim().toLowerCase();
  const shown = dishes.filter((dish) => dish.name.toLowerCase().includes(needle));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t("Say what one portion uses, and each order takes it off your stock. Start with the dishes that sell most; you don’t need them all.")}
      </p>
      {dishes.length > 8 ? (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" className="pl-10" value={query} placeholder={t("Search your dishes")} aria-label={t("Search your dishes")} onChange={(e) => setQuery(e.target.value)} />
        </div>
      ) : null}
      {shown.length ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {shown.map((dish) => {
            const mine = usesOf(dish.id);
            return (
              <li key={dish.id}>
                <button
                  type="button"
                  onClick={() => setEditing(dish)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{dish.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {mine.length ? (
                        <>
                          <span className="block">{[...new Set(mine.map((use) => byId.get(use.itemId)?.name))].filter(Boolean).join(", ")}</span>
                          <CostText dish={dish} uses={mine} items={byId} currency={currency} />
                        </>
                      ) : t("No recipe")}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("No dish matches your search.")}</p>
      )}
      {editing ? (
        <RecipeDialog
          key={editing.id}
          dish={editing}
          uses={usesOf(editing.id)}
          items={items}
          byId={byId}
          currency={currency}
          onClose={() => setEditing(null)}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  );
}

type Line = { key: number; itemId: string; choiceId: string; amount: Amount };

function RecipeDialog({
  dish, uses, items, byId, currency, onClose, onChanged,
}: {
  dish: MenuItemRecord;
  uses: Uses;
  items: StockItem[];
  byId: ReadonlyMap<string, StockItem>;
  currency: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const choices = [
    { value: "", label: dish.variants.length ? t("Every size") : t("Every portion") },
    ...dish.variants.map((v) => ({ value: v.id, label: v.name })),
    ...dish.addons.map((a) => ({ value: a.id, label: t("With {extra}", { extra: a.name }) })),
  ];
  const [lines, setLines] = useState<Line[]>(() => {
    const known = new Set(choices.map((c) => c.value));
    // A size deleted from the menu since: its line would never be used.
    const kept = uses.filter((use) => byId.has(use.itemId) && known.has(use.choiceId));
    return kept.length
      ? kept.map((use, key) => ({ key, itemId: use.itemId, choiceId: use.choiceId, amount: toAmount(use.quantity, byId.get(use.itemId)!.unit) }))
      : [{ key: 0, itemId: "", choiceId: "", amount: noAmount }];
  });
  const [busy, setBusy] = useState(false);
  const change = (key: number, next: Partial<Line>) => setLines((list) => list.map((line) => (line.key === key ? { ...line, ...next } : line)));

  const read = lines
    .filter((line) => line.itemId)
    .map((line) => ({ itemId: line.itemId, choiceId: line.choiceId, quantity: amountOf(line.amount, byId.get(line.itemId)!.unit) ?? 0 }));

  async function save() {
    const bad = read.find((line) => line.quantity <= 0);
    if (bad) return void toast.error(t("Type how much {name} one portion uses.", { name: byId.get(bad.itemId)?.name ?? "" }));
    setBusy(true);
    try {
      await saveRecipe(dish.id, read);
      await onChanged();
      toast.success(t("Recipe saved"));
      onClose();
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
          <DialogTitle>{dish.name}</DialogTitle>
          <DialogDescription>{t("What does one portion use?")}</DialogDescription>
        </DialogHeader>
        {items.length ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {lines.map((line, i) => {
              const item = byId.get(line.itemId);
              return (
                <div key={line.key} className="space-y-2 rounded-xl border border-border p-3">
                  <div className="flex gap-2">
                    <AppSelect
                      className="min-w-0 flex-1"
                      aria-label={t("Ingredient {n}", { n: i + 1 })}
                      placeholder={t("Choose an ingredient")}
                      value={line.itemId}
                      onValueChange={(itemId) => change(line.key, { itemId, amount: { ...line.amount, small: ["kg", "litre"].includes(byId.get(itemId)?.unit ?? "") } })}
                      options={items.map((x) => ({ value: x.id, label: x.name }))}
                    />
                    <Button type="button" variant="ghost" size="icon" aria-label={t("Remove")} onClick={() => setLines((list) => list.filter((x) => x.key !== line.key))}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {item ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <AmountInput id={`use-${line.key}`} label={t("How much {name}", { name: item.name })} unit={item.unit} value={line.amount} onChange={(amount) => change(line.key, { amount })} />
                      {choices.length > 1 ? (
                        <AppSelect aria-label={t("Size")} value={line.choiceId} onValueChange={(choiceId) => change(line.key, { choiceId })} options={choices} />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <Button type="button" variant="outline" onClick={() => setLines((list) => [...list, { key: Math.max(-1, ...list.map((x) => x.key)) + 1, itemId: "", choiceId: "", amount: noAmount }])}>
              <Plus aria-hidden />
              {t("Add an ingredient")}
            </Button>
            <div className="text-sm text-muted-foreground">
              <CostText dish={dish} uses={read} items={byId} currency={currency} />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? t("Saving…") : t("Save recipe")}</Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">{t("Add your ingredients under Stock first.")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
