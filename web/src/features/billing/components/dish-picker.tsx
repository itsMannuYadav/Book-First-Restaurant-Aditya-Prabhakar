"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/features/billing/lib/format";
import type { EditorLine } from "@/features/billing/components/line-items-field";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord } from "@/types";

/** Short menus are quicker to scan than to search. */
const SEARCH_FROM = 9;

type Choice = { key: string; name: string; price: number };

/** Tap a dish to put it on the bill. Each portion size is its own tile. */
export function DishPicker({
  items,
  lines,
  currency,
  onPick,
}: {
  items: MenuItemRecord[];
  lines: EditorLine[];
  currency: string;
  onPick: (dish: { name: string; price: number }) => void;
}) {
  const [query, setQuery] = useState("");

  const choices = useMemo<Choice[]>(
    () =>
      items.flatMap((item) =>
        item.variants.length
          ? item.variants.map((variant, i) => ({
              key: `${item.id}:${i}`,
              name: `${item.name} (${variant.name})`,
              price: variant.price,
            }))
          : [{ key: item.id, name: item.name, price: item.price }],
      ),
    [items],
  );

  const needle = query.trim().toLowerCase();
  const shown = needle ? choices.filter((c) => c.name.toLowerCase().includes(needle)) : choices;

  const countOf = (choice: Choice) =>
    lines
      .filter((line) => line.name === choice.name && Number(line.unitPrice) === choice.price)
      .reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

  return (
    <div className="space-y-3">
      {choices.length >= SEARCH_FROM ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search your dishes")}
            aria-label={t("Search your dishes")}
            className="pl-10"
          />
        </div>
      ) : null}

      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t("No dish matches your search.")}</p>
      ) : (
        <ul className="-m-1 grid max-h-80 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3">
          {shown.map((choice) => {
            const count = countOf(choice);
            return (
              <li key={choice.key}>
                <button
                  type="button"
                  onClick={() => onPick({ name: choice.name, price: choice.price })}
                  className={cn(
                    "flex size-full min-h-16 flex-col justify-between gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                    count > 0 ? "border-brand bg-brand-tint" : "border-border hover:border-foreground/30 hover:bg-muted",
                  )}
                >
                  <span className="line-clamp-2 text-sm leading-snug font-semibold break-words text-foreground">
                    {choice.name}
                  </span>
                  <span className="flex w-full items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                    {formatMoney(currency, choice.price)}
                    {count > 0 ? <span className="font-semibold text-brand-ink">× {count}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
