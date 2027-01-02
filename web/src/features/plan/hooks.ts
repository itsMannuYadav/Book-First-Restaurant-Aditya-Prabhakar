"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ADD_ON_KEYS, trialEnd } from "@/constants/plan";
import { useAuth } from "@/features/auth/hooks/use-auth";
import type { Gift } from "@/features/plan/components/trial-gift";
import { refreshClaims, startTrial } from "@/features/plan/lib/plan-client";
import { t, tMessage } from "@/lib/i18n/owner";
import type { AddOnKey } from "@/types";

/** Starts free trials and says what came on. */
export function useTrial(onStarted?: () => Promise<unknown> | void) {
  const { modules, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [gift, setGift] = useState<Gift | null>(null);

  async function start(keys: AddOnKey[]) {
    setBusy(true);
    try {
      const state = await startTrial(keys);
      const on = ADD_ON_KEYS.filter((key) => keys.includes(key) || (state.modules[key] && !modules[key]));
      setGift({ keys, on, until: state.addOns[keys[0]]?.trialEndsAt ?? trialEnd() });
      await refreshClaims();
      await refreshProfile();
      await onStarted?.();
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, t("Something went wrong")));
    } finally {
      setBusy(false);
    }
  }
  return { busy, start, gift, closeGift: () => setGift(null) };
}
