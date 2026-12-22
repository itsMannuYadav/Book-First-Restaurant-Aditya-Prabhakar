"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { money } from "@/features/pos/lib/pos";
import { addDays, istDay } from "@/features/reports/lib/days";
import { amountText, lossRows, type StockItem, type StockTotals } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { stockTotals } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const RANGES = [7, 30] as const;

/** Where the money went: bought, sold, thrown away, missing. */
export function Losses({ restaurantId, items, currency }: { restaurantId: string; items: StockItem[]; currency: string }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [loaded, setLoaded] = useState<{ days: number; totals: StockTotals[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    const today = istDay(new Date());
    stockTotals(restaurantId, addDays(today, 1 - days), today)
      .then((totals) => {
        if (stale) return;
        setLoaded({ days, totals });
        setError("");
      })
      .catch((err) => !stale && setError(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [restaurantId, days, items]);

  const rows = loaded?.days === days ? lossRows(items, loaded.totals) : null;
  const sum = (key: "boughtValue" | "soldValue" | "wastedValue" | "missingValue") => (rows ?? []).reduce((total, row) => total + row.totals[key], 0);
  const m = (n: number) => money(currency, Math.round(n));
  const noPrice = (rows ?? []).filter((row) => !row.item.cost).map((row) => row.item.name);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {RANGES.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={days === n}
            onClick={() => setDays(n)}
            className={cn(
              "h-11 rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              days === n ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
            )}
          >
            {t("Last {n} days", { n })}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
      ) : !rows ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {([
              ["Bought", sum("boughtValue"), false],
              ["Used in dishes sold", sum("soldValue"), false],
              ["Thrown away", sum("wastedValue"), false],
              ["Missing", Math.max(sum("missingValue"), 0), true],
            ] as const).map(([label, value, bad]) => (
              <div key={label} className="rounded-2xl border border-border bg-card p-4">
                <dt className="text-sm text-muted-foreground">{t(label)}</dt>
                <dd className={cn("font-heading text-2xl font-bold tabular-nums", bad && value > 0 && "text-destructive")}>{m(value)}</dd>
              </div>
            ))}
          </dl>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {rows.map(({ item, totals }) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-medium break-words">{item.name}</span>
                  {totals.missing > 0 ? (
                    <span className="font-semibold text-destructive tabular-nums">
                      {t("Missing")}: {amountText(totals.missing, item.unit)}{totals.missingValue > 0 ? ` · ${m(totals.missingValue)}` : ""}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {[["Bought", totals.bought], ["Sold", totals.sold], ["Thrown away", totals.wasted]]
                    .filter(([, n]) => n)
                    .map(([label, n]) => `${t(String(label))}: ${amountText(Number(n), item.unit)}`)
                    .join(" · ") || t("Nothing moved")}
                </p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            {t("Missing is what a count could not find: big helpings, spills, dishes not entered, bills typed by hand, or theft. It is only as right as your recipes.")}
            {noPrice.length ? ` ${t("No buying price yet, so not in the money above: {names}.", { names: noPrice.join(", ") })}` : ""}
          </p>
        </>
      )}
    </div>
  );
}
