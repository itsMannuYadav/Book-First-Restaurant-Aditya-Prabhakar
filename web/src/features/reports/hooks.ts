"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { buildReport, type SalesReport } from "@/features/reports/lib/report";
import { useRetry } from "@/lib/hooks/use-retry";
import { getErrorMessage } from "@/lib/supabase/errors";
import { loadReportRows } from "@/lib/supabase/reports";
import type { Bill, MoneyLogEntry, OwnerOrderView } from "@/types";

type Loaded = { key: string; report: SalesReport; bills: Bill[]; appOrders: OwnerOrderView[]; log: MoneyLogEntry[]; paidBack: (CreditPaid & { id: string })[] };

export function useReport(restaurantId: string | undefined, from: string, to: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${restaurantId}:${from}:${to}`;
  const latest = useRef(key);
  const load = useCallback(async () => {
    if (!restaurantId) return;
    latest.current = key;
    try {
      const { bills, closed, cancelled, appOrders, served, log, paidBack } = await loadReportRows(restaurantId, from, to);
      if (latest.current !== key) return;
      setLoaded({ key, report: buildReport(bills, closed, cancelled, appOrders, served, paidBack), bills, appOrders, log, paidBack });
      setError(null);
    } catch (err) {
      if (latest.current === key) setError(getErrorMessage(err));
    }
  }, [restaurantId, from, to, key]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
  }, [load]);
  useRetry(error !== null, load);
  // Never show one range's numbers under another range's dates.
  return { data: loaded?.key === key ? loaded : null, error };
}
