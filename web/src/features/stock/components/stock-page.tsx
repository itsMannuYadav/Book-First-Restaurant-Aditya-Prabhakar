"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Boxes, ClipboardCheck, Plus, Soup } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ExtraHint } from "@/features/plan/components/locked-extra";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { AddItemDialog, type AddKind } from "@/features/stock/components/add-item-dialog";
import { CountAll } from "@/features/stock/components/count-all";
import { ItemDialog } from "@/features/stock/components/item-dialog";
import { Losses } from "@/features/stock/components/losses";
import { Recipes } from "@/features/stock/components/recipes";
import { amountText, byNeed, stockState, type StockItem, type StockUse } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { listStockItems, listStockUses, stockNotSetUp } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { MenuItemRecord } from "@/types";
import { useRetry } from "@/lib/hooks/use-retry";

type Loaded = { items: StockItem[]; uses: StockUse[]; dishes: MenuItemRecord[] };
type View = "stock" | "recipes" | "losses";
const VIEWS: Array<[View, string]> = [["stock", "Stock"], ["recipes", "Recipes"], ["losses", "Losses"]];

export function StockPage() {
  const { restaurant } = useOwnerRestaurant();
  const { hasModule } = useAuth();
  const recipes = hasModule("recipes");
  const restaurantId = restaurant?.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("stock");
  const [adding, setAdding] = useState<AddKind | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [counting, setCounting] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    try {
      const [items, uses, dishes] = await Promise.all([listStockItems(restaurantId), listStockUses(restaurantId), listMenuItems(restaurantId)]);
      setLoaded({ items, uses, dishes });
      setError("");
    } catch (err) {
      setError(stockNotSetUp(err) ? t("Stock isn’t switched on yet. Run 20261228000000_stock.sql in Supabase first, then refresh.") : getErrorMessage(err));
    }
  }, [restaurantId]);
  useRetry(!loaded && error !== "", load);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
    // Orders move the numbers while this page is open.
    const timer = window.setInterval(() => !document.hidden && void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const sorted = useMemo(() => [...(loaded?.items ?? [])].sort(byNeed), [loaded]);
  const counted = useMemo(() => {
    const stops = new Set(loaded?.items.filter((item) => item.stopsSale).map((item) => item.id));
    return new Set(loaded?.uses.filter((use) => stops.has(use.itemId)).map((use) => use.dishId));
  }, [loaded]);
  const open = loaded?.items.find((item) => item.id === openId);

  const addButtons = (
    <div className="flex flex-wrap justify-center gap-2">
      <Button size="lg" onClick={() => setAdding("dish")}>
        <Soup className="size-4" aria-hidden />
        {t("Count a dish")}
      </Button>
      {recipes ? (
        <Button size="lg" variant="outline" onClick={() => setAdding("ingredient")}>
          <Plus className="size-4" aria-hidden />
          {t("Add an ingredient")}
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("Stock")} description={t("What you have, what is running low, and what went missing.")} />
      {error ? <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {!loaded || !restaurant ? (
        error ? null : <Skeleton className="h-64 rounded-2xl" />
      ) : !loaded.items.length ? (
        <EmptyState
          icon={Boxes}
          title={t("Start with one thing")}
          description={!recipes ? t("Count a dish you make a fixed number of, like 40 plates of biryani: it goes to sold out by itself.") : t("Count a dish you make a fixed number of, like 40 plates of biryani: it goes to sold out by itself. Or add an ingredient that costs you most, like chicken or paneer.")}
          action={addButtons}
        />
      ) : counting ? (
        <CountAll items={loaded.items} currency={restaurant.currency} onChanged={load} onDone={() => setCounting(false)} />
      ) : (
        <>
          {recipes ? <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="group" aria-label={t("Stock")}>
            {VIEWS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={cn(
                  "min-h-10 rounded-lg px-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  view === key ? "bg-card shadow-sm" : "text-muted-foreground",
                )}
              >
                {t(label)}
              </button>
            ))}
          </div> : null}
          {recipes && view === "recipes" ? (
            <Recipes dishes={loaded.dishes} items={loaded.items} uses={loaded.uses} currency={restaurant.currency} onChanged={load} />
          ) : recipes && view === "losses" ? (
            <Losses restaurantId={restaurant.id} items={loaded.items} currency={restaurant.currency} />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {addButtons}
                <Button size="lg" variant="outline" onClick={() => setCounting(true)}>
                  <ClipboardCheck className="size-4" aria-hidden />
                  {t("Count everything")}
                </Button>
              </div>
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {sorted.map((item) => {
                  const state = stockState(item);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(item.id)}
                        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
                      >
                        <span className="min-w-0 flex-1 font-medium break-words">{item.name}</span>
                        {state !== "ok" ? (
                          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", state === "out" ? "bg-destructive/10 text-destructive" : "bg-amber-100 text-amber-900")}>
                            {state === "out" ? t("Finished") : t("Low")}
                          </span>
                        ) : null}
                        <span className="shrink-0 font-semibold tabular-nums">{amountText(item.quantity, item.unit)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {loaded && !counting ? <ExtraHint addOn="recipes" /> : null}
      {adding && loaded && restaurant ? (
        <AddItemDialog
          key={adding}
          kind={adding}
          restaurantId={restaurant.id}
          currency={restaurant.currency}
          items={loaded.items}
          dishes={loaded.dishes}
          countedDishes={counted}
          onClose={() => setAdding(null)}
          onAdded={load}
        />
      ) : null}
      {open && loaded && restaurant ? (
        <ItemDialog
          key={open.id}
          item={open}
          currency={restaurant.currency}
          usedIn={[...new Set(loaded.uses.filter((use) => use.itemId === open.id).map((use) => loaded.dishes.find((d) => d.id === use.dishId)?.name ?? ""))].filter(Boolean)}
          onClose={() => setOpenId(null)}
          onChanged={load}
        />
      ) : null}
    </div>
  );
}
