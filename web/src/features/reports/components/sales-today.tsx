"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { money } from "@/features/pos/lib/pos";
import { addDays, istDay } from "@/features/reports/lib/days";
import { buildReport, type SalesReport } from "@/features/reports/lib/report";
import { channelName } from "@/lib/channels/names";
import { loadReportRows } from "@/lib/supabase/reports";
import { t } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/** The first thing an owner wants to know: how much came in today. */
export function SalesToday({ restaurant }: { restaurant: Restaurant }) {
  const [report, setReport] = useState<{ today: SalesReport; yesterday: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const day = istDay(new Date());
    loadReportRows(restaurant.id, addDays(day, -1), day)
      .then(({ bills, closed, appOrders }) => {
        if (cancelled) return;
        const on = (d: string) => bills.filter((b) => istDay(b.paidAt || b.finalizedAt || b.createdAt) === d);
        setReport({
          today: buildReport(on(day), closed.filter((o) => o.closedAt && istDay(o.closedAt) === day), [], appOrders.filter((o) => istDay(o.createdAt) === day)),
          yesterday: buildReport(on(addDays(day, -1)), []).sales,
        });
      })
      .catch(() => {
        // The Reports page shows what went wrong; the dashboard just leaves this out.
      });
    return () => {
      cancelled = true;
    };
  }, [restaurant.id]);
  if (!report) return null;

  const { today, yesterday } = report;
  const m = (n: number) => money(restaurant.currency, n);
  const facts = [
    [t("Bills"), String(today.bills)],
    [t("Average bill"), m(today.average)],
    [t("Not paid yet"), m(today.unpaid.amount)],
    ...today.apps.map((app) => [channelName(app.channel), m(app.amount)]),
  ];
  return (
    <section aria-labelledby="sales-today" className="flex flex-wrap items-end gap-x-10 gap-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 id="sales-today" className="text-sm text-muted-foreground">{t("Sales today")}</h2>
        <p className="font-heading text-4xl font-bold tabular-nums">{m(today.sales)}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("Yesterday, whole day: {amount}", { amount: m(yesterday) })}</p>
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={ROUTES.reports} className="ml-auto inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-brand-ink underline-offset-4 hover:underline">
        {t("Full report")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
