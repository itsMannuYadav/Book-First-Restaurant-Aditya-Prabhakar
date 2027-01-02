"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ExtraHint } from "@/features/plan/components/locked-extra";
import { ServiceReport } from "@/features/feedback/components/service-report";
import { BranchSales } from "@/features/branches/components/branch-sales";
import { ReportView } from "@/features/reports/components/report-view";
import { ReportEmail } from "@/features/reports/components/report-email";
import { useReport } from "@/features/reports/hooks";
import { addDays, istDay } from "@/features/reports/lib/days";
import { branchLabel } from "@/features/restaurant/lib/branch";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

export default function ReportsPage() {
  const { restaurant, branches } = useOwnerRestaurant();
  const { hasModule } = useAuth();
  /** Billing alone: today and whole months, for the accountant. */
  const full = hasModule("reports");
  const [today] = useState(() => istDay(new Date()));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const { data, error } = useReport(restaurant?.id, from, to);

  const monthStart = `${today.slice(0, 8)}01`;
  const lastMonthEnd = addDays(monthStart, -1);
  const ranges = [
    { label: t("Today"), from: today, to: today },
    ...(full
      ? [
          { label: t("Yesterday"), from: addDays(today, -1), to: addDays(today, -1) },
          { label: t("Last 7 days"), from: addDays(today, -6), to: today },
        ]
      : []),
    { label: t("This month"), from: monthStart, to: today },
    { label: t("Last month"), from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("Reports")} description={t("What you sold, how guests paid, and what to check at closing.")} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {ranges.map((range) => {
            const active = range.from === from && range.to === to;
            return (
              <button
                key={range.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFrom(range.from);
                  setTo(range.to);
                }}
                className={cn(
                  "h-11 rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  active ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
                )}
              >
                {range.label}
              </button>
            );
          })}
        </div>
        {full ? <div className="flex gap-2">
          <div>
            <Label htmlFor="report-from" className="mb-1 text-xs">{t("From")}</Label>
            <Input id="report-from" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="report-to" className="mb-1 text-xs">{t("To")}</Label>
            <Input id="report-to" type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </div>
        </div> : null}
      </div>
      {restaurant && hasModule("branches") ? <BranchSales excel branches={branches} openId={restaurant.id} from={from} to={to} /> : null}
      {restaurant && branches.length > 1 ? <h2 className="font-heading text-xl font-semibold">{branchLabel(restaurant, branches)}</h2> : null}
      {error ? (
        <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p>
      ) : data && restaurant ? (
        <ReportView
          report={data.report}
          full={full}
          bills={data.bills}
          appOrders={data.appOrders}
          log={data.log}
          paidBack={data.paidBack}
          currency={restaurant.currency}
          restaurant={restaurant}
          from={from}
          to={to}
          printHref={`${ROUTES.reportPrint}?branch=${restaurant.id}&from=${from}&to=${to}`}
        />
      ) : (
        <div className="space-y-6">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      )}
      {restaurant && full ? <ServiceReport key={`${restaurant.id}:${from}:${to}`} restaurantId={restaurant.id} currency={restaurant.currency} from={from} to={to} /> : null}
      {restaurant && full ? <ReportEmail key={restaurant.id} restaurantId={restaurant.id} /> : null}
      <ExtraHint addOn="reports" />
    </div>
  );
}
