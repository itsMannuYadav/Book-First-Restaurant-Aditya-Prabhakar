"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { money } from "@/features/pos/lib/pos";
import { MAX_QTY_PER_LINE } from "@/constants/orders";
import { describeChoices, hasChoices, lineKey, startingPrice, unitPrice } from "@/lib/menu/choices";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { Category, MenuItemChoice, MenuItemRecord } from "@/types";

export type CartLine = {
  key: string;
  id: string;
  variantId?: string;
  addonIds: string[];
  name: string;
  detail?: string;
  price: number;
  quantity: number;
};

export function addToCart(cart: CartLine[], item: MenuItemRecord, variant?: MenuItemChoice, addons: MenuItemChoice[] = []): CartLine[] {
  const addonIds = addons.map((a) => a.id);
  const key = lineKey(item.id, variant?.id, addonIds);
  if (cart.some((line) => line.key === key)) return changeQuantity(cart, key, 1);
  return [
    ...cart,
    {
      key,
      id: item.id,
      ...(variant ? { variantId: variant.id } : {}),
      addonIds,
      name: item.name,
      detail: describeChoices(variant, addons),
      price: unitPrice(item, variant, addons),
      quantity: 1,
    },
  ];
}

export function changeQuantity(cart: CartLine[], key: string, by: number): CartLine[] {
  return cart
    .map((line) => (line.key === key ? { ...line, quantity: Math.min(MAX_QTY_PER_LINE, line.quantity + by) } : line))
    .filter((line) => line.quantity > 0);
}

/** The green / red mark every Indian menu carries. */
function DietMark({ tags }: { tags: string[] }) {
  const meat = tags.includes("non-veg");
  if (!meat && !tags.includes("veg") && !tags.includes("vegan")) return null;
  return (
    <span className={cn("mt-1 grid size-3 shrink-0 place-items-center border", meat ? "border-red-700" : "border-green-700")}>
      <span className={cn("size-1.5 rounded-full", meat ? "bg-red-700" : "bg-green-700")} />
      <span className="sr-only">{meat ? t("Non-veg") : t("Veg")}</span>
    </span>
  );
}

/** The menu as big buttons: tap a dish to add it, tap again for one more. */
export function OrderPad({
  items,
  left,
  categories,
  currency,
  cart,
  onChange,
}: {
  items: MenuItemRecord[];
  left?: ReadonlyMap<string, number>;
  categories: Category[];
  currency: string;
  cart: CartLine[];
  onChange: (cart: CartLine[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<MenuItemRecord | null>(null);

  const used = useMemo(() => new Set(items.map((item) => item.categoryId)), [items]);
  const needle = query.trim().toLowerCase();
  // Searching looks through the whole menu, whatever category is picked.
  const shown = items.filter((item) =>
    needle ? item.name.toLowerCase().includes(needle) : !category || item.categoryId === category,
  );
  const countOf = (id: string) => cart.reduce((sum, line) => (line.id === id ? sum + line.quantity : sum), 0);

  if (!items.length) {
    return (
      <p className="rounded-2xl border border-dashed border-input px-6 py-12 text-center text-sm text-muted-foreground">
        {t("Your menu is empty. Add dishes under Menu Items first.")}
      </p>
    );
  }

  const chip = (active: boolean) =>
    cn(
      "h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
      active ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
    );

  return (
    <div className="min-w-0 space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search your dishes")}
          aria-label={t("Search your dishes")}
          className="pl-10"
        />
      </div>
      {!needle ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] lg:flex-wrap" role="group" aria-label={t("Categories")}>
          <button type="button" aria-pressed={!category} onClick={() => setCategory(null)} className={chip(!category)}>
            {t("All")}
          </button>
          {categories
            .filter((c) => used.has(c.id))
            .map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={chip(category === c.id)}>
                {c.name}
              </button>
            ))}
        </div>
      ) : null}
      {shown.length ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {shown.map((item) => {
            const count = countOf(item.id);
            const portions = item.isAvailable ? left?.get(item.id) : undefined;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!item.isAvailable}
                  onClick={() => (hasChoices(item) ? setChoosing(item) : onChange(addToCart(cart, item)))}
                  className={cn(
                    "flex size-full min-h-20 flex-col justify-between gap-1.5 rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-55",
                    count ? "border-brand bg-brand-tint" : "border-border bg-card enabled:hover:border-foreground/30",
                  )}
                >
                  <span className="flex w-full items-start gap-1.5">
                    <DietMark tags={item.tags} />
                    <span className="line-clamp-2 min-w-0 text-sm leading-snug font-semibold break-words">{item.name}</span>
                  </span>
                  <span className="flex w-full items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                    {!item.isAvailable
                      ? t("Sold out")
                      : item.variants.length
                        ? t("from {price}", { price: money(currency, startingPrice(item)) })
                        : money(currency, item.price)}
                    {count ? (
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                        {count}
                      </span>
                    ) : null}
                  </span>
                  {portions !== undefined ? (
                    <span className={cn("text-xs font-semibold tabular-nums", count > portions ? "text-destructive" : "text-amber-800")}>
                      {t("{n} left", { n: portions })}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("No dish matches your search.")}</p>
      )}
      <ChoiceDialog
        key={choosing?.id}
        item={choosing}
        currency={currency}
        onClose={() => setChoosing(null)}
        onAdd={(variant, addons) => {
          if (choosing) onChange(addToCart(cart, choosing, variant, addons));
          setChoosing(null);
        }}
      />
    </div>
  );
}

function ChoiceDialog({
  item,
  currency,
  onClose,
  onAdd,
}: {
  item: MenuItemRecord | null;
  currency: string;
  onClose: () => void;
  onAdd: (variant: MenuItemChoice | undefined, addons: MenuItemChoice[]) => void;
}) {
  const [variant, setVariant] = useState<MenuItemChoice | undefined>(item?.variants[0]);
  const [addons, setAddons] = useState<MenuItemChoice[]>([]);
  if (!item) return null;
  const option = (active: boolean) =>
    cn(
      "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
      active ? "border-brand bg-brand-tint" : "border-border hover:bg-muted",
    );
  // Only sizes to choose from: one tap picks the size and adds it.
  const quick = !item.addons.length;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item.name}</DialogTitle>
        </DialogHeader>
        {item.variants.length ? (
          <div className="space-y-2" role="group" aria-label={t("Size")}>
            {item.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={quick ? undefined : variant?.id === v.id}
                onClick={() => (quick ? onAdd(v, []) : setVariant(v))}
                className={option(!quick && variant?.id === v.id)}
              >
                {v.name}
                <span className="tabular-nums">{money(currency, v.price)}</span>
              </button>
            ))}
          </div>
        ) : null}
        {item.addons.length ? (
          <div className="space-y-2" role="group" aria-label={t("Extras")}>
            <p className="text-sm font-semibold">{t("Extras")}</p>
            {item.addons.map((a) => {
              const on = addons.some((x) => x.id === a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAddons(on ? addons.filter((x) => x.id !== a.id) : [...addons, a])}
                  className={option(on)}
                >
                  {a.name}
                  <span className="tabular-nums">+{money(currency, a.price)}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        {!quick ? (
          <Button size="lg" onClick={() => onAdd(variant, addons)}>
            {t("Add {price}", { price: money(currency, unitPrice(item, variant, addons)) })}
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
