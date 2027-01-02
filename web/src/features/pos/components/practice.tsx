"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/constants/routes";
import { useLocalPos } from "@/features/demo/local-pos";
import { sampleCategories, sampleItems } from "@/features/demo/sample";
import { PosScreen } from "@/features/pos/components/pos-screen";
import { PRACTICE_STEPS, PRACTISED_KEY, practiceStep } from "@/features/pos/lib/practice";
import { buildTabs } from "@/features/pos/lib/tabs";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { listCategories } from "@/lib/supabase/categories";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { t } from "@/lib/i18n/owner";
import type { Category, MenuItemRecord, Restaurant } from "@/types";
import { useRetry } from "@/lib/hooks/use-retry";

type Menu = { menu: MenuItemRecord[]; categories: Category[] };

/** The real tables and dishes, with orders and bills that go nowhere. */
export function Practice() {
  const { restaurant } = useOwnerRestaurant();
  const id = restaurant?.id;
  const [loaded, setLoaded] = useState<Menu | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const pathname = usePathname();
  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [menu, categories] = await Promise.all([listMenuItems(id), listCategories(id)]);
      // Nothing to order yet: borrow the sample café's dishes.
      setLoaded(menu.some((item) => item.isAvailable) ? { menu, categories } : { menu: sampleItems, categories: sampleCategories });
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
  }, [load]);
  useRetry(error !== "", load);

  if (error) return <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>;
  if (!restaurant || !loaded) return <Skeleton className="h-80 rounded-2xl" />;
  return (
    <PracticeRound
      key={`${restaurant.id}:${round}`}
      restaurant={restaurant}
      {...loaded}
      onAgain={() => {
        window.history.replaceState(null, "", pathname);
        setRound(round + 1);
      }}
    />
  );
}

function PracticeRound({ restaurant: real, menu, categories, onAgain }: Menu & { restaurant: Restaurant; onAgain: () => void }) {
  const restaurant = useMemo<Restaurant>(
    () =>
      real.tables.some((table) => table.isActive)
        ? real
        : { ...real, tables: [1, 2, 3, 4].map((n) => ({ id: `practice-${n}`, label: `${t("Table")} ${n}`, isActive: true })) },
    [real],
  );
  const pos = useLocalPos({ restaurant, categories, menu, billLabel: "PRACTICE" });
  const open = useSearchParams().get("open");
  const { tables, counter } = buildTabs({ tables: restaurant.tables, orders: pos.orders, bills: pos.bills, billsTables: true, now: 0 });
  const step = practiceStep({ open, tabs: [...tables, ...counter], bills: pos.bills });
  const done = step > PRACTICE_STEPS;
  useEffect(() => {
    if (done) window.localStorage.setItem(PRACTISED_KEY, "yes");
  }, [done]);

  const text = {
    1: t("Guests just sat down. Tap their table."),
    2: t("Tap what they want, then “Send to kitchen”."),
    3: t("They have eaten. Open their table, tap “Bill and payment” and choose how they pay."),
    4: t("The bill is made. Open the table and take the payment."),
    5: t("That’s all there is to it. The table is free again, and with real guests the sale is in your reports."),
  }[step];

  return (
    <div className="space-y-6">
      <section aria-label={t("Practice")} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border-2 border-dashed border-brand bg-brand-tint p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-foreground" aria-hidden>
          {done ? <Check className="size-5" /> : step}
        </span>
        <div className="min-w-52 flex-1" aria-live="polite">
          <p className="font-semibold">{text}</p>
          <p className="text-sm text-muted-foreground">{t("This is practice. Nothing here is saved, and the kitchen sees nothing.")}</p>
        </div>
        <div className="flex gap-2">
          {done ? <Button variant="outline" onClick={onAgain}>{t("Practise again")}</Button> : null}
          <Link href={ROUTES.tables} className={buttonVariants({ variant: done ? "default" : "outline" })}>
            {done ? t("Take a real order") : t("Stop practising")}
          </Link>
        </div>
      </section>
      <PosScreen pos={pos} />
    </div>
  );
}
