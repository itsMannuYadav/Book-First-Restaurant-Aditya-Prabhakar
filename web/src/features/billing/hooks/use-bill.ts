"use client";

import { useCallback, useEffect, useState } from "react";
import { getBill } from "@/lib/supabase/bills";
import { getErrorMessage } from "@/lib/supabase/errors";
import { useRetry } from "@/lib/hooks/use-retry";
import type { Bill } from "@/types";

export function useBill(billId: string) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await getBill(billId);
      setBill(next);
      setError(next ? null : "This bill was not found.");
      setFailed(false);
    } catch (err) {
      setError(getErrorMessage(err));
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [billId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch bill on mount
    void refresh();
  }, [refresh]);

  useRetry(failed, refresh);

  return { bill, loading, error, refresh, setBill };
}
