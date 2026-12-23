"use client";

import { useEffect, useState } from "react";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { buildReport, type SalesReport } from "@/features/reports/lib/report";
import { getErrorMessage } from "@/lib/supabase/errors";
import { loadReportRows } from "@/lib/supabase/reports";
import type { Bill, MoneyLogEntry, OwnerOrderView } from "@/types";

type Loaded = { key: string; report: SalesReport; bills: Bill[]; appOrders: OwnerOrderView[]; log: MoneyLogEntry[]; paidBack: (CreditPaid & { id: string })[] };

export function useReport(restaurantId: string | undefined, from: string, to: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${restaurantId}:${from}:${to}`;
  useEffect(() => {
    if (!restaurantId) return;
    let stale = false;
    loadReportRows(restaurantId, from, to)
      .then(({ bills, closed, cancelled, appOrders, served, log, paidBack }) => {
        if (stale) return;
        setLoaded({ key, report: buildReport(bills, closed, cancelled, appOrders, served, paidBack), bills, appOrders, log, paidBack });
        setError(null);
      })
      .catch((err) => !stale && setError(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [restaurantId, from, to, key]);
  // Never show one range's numbers under another range's dates.
  return { data: loaded?.key === key ? loaded : null, error };
}
