"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportSlip, daysText } from "@/features/reports/components/report-slip";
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
  const { restaurant } = useOwnerRestaurant(params.get("branch"));
  const { data, error } = useReport(restaurant?.id, from, to);
  const ready = Boolean(data);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (error) return <p className="p-8 text-sm text-destructive">{error}</p>;
  if (!data || !restaurant) return <p className="p-8 text-sm">Loading…</p>;
  return (
    <div className="min-h-screen bg-muted py-8 print:bg-white print:p-0">
      <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } }`}</style>
      <div className="mx-auto mb-4 flex w-[74mm] justify-end print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          <Printer aria-hidden />
          Print
        </Button>
      </div>
      <div className="mx-auto w-[74mm] bg-white p-3 shadow-sm print:w-full print:p-0 print:shadow-none">
        <ReportSlip report={data.report} days={daysText(from, to)} restaurant={restaurant} />
      </div>
    </div>
  );
}
