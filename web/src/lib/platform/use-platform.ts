"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_PLATFORM, parsePlatformSettings, type PlatformSettings } from "@/lib/platform/settings";
import { getSupabase } from "@/lib/supabase/client";

let current: PlatformSettings = DEFAULT_PLATFORM;
let loading: Promise<PlatformSettings> | null = null;
const listeners = new Set<() => void>();

/** Reads the team's settings once per visit. Never throws: defaults are fine. */
export function loadPlatform(): Promise<PlatformSettings> {
  loading ??= (async () => {
    try {
      const db = getSupabase();
      const result = await db?.from("platform_settings").select("value").eq("key", "public").maybeSingle();
      if (result?.data) setPlatform(parsePlatformSettings(result.data.value));
    } catch {
      // Offline, or the newest SQL file hasn't been run yet.
    }
    return current;
  })();
  return loading;
}

/** Used by the admin console after a save, so its previews are right at once. */
export function setPlatform(next: PlatformSettings) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadPlatform();
  return () => listeners.delete(listener);
}

export const usePlatform = (): PlatformSettings =>
  useSyncExternalStore(subscribe, () => current, () => DEFAULT_PLATFORM);
