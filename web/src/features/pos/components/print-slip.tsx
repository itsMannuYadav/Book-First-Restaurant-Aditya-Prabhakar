"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Receipt } from "@/features/billing/components/receipt";
import { KotSlip } from "@/features/orders/components/kot-slip";
import { PAPER_KEY } from "@/constants/billing";
import type { Bill, OwnerOrderView, Restaurant } from "@/types";

export type Slip = { bill: Bill } | { order: OwnerOrderView };

/**
 * Prints a bill or kitchen ticket from the page itself. Unlike the print pages
 * it asks the server for nothing, so it works without internet.
 */
export function PrintSlip({ slip, restaurant, onDone }: { slip: Slip; restaurant: Restaurant; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const finish = () => done.current();
    window.addEventListener("afterprint", finish);
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, [slip]);

  const narrow = "bill" in slip && window.localStorage.getItem(PAPER_KEY) === "58";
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
      ) : (
        <KotSlip order={slip.order} restaurantName={restaurant.name} />
      )}
    </div>,
    document.body,
  );
}
