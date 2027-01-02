"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import type { PackSize } from "@/constants/guest-messages";
import { ADD_ONS, ADD_ON_KEYS, addToBasket, type BillingCycle } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { Celebration } from "@/features/plan/components/celebration";
import { LockedExtra } from "@/features/plan/components/locked-extra";
import { PlanView } from "@/features/plan/components/plan-view";
import { GuestMessagesCard, GuestMessagesSoon } from "@/features/plan/components/guest-messages";
import { Reminders } from "@/features/plan/components/reminder-settings";
import { TrialGift } from "@/features/plan/components/trial-gift";
import { useTrial } from "@/features/plan/hooks";
import { formatDate } from "@/features/plan/lib/dates";
import { FIRST_STEP } from "@/features/plan/lib/first-step";
import { fetchPlan, payForPack, payOnline, refreshClaims, requestActivation, type PlanState } from "@/features/plan/lib/plan-client";
import { t, tMessage } from "@/lib/i18n/owner";
import { OwnerApiError } from "@/lib/owner/api-client";
import { cn } from "@/lib/utils";
import { loadPayWindow } from "@/features/menu-public/lib/razorpay-window";
import type { AddOnKey } from "@/types";

type Done = { keys: AddOnKey[]; title: string; body: string };

export function PlanManager() {
  const { profile, refreshProfile } = useAuth();
  const params = useSearchParams();
  const pick = (name: string) => ADD_ON_KEYS.find((key) => key === params.get(name));
  const asked = pick("add");
  /** From "More you can add": one extra on its own, until it is on. */
  const see = pick("see");
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [paying, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [basket, setBasket] = useState<AddOnKey[]>(() => (asked && profile ? addToBasket([], asked, profile.addOns, profile.modules) : []));
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [sheet, setSheet] = useState(false);
  const [cameBack, setCameBack] = useState(false);
  const [requestedNote, setRequestedNote] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const reload = useCallback(() => fetchPlan().then((next) => (setPlan(next), next), () => null), []);
  useEffect(() => {
    // Without an answer the page keeps the ask-us-to-pay button.
    void reload().then((next) => {
      if (!asked) return;
      // Came here for one extra: straight to its price.
      if (next) setSheet(true);
    });
  }, [asked, reload]);

  const online = plan?.online === true;
  const trial = useTrial(async () => {
    await reload();
  });
  const busy = paying || trial.busy;
  useEffect(() => {
    // Ready before it is needed, so Pay opens at once.
    if (sheet && online) loadPayWindow().catch(() => {});
  }, [sheet, online]);

  async function settle() {
    await refreshClaims();
    await refreshProfile();
  }
  const say = (err: unknown) => toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
  const names = (keys: AddOnKey[]) => keys.map((k) => t(ADD_ONS[k].name)).join(", ");

  async function pay(keys: AddOnKey[], total: number, places?: number) {
    setBusy(true);
    setCameBack(false);
    try {
      if (!online) {
        setPlan({ ...(await requestActivation(keys, cycle)), online: false });
        setRequestedNote(true);
        setSheet(false);
        await settle();
        return;
      }
      const paid = await payOnline({ addOns: keys, cycle, total, places, description: keys.map((k) => ADD_ONS[k].name).join(", "), email: profile?.email }, (step) => {
        // Our sheet holds the keyboard, and Razorpay's window needs it.
        setSheet(false);
        setChecking(step === "checking");
      });
      if (paid === null) {
        setCameBack(true);
        setSheet(true);
        return;
      }
      await settle();
      // The dates as saved, not as worked out here.
      const fresh = await reload();
      setChecking(false);
      if (!paid) {
        toast.message(t("We’re confirming your payment. Your add-ons switch on in a few minutes."));
        return;
      }
      setBasket([]);
      const until = new Set(keys.map((k) => fresh?.addOns[k]?.paidUntil).filter((iso) => typeof iso === "string").map((iso) => formatDate(iso, true)));
      setDone({
        keys,
        title: t("Payment done. Thank you!"),
        body: until.size === 1 ? t("{names}: paid till {date}.", { names: names(keys), date: [...until][0] }) : t("Payment received. Your add-ons are on."),
      });
    } catch (err) {
      say(err);
      // The offer ran out while they were looking: show the new price.
      if (err instanceof OwnerApiError && err.status === 409) await reload();
    } finally {
      setBusy(false);
      setChecking(false);
    }
  }

  async function buyPack(size: PackSize) {
    setBusy(true);
    try {
      const paid = await payForPack(size, profile?.email, (step) => setChecking(step === "checking"));
      if (paid === null) return;
      await reload();
      if (paid) toast.success(t("{n} messages added. Thank you!", { n: size }));
      else toast.message(t("We’re confirming your payment. Your messages will be here in a few minutes."));
    } catch (err) {
      say(err);
    } finally {
      setBusy(false);
      setChecking(false);
    }
  }

  if (!profile) return null;
  const addOns = plan?.addOns ?? profile.addOns;
  const modules = plan?.modules ?? profile.modules;

  if (see && !modules[see]) {
    return (
      <div className="space-y-4">
        <LockedExtra addOn={see} busy={busy} onTry={(key) => void trial.start([key])} />
        <p className="text-center">
          <Link href={ROUTES.plan} className={buttonVariants({ variant: "ghost" })}>{t("See all extras and prices")}</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Pay only for what you use")}
        description={t("Need just billing? Pay for just billing. Mix from any tab.")}
      />

      {requestedNote ? (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {t("Got it! Our team will call or WhatsApp you within one working day with a UPI payment link. Your add-ons keep working until then.")}
        </div>
      ) : null}

      <PlanView
        addOns={addOns}
        modules={modules}
        offer={plan?.offer ?? null}
        onOfferEnd={() => void reload()}
        online={online}
        busy={busy}
        basket={basket}
        onBasket={setBasket}
        cycle={cycle}
        onCycle={setCycle}
        start={asked ?? see}
        sheet={sheet}
        onSheet={(next) => {
          setSheet(next);
          if (!next) setCameBack(false);
        }}
        cameBack={cameBack}
        onTrial={(keys) => void trial.start(keys)}
        onPay={(keys, total, places) => void pay(keys, total, places)}
      />

      {plan?.messages ? <GuestMessagesCard messages={plan.messages} busy={busy} onBuy={(size) => void buyPack(size)} /> : plan?.online && plan.messages === null ? <GuestMessagesSoon /> : null}
      {plan?.reminders ? <Reminders settings={plan.reminders} onSaved={(reminders) => setPlan((now) => now && { ...now, reminders })} /> : null}
      {online ? (
        <p className="text-sm text-muted-foreground">
          <Link href={ROUTES.refunds} className="underline underline-offset-2">
            {t("Refunds and cancellation")}
          </Link>
        </p>
      ) : null}

      {checking ? (
        <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-background/95">
          <p className="flex flex-col items-center gap-4 font-heading text-xl font-semibold">
            <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
            {t("Confirming your payment…")}
          </p>
        </div>
      ) : null}

      <Celebration open={done !== null} onClose={() => setDone(null)} title={done?.title ?? ""} body={done?.body ?? ""}>
        {done?.keys.slice(0, 2).map((key, i) => (
          <Link key={key} href={FIRST_STEP[key].href} className={cn(buttonVariants({ size: "lg", variant: i ? "outline" : "default" }), "h-12")}>
            {t(FIRST_STEP[key].label)}
          </Link>
        ))}
        <Button variant="ghost" onClick={() => setDone(null)}>{t("Later")}</Button>
      </Celebration>
      <TrialGift gift={trial.gift} onClose={trial.closeGift} />
    </div>
  );
}
