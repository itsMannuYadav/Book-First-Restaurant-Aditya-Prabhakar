"use client";

import { useEffect, useState } from "react";
import type { GuestTableBill } from "@/types";

const OPEN_MS = 8_000;

/**
 * The table's bill, checked again while the guest looks at it. `version`
 * changes when their order does. null: this place doesn't bill its tables here.
 */
export function useTableBill(input: { orderId: string; accessToken: string; on: boolean; watching: boolean; version: string }): GuestTableBill | null {
  const { orderId, accessToken, on, watching, version } = input;
  const [bill, setBill] = useState<GuestTableBill | null>(null);
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/bill?token=${encodeURIComponent(accessToken)}`);
        const data = res.ok ? ((await res.json()) as { bill?: GuestTableBill }) : null;
        if (!stopped && data?.bill) setBill(data.bill);
      } catch {
        // The last answer stays.
      }
    };
    void load();
    const timer = watching ? window.setInterval(() => void load(), OPEN_MS) : undefined;
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [orderId, accessToken, on, watching, version]);
  return bill;
}
