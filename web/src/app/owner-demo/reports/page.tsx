"use client";

import { PageHeader } from "@/components/shared/page-header";
import { useDemo } from "@/features/demo/demo-provider";
import { ReportView } from "@/features/reports/components/report-view";
import { addDays, istDay } from "@/features/reports/lib/days";
import { buildReport } from "@/features/reports/lib/report";
import { t } from "@/lib/i18n/owner";

export default function DemoReportsPage() {
  const { orders, bills, restaurant } = useDemo();
  const today = istDay(new Date());
  const appOrders = orders.filter((o) => o.channel);
  return (
    <div className="space-y-6">
      <PageHeader title={t("Reports")} description={t("What you sold, how guests paid, and what to check at closing.")} />
      <ReportView
        report={buildReport(bills, orders.filter((o) => o.closedBy && !o.billId), orders.filter((o) => o.status === "cancelled"), appOrders, orders.filter((o) => !o.channel && o.status !== "pending" && o.status !== "cancelled"))}
        bills={bills}
        appOrders={appOrders}
        currency={restaurant.currency}
        from={addDays(today, -1)}
        to={today}
      />
    </div>
  );
}
