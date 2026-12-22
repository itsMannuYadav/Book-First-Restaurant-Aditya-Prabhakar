"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { gapText, timeText } from "@/features/cash/components/count-details";
import { gap, type CashState } from "@/features/cash/lib/cash";
import { loadCash } from "@/lib/supabase/cash";
import { t } from "@/lib/i18n/owner";

const DAY_MS = 86_400_000;

/** Money that didn't add up in the last two days, or a drawer nobody closed. */
function alertText(state: CashState, currency: string, now: number): string {
  if (state.open && now - Date.parse(state.open.openedAt) > DAY_MS) return t("Nobody has closed the cash count since {time}.", { time: timeText(state.open.openedAt) });
  const last = state.days[0];
  if (!last || !gap(last) || now - Date.parse(last.closedAt) > 2 * DAY_MS) return "";
  return `${gapText(last, currency)} · ${timeText(last.closedAt)}`;
}

/** On the owner's first page. Nothing when the cash adds up. */
export function CashAlert({ restaurantId, currency }: { restaurantId: string; currency: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let stale = false;
    loadCash(restaurantId)
      .then((state) => !stale && setText(alertText(state, currency, Date.now())))
      .catch(() => {
        // The Cash page explains itself; the dashboard doesn't need to.
      });
    return () => {
      stale = true;
    };
  }, [restaurantId, currency]);
  if (!text) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <Wallet className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 basis-52 text-sm">
        <span className="block font-semibold">{t("Cash count")}</span>
        {text}
      </p>
      <Link href={ROUTES.cash} className={buttonVariants({ variant: "outline" })}>{t("Look at it")}</Link>
    </section>
  );
}
