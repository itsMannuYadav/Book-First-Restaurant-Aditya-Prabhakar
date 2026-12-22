"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Boxes } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { amountText, byNeed, stockState, type StockItem } from "@/features/stock/lib/stock";
import { listStockItems } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";

const SHOWN = 5;

/** What to buy, on the first page the owner opens. Nothing when nothing is low. */
export function StockLow({ restaurantId }: { restaurantId: string }) {
  const [low, setLow] = useState<StockItem[]>([]);
  useEffect(() => {
    let stale = false;
    listStockItems(restaurantId)
      .then((items) => !stale && setLow(items.filter((item) => stockState(item) !== "ok").sort(byNeed)))
      .catch(() => {
        // The Stock page explains itself; the dashboard doesn't need to.
      });
    return () => {
      stale = true;
    };
  }, [restaurantId]);
  if (!low.length) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <Boxes className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 basis-52 text-sm">
        <span className="block font-semibold">{t("Running low")}</span>
        {low.slice(0, SHOWN).map((item) => `${item.name} (${item.quantity > 0 ? amountText(item.quantity, item.unit) : t("Finished")})`).join(", ")}
        {low.length > SHOWN ? ` ${t("and {n} more", { n: low.length - SHOWN })}` : ""}
      </p>
      <Link href={ROUTES.stock} className={buttonVariants({ variant: "outline" })}>{t("Open Stock")}</Link>
    </section>
  );
}
