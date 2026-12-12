"use client";

import { useEffect } from "react";
import { istDay } from "@/lib/insights/dates";

/**
 * Report one view per guest per restaurant per day. Fire-and-forget: never
 * blocks rendering and fails silently (private mode, blocked storage, offline).
 */
export function useTrackMenuView(restaurantId: string | undefined, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !restaurantId) return;
    const key = `df:view:${restaurantId}:${istDay()}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
    } catch {
      // Storage unavailable — still count, at worst a reload counts twice.
    }
    const body = JSON.stringify({ restaurantId });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(
        "/api/menu-views",
        new Blob([body], { type: "application/json" }),
      );
    if (!sent) {
      void fetch("/api/menu-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  }, [restaurantId, enabled]);
}
