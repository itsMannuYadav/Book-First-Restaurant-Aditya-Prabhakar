"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { branchLabel, openBranch } from "@/features/restaurant/lib/branch";
import { getErrorMessage } from "@/lib/supabase/errors";
import { listSkippedDishes, sellDishAgain } from "@/lib/supabase/menu-items";
import { t } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/** The main branch's name; its staff elsewhere only know that there is one. */
export function mainMenuName(restaurant: Restaurant, branches: Restaurant[]): string {
  const main = branches.find((b) => b.id === restaurant.menuFrom);
  return main ? branchLabel(main, branches) : t("the main branch");
}

export const followerNames = (restaurant: Restaurant, branches: Restaurant[]): string =>
  branches.filter((b) => b.menuFrom === restaurant.id).map((b) => branchLabel(b, branches)).join(", ");

/** Says, above the menu, whose menu this is and whom a change reaches. */
export function SharedMenuNote({ restaurant, branches, page, follows }: { restaurant: Restaurant; branches: Restaurant[]; page: string; follows: string }) {
  const { user } = useAuth();
  const followers = followerNames(restaurant, branches);
  if (!restaurant.menuFrom && !followers) return null;
  const main = branches.find((b) => b.id === restaurant.menuFrom);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-muted p-4">
      <Link2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <p className="min-w-0 flex-1 basis-56 text-sm">
        {restaurant.menuFrom
          ? follows
          : t("Changes here also reach {names}. Each branch keeps its own prices and sold out.", { names: followers })}
      </p>
      {main && user ? (
        <Button variant="outline" onClick={() => openBranch(user.uid, main.id, page)}>
          {t("Open the main menu")}
        </Button>
      ) : null}
    </div>
  );
}

/** Shared dishes this branch took off, each with a way back. */
export function SkippedDishes({ restaurantId, version, onBack }: { restaurantId: string; version: unknown; onBack: () => Promise<void> }) {
  const [dishes, setDishes] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    listSkippedDishes(restaurantId)
      .then((list) => active && setDishes(list))
      .catch((err) => active && toast.error(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [restaurantId, version]);
  if (!dishes.length) return null;

  async function back(id: string) {
    setBusy(id);
    try {
      await sellDishAgain(restaurantId, id);
      await onBack();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="skipped-dishes" className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
      <h2 id="skipped-dishes" className="px-4 py-3 font-heading text-lg font-semibold">{t("Not sold here")}</h2>
      <ul className="divide-y divide-border border-t border-border">
        {dishes.map((dish) => (
          <li key={dish.id} className="flex items-center gap-3 py-2 pr-3 pl-4">
            <span className="min-w-0 flex-1 text-sm font-medium break-words">{dish.name}</span>
            <Button variant="outline" disabled={busy !== null} aria-label={`${t("Sell here")}: ${dish.name}`} onClick={() => void back(dish.id)}>
              {t("Sell here")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
