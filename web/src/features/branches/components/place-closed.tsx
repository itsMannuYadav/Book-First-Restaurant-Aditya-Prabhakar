"use client";

import Link from "next/link";
import { Store } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { ADD_ONS, formatRupees, placesAllowed } from "@/constants/plan";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { t } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/** True for a restaurant beyond the ones on the plan. The first ones opened stay; place_open() in the database counts the same way. */
export function usePlaceClosed(restaurant: Restaurant | null, branches: Restaurant[]): boolean {
  const { staff, isAdmin, loading, profile, modules } = useAuth();
  if (!restaurant || staff || isAdmin || loading || !profile) return false;
  return branches.findIndex((branch) => branch.id === restaurant.id) >= placesAllowed(modules, profile.addOns);
}

/** Says why no orders come in here, and how to open it again. */
export function PlaceClosed({ restaurant, branches }: { restaurant: Restaurant; branches: Restaurant[] }) {
  if (!usePlaceClosed(restaurant, branches)) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <Store className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 basis-60">
        <b className="block">{t("This restaurant isn’t on your plan")}</b>
        {t("Guests still see its menu, but it can’t take orders. Nothing was deleted.")}
      </p>
      <Link href={`${ROUTES.plan}?add=branches`} className={buttonVariants({ variant: "outline" })}>
        {t("Add for {price}/month", { price: formatRupees(ADD_ONS.branches.monthly) })}
      </Link>
    </section>
  );
}
