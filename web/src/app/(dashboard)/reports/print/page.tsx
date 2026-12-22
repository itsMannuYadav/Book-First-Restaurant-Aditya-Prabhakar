"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/features/pos/lib/pos";
import { MODE_LABEL, dayText } from "@/features/reports/components/report-view";
import { channelName } from "@/lib/channels/names";
import { useReport } from "@/features/reports/hooks";
import { istDay } from "@/features/reports/lib/days";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default function ReportPrintPage() {
  return (
    <Suspense>
      <Slip />
    </Suspense>
  );
}

/** Day-end slip for the counter's thermal printer, to keep with the cash. */
function Slip() {
  const params = useSearchParams();
  const pick = (key: string) => (DAY.test(params.get(key) ?? "") ? params.get(key)! : istDay(new Date()));
  const from = pick("from");
  const to = pick("to");
  const { restaurant } = useOwnerRestaurant();
  const { data, error } = useReport(restaurant?.id, from, to);
  const ready = Boolean(data);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (error) return <p className="p-8 text-sm text-destructive">{error}</p>;
  if (!data || !restaurant) return <p className="p-8 text-sm">Loading…</p>;
  const { report } = data;
  const m = (n: number) => money(restaurant.currency, n);
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-2 ${strong ? "font-bold" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
  return (
    <div className="min-h-screen bg-muted py-8 print:bg-white print:p-0">
      <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } }`}</style>
      <div className="mx-auto mb-4 flex w-[74mm] justify-end print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          <Printer aria-hidden />
          Print
        </Button>
      </div>
      <article className="mx-auto w-[74mm] space-y-2 bg-white p-3 font-mono text-[12px] leading-snug text-black shadow-sm print:w-full print:p-0 print:shadow-none">
        <header className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-base font-bold">{restaurant.name}</p>
          <p>DAY-END REPORT</p>
          <p>{from === to ? dayText(from) : `${dayText(from)} to ${dayText(to)}`}</p>
        </header>
        <div className="border-b border-dashed border-black pb-2">
          {row("SALES", m(report.sales), true)}
          {row("Bills", String(report.bills))}
          {row("Average bill", m(report.average))}
        </div>
        <div className="border-b border-dashed border-black pb-2">
          {(["cash", "upi", "card", "other"] as const).map((mode) => <div key={mode}>{row(MODE_LABEL[mode], m(report.byMode[mode]))}</div>)}
        </div>
        {report.apps.length ? (
          <div className="border-b border-dashed border-black pb-2">
            <p className="font-bold">APP ORDERS, NOT IN SALES</p>
            {report.apps.map((app) => <div key={app.channel}>{row(`${channelName(app.channel)} (${app.count})`, m(app.amount))}</div>)}
          </div>
        ) : null}
        <div className="border-b border-dashed border-black pb-2">
          {row("Discounts", m(report.discounts))}
          {row("CGST", m(report.cgst))}
          {row("SGST", m(report.sgst))}
        </div>
        <div className="border-b border-dashed border-black pb-2">
          {row(`Unpaid bills (${report.unpaid.count})`, m(report.unpaid.amount))}
          {row(`Voided (${report.voided.count})`, m(report.voided.amount))}
          {row(`Cancelled (${report.cancelled.count})`, m(report.cancelled.amount))}
          {row(`Closed, no bill (${report.unbilled.count})`, m(report.unbilled.amount))}
        </div>
        <div>
          <p className="font-bold">TOP DISHES</p>
          {report.dishes.slice(0, 10).map((d) => <div key={d.name}>{row(`${d.quantity} × ${d.name}`, m(d.amount))}</div>)}
        </div>
        <p className="pt-6">Signature: ________________</p>
      </article>
    </div>
  );
}
