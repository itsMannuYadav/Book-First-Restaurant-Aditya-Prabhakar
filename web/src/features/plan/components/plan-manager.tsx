"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { BillingCycle } from "@/constants/plan";
import type { AddOnKey } from "@/types";
import { PageHeader } from "@/components/shared/page-header";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { PricingBasket, formatDate } from "@/features/plan/components/pricing-basket";
import {
  fetchPlan,
  modulesDiffer,
  payOnline,
  refreshClaims,
  requestActivation,
  startTrial,
  type PlanState,
} from "@/features/plan/lib/plan-client";
import { ADD_ONS, TRIAL_DAYS, addOnPhase, trialUnused } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { t, tMessage } from "@/lib/i18n/owner";

export function PlanManager() {
  const { profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [requestedNote, setRequestedNote] = useState(false);
  /** The server's answer, shown at once while the profile reloads behind it. */
  const [latest, setLatest] = useState<PlanState | null>(null);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    // Without an answer the page keeps the ask-us-to-pay button.
    fetchPlan().then((state) => setOnline(state.online === true), () => {});
  }, []);

  async function pay(keys: AddOnKey[], cycle: BillingCycle) {
    if (!profile) return;
    setBusy(true);
    const hadFreeDays = keys.some((k) => trialUnused(profile.addOns[k], profile.modules[k]) || addOnPhase(profile.addOns[k]) === "trial");
    try {
      const paid = await payOnline(keys, cycle, keys.map((k) => ADD_ONS[k].name).join(", "), profile.email);
      if (paid === null) return;
      if (paid) {
        // The dates as saved, not as worked out here.
        const addOns = hadFreeDays ? await fetchPlan().then((state) => state.addOns, () => null) : null;
        const until = new Set(keys.map((k) => addOns?.[k]?.paidUntil).filter((iso) => typeof iso === "string").map(formatDate));
        toast.success(
          until.size === 1
            ? t("Thank you! Your free days are safe. Paid till {date}.", { date: [...until][0] })
            : t("Payment received. Your add-ons are on."),
        );
      }
      else toast.message(t("We’re confirming your payment. Your add-ons switch on in a few minutes."));
      await refreshClaims();
      await refreshProfile();
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  }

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
          online,
          onTrial: (keys) =>
            apply(
              () => startTrial(keys),
              t("{names} switched on — free for {n} days", {
                names: keys.map((k) => t(ADD_ONS[k].name)).join(", "),
                n: TRIAL_DAYS,
              }),
            ),
          onRequest: (keys, cycle) =>
            online ? void pay(keys, cycle) : void apply(async () => {
              const state = await requestActivation(keys, cycle);
              setRequestedNote(true);
              return state;
            }, t("Payment request sent")),
        }}
      />
      {online ? (
        <p className="text-sm text-muted-foreground">
          <Link href={ROUTES.refunds} className="underline underline-offset-2">
            {t("Refunds and cancellation")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
