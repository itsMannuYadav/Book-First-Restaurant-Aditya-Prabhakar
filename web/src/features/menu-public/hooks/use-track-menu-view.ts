"use client";

import { useEffect } from "react";
import { sendMenuEvent } from "@/features/menu-public/lib/menu-events";

/** Report one view per guest per restaurant per day. */
export function useTrackMenuView(restaurantId: string | undefined, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !restaurantId) return;
    sendMenuEvent(restaurantId, "view");
  }, [restaurantId, enabled]);
}
