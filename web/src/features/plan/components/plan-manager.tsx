"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { PricingBasket } from "@/features/plan/components/pricing-basket";
import {
  modulesDiffer,
  refreshClaims,
  requestActivation,
  startTrial,
  type PlanState,
} from "@/features/plan/lib/plan-client";
import { ADD_ONS, TRIAL_DAYS } from "@/constants/plan";
import { t, tMessage } from "@/lib/i18n/owner";

export function PlanManager() {
  const { profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [requestedNote, setRequestedNote] = useState(false);
  /** The server's answer, shown at once while the profile reloads behind it. */
  const [latest, setLatest] = useState<PlanState | null>(null);

  async function apply(run: () => Promise<PlanState>, success: string): Promise<boolean> {
    if (!profile) return false;
    setBusy(true);
    try {
      const state = await run();
      setLatest(state);
      toast.success(success);
      if (modulesDiffer(state.modules, profile.modules)) await refreshClaims();
      await refreshProfile();
      return true;
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
      return false;
    } finally {
      setBusy(false);
      setLatest(null);
    }
  }

  if (!profile) return null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("Your plan")}
        title={t("Pay only for what you use")}
        description={t("Your QR menu is free forever. Add the extras your restaurant needs — try each one free for {n} days first.", { n: TRIAL_DAYS })}
      />

      {requestedNote ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {t("Got it! Our team will call or WhatsApp you within one working day with a UPI payment link. Your add-ons keep working until then.")}
        </div>
      ) : null}

      <PricingBasket
        t={t}
        owner={{
          addOns: latest?.addOns ?? profile.addOns,
          modules: latest?.modules ?? profile.modules,
          busy,
          onTrial: (keys) =>
            apply(
              () => startTrial(keys),
              t("{names} switched on — free for {n} days", {
                names: keys.map((k) => t(ADD_ONS[k].name)).join(", "),
                n: TRIAL_DAYS,
              }),
            ),
          onRequest: (keys, cycle) =>
            void apply(async () => {
              const state = await requestActivation(keys, cycle);
              setRequestedNote(true);
              return state;
            }, t("Payment request sent")),
        }}
      />
    </div>
  );
}
