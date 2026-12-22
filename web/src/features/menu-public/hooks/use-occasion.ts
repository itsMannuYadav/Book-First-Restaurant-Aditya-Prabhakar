"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  isOccasionId,
  istDate,
  occasionOn,
  seasonOn,
  type OccasionId,
  type OccasionPrefs,
  type SeasonId,
} from "@/lib/menu/occasions";

/** Re-check when the guest comes back to the tab, so midnight isn't missed. */
function subscribe(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const today = () => istDate();
const previewId = () => new URLSearchParams(window.location.search).get("occasion") ?? "";
const nothing = () => "";

/**
 * What the menu should wear today. Decided on the phone, not when the page
 * was built, so a cached page never shows last month's festival.
 * Owners preview a look with ?occasion=diwali.
 */
export function useOccasion(prefs: OccasionPrefs): {
  occasion: OccasionId | null;
  season: SeasonId | null;
} {
  const date = useSyncExternalStore(subscribe, today, nothing);
  const preview = useSyncExternalStore(subscribe, previewId, nothing);
  const { autoThemes, mutedOccasions, address } = prefs;
  return useMemo(() => {
    if (!date) return { occasion: null, season: null };
    if (isOccasionId(preview)) return { occasion: preview, season: null };
    const wanted = { autoThemes, mutedOccasions, address };
    const occasion = occasionOn(date, wanted);
    return { occasion, season: occasion ? null : seasonOn(date, wanted) };
  }, [date, preview, autoThemes, mutedOccasions, address]);
}
