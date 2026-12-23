"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { PRACTISED_KEY } from "@/features/pos/lib/practice";
import { hasAnyBill } from "@/lib/supabase/bills";
import { t } from "@/lib/i18n/owner";

/** For an owner who has never made a bill: try one before a guest is waiting. */
export function FirstBill({ restaurantId }: { restaurantId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (window.localStorage.getItem(PRACTISED_KEY)) return;
    let stale = false;
    hasAnyBill(restaurantId)
      .then((any) => !stale && setShow(!any))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [restaurantId]);
  if (!show) return null;
  return (
    <aside className="flex flex-wrap items-center gap-3 rounded-2xl bg-brand-tint p-4 sm:p-5">
      <div className="min-w-52 flex-1">
        <h2 className="font-semibold">{t("Make your first bill")}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("Practise once with your own dishes: order, bill, payment. It takes a minute and nothing is saved.")}</p>
      </div>
      <Link href={ROUTES.practice} className={buttonVariants({ size: "lg" })}>
        {t("Try it")}
        <ArrowRight aria-hidden />
      </Link>
    </aside>
  );
}
