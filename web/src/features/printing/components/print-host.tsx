"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Receipt } from "@/features/billing/components/receipt";
import { CashSlip } from "@/features/cash/components/cash-slip";
import { KotSlip } from "@/features/orders/components/kot-slip";
import { TestSlip } from "@/features/printing/components/test-slip";
import { donePageSlip, printerSetup, usePageSlip } from "@/features/printing/lib/printer";
import { ReportSlip } from "@/features/reports/components/report-slip";
import { PAPER_KEY } from "@/constants/billing";

/**
 * Prints slips from the page itself with the browser's own printing. Unlike the
 * print pages it asks the server for nothing, so it works without internet.
 */
export function PrintHost() {
  const next = usePageSlip();
  const key = next?.key;
  useEffect(() => {
    if (!key) return;
    const finish = () => donePageSlip(key);
    window.addEventListener("afterprint", finish);
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, [key]);

  if (!next) return null;
  const { slip, restaurant } = next;
  const { mode, paper } = printerSetup();
  const narrow = mode === "window" ? "bill" in slip && window.localStorage.getItem(PAPER_KEY) === "58" : paper === "58";
  return createPortal(
    <div id="print-slip">
      <style>{`
        #print-slip { display: none; }
        @media print {
          @page { size: ${narrow ? "58mm auto" : "80mm auto"}; margin: ${narrow ? "2mm" : "3mm"}; }
          html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
          body > *:not(#print-slip) { display: none !important; }
          #print-slip { display: block; }
        }
      `}</style>
      {"bill" in slip ? (
        <Receipt bill={slip.bill} reviewUrl={restaurant.googleReviewUrl} />
      ) : "order" in slip ? (
        <KotSlip order={slip.order} station={slip.station} restaurantName={restaurant.name} />
      ) : slip.kind === "report" ? (
        <ReportSlip report={slip.report} days={slip.days} restaurant={restaurant} />
      ) : slip.kind === "cash" ? (
        <CashSlip count={slip.count} restaurant={restaurant} />
      ) : (
        <TestSlip restaurant={restaurant} />
      )}
    </div>,
    document.body,
  );
}
