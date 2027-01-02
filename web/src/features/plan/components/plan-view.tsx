"use client";

import { Check, ChevronDown, ChevronRight, Loader2, Minus, Plus, QrCode, ShoppingBasket, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Offer } from "@/constants/offers";
import { ADD_ONS, ADD_ON_KEYS, FREE_MENU_FEATURES, TRIAL_DAYS, addOnPhase, daysLeft, formatRupees, quoteBasket, trialUnused, type AddOnPhase, type BillingCycle } from "@/constants/plan";
import { AddOnScene } from "@/features/plan/components/add-on-scene";
import { CheckoutSheet } from "@/features/plan/components/checkout-sheet";
import { OfferCard } from "@/features/plan/components/offer-card";
import { formatDate } from "@/features/plan/lib/dates";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnState, AddOnStates, OwnerModules } from "@/types";

export type PlanViewProps = {
  addOns: AddOnStates;
  modules: OwnerModules;
  offer: Offer | null;
  onOfferEnd: () => void;
  online: boolean;
  busy: boolean;
  basket: AddOnKey[];
  onBasket: (basket: AddOnKey[]) => void;
  cycle: BillingCycle;
  onCycle: (cycle: BillingCycle) => void;
  sheet: boolean;
  onSheet: (open: boolean) => void;
  cameBack: boolean;
  onTrial: (keys: AddOnKey[]) => void;
  onPay: (keys: AddOnKey[], total: number) => void;
};

type Phase = AddOnPhase | "given";

function StatusChip({ phase, state }: { phase: Phase; state?: AddOnState }) {
  const base = "rounded-full px-2.5 py-1 text-xs font-semibold";
  if (phase === "trial") {
    const left = daysLeft(state?.trialEndsAt);
    return <span className={cn(base, "bg-amber-100 text-amber-950")}>{left === 1 ? t("Free trial · 1 day left") : t("Free trial · {n} days left", { n: left })}</span>;
  }
  if (phase === "paid" && state?.paidUntil) {
    return <span className={cn(base, "bg-emerald-700 text-white")}>{t("Active till {date}", { date: formatDate(state.paidUntil) })}</span>;
  }
  if (phase === "manual" || phase === "given") return <span className={cn(base, "bg-emerald-700 text-white")}>{t("On your plan")}</span>;
  if (phase === "expired") return <span className={cn(base, "bg-muted text-foreground")}>{state?.paidUntil ? t("Ended") : t("Trial ended")}</span>;
  return null;
}

export function PlanView(props: PlanViewProps) {
  const { addOns, modules, offer, online, busy, cycle, sheet, onSheet, onTrial } = props;
  const phaseOf = (key: AddOnKey): Phase => {
    const phase = addOnPhase(addOns[key]);
    return phase === "off" && modules[key] ? "given" : phase;
  };
  // Paid and given extras are settled. Online, a paid one can be renewed in its last week.
  const settled = (key: AddOnKey) => {
    const phase = phaseOf(key);
    return (phase === "paid" && !(online && daysLeft(addOns[key]?.paidUntil) <= 7)) || phase === "manual" || phase === "given";
  };
  const open = ADD_ON_KEYS.filter((key) => !settled(key));
  // Once paid for, an extra leaves the basket, so nobody pays for it twice.
  const basket = props.basket.filter((key) => open.includes(key));
  const untried = ADD_ON_KEYS.filter((key) => trialUnused(addOns[key], modules[key]));
  const bill = quoteBasket(basket, cycle, offer);
  // The whole set for 6 months, shown until they start choosing.
  const bundle = quoteBasket(open, "halfyear", offer);
  function toggle(key: AddOnKey) {
    const next = basket.includes(key) ? basket.filter((k) => k !== key) : [...basket, key];
    props.onBasket(next);
    // Or the next ADD would open it by itself.
    if (!next.length) onSheet(false);
  }

  // Someone who has tried nothing sees the free trial first, and this after the extras.
  const asksToTry = untried.length > 1 && !offer?.endsAt;
  const deal = open.length > 1 && !basket.length ? (
      <section className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-3xl bg-emerald-100 p-5 text-emerald-950 sm:p-6">
        <p className="grid size-20 shrink-0 -rotate-6 place-content-center rounded-full bg-emerald-700 text-center leading-none font-bold text-white">
          <span className="text-2xl">{bundle.percentOff}%</span>
          <span className="mt-0.5 text-xs">{t("OFF")}</span>
        </p>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="font-heading text-xl leading-tight font-bold text-balance">{t("{n} extras for {m} months", { n: open.length, m: bundle.months })}</h2>
          <p className="mt-1">
            <s className="text-emerald-950/70">{formatRupees(bundle.full)}</s> <span className="text-2xl font-bold">{formatRupees(bundle.total)}</span>
          </p>
          <p className="text-sm font-semibold">{t("You save {amount}", { amount: formatRupees(bundle.saved) })}</p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            props.onCycle("halfyear");
            props.onBasket(open);
            onSheet(true);
          }}
          className="h-12 w-full rounded-2xl bg-emerald-800 px-6 text-base hover:bg-emerald-900 sm:w-auto"
        >
          {t("Get this deal")}
        </Button>
      </section>
    ) : null;

  return (
    <div className={cn("space-y-6", basket.length > 0 && "pb-20")}>
      {asksToTry ? (
        <section className="relative overflow-hidden rounded-3xl bg-brand p-5 text-foreground sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
          <Sparkles className="mm-drift absolute -top-4 -right-4 size-28 text-white/35" strokeWidth={1.25} aria-hidden />
          <div className="relative">
            <h2 className="font-heading text-2xl leading-tight font-bold text-balance">{t("Try everything free for {n} days", { n: TRIAL_DAYS })}</h2>
            <p className="mt-1 text-sm">{t("One tap. No card, and nothing to cancel.")}</p>
          </div>
          <Button disabled={busy} onClick={() => onTrial(untried)} className="relative mt-4 h-12 w-full rounded-2xl bg-foreground px-6 text-base hover:bg-foreground/90 sm:mt-0 sm:w-auto">
            {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {t("Start free")}
          </Button>
        </section>
      ) : offer ? (
        <OfferCard offer={offer} onEnd={props.onOfferEnd} />
      ) : null}

      {asksToTry ? null : deal}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {ADD_ON_KEYS.map((key) => {
          const addOn = ADD_ONS[key];
          const inBasket = basket.includes(key);
          const first = quoteBasket([key], "monthly", offer);
          return (
            <article key={key} className={cn("flex flex-col overflow-hidden rounded-3xl bg-card shadow-[0_1px_4px_rgba(28,25,23,0.12)]", inBasket && "ring-2 ring-primary")}>
              <AddOnScene addOn={key} />
              <div className="flex flex-1 flex-col p-4 sm:p-5">
                {phaseOf(key) !== "off" ? (
                  <p className="mb-2.5">
                    <StatusChip phase={phaseOf(key)} state={addOns[key]} />
                  </p>
                ) : null}
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-heading text-xl leading-tight font-semibold">{t(addOn.name)}</h3>
                  <p className="shrink-0 text-right leading-tight">
                    <span className="text-lg font-bold">{formatRupees(addOn.monthly)}</span>
                    <span className="text-sm text-muted-foreground">{t("/month")}</span>
                  </p>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{t(addOn.tagline)}</p>
                {!settled(key) && first.offerDiscount ? (
                  <p className="mt-2 text-sm font-semibold text-emerald-800">{t("First month {amount}", { amount: formatRupees(first.total) })}</p>
                ) : !settled(key) && offer?.bonusMonths ? (
                  <p className="mt-2 text-sm font-semibold text-emerald-800">{t("2 months for {amount}", { amount: formatRupees(first.total) })}</p>
                ) : null}
                <details className="group mt-2 mb-4 text-sm">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 font-medium text-brand-ink [&::-webkit-details-marker]:hidden">
                    {t("What you get")}
                    <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <ul className="mt-1 space-y-1.5 text-muted-foreground">
                    {addOn.features.map((feature) => (
                      <li key={feature} className="flex gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                        {t(feature)}
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="mt-auto flex gap-2">
                  {settled(key) ? (
                    <p className="flex h-11 items-center gap-2 font-semibold text-emerald-800">
                      <Check className="size-5" aria-hidden />
                      {t("You have this")}
                    </p>
                  ) : (
                    <>
                      {untried.includes(key) && !inBasket ? (
                        <Button variant="outline" disabled={busy} onClick={() => onTrial([key])} className="h-11 flex-1 px-2">
                          {t("Try free")}
                        </Button>
                      ) : null}
                      <Button
                        disabled={busy}
                        aria-pressed={inBasket}
                        aria-label={`${inBasket ? t("Added — tap to remove") : t("ADD")}: ${t(addOn.name)}`}
                        onClick={() => toggle(key)}
                        className={cn("h-11 flex-1", inBasket && "bg-emerald-700 hover:bg-emerald-800")}
                      >
                        {inBasket ? <Minus className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                        {inBasket ? t("Added") : t("ADD")}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {asksToTry ? deal : null}

      <details className="group rounded-3xl bg-card p-4 shadow-[0_1px_4px_rgba(28,25,23,0.12)] sm:p-5">
        <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-foreground text-white">
            <QrCode className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t("QR Menu")}</span>
            <span className="block text-sm text-muted-foreground">{t("Included in your account.")}</span>
          </span>
          <span className="font-bold text-emerald-800">{t("Free")}</span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          {FREE_MENU_FEATURES.map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              {t(feature)}
            </li>
          ))}
        </ul>
      </details>

      {basket.length > 0 ? (
        // Above the phone tab bar, beside the sidebar.
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 px-3 pb-3 sm:px-6 lg:bottom-0 lg:left-64 lg:pb-6">
          <button
            type="button"
            onClick={() => onSheet(true)}
            className="mm-sheet-up mx-auto flex h-16 w-full max-w-xl items-center gap-3 rounded-2xl bg-foreground pr-4 pl-3 text-left text-white shadow-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            <span key={basket.length} className="mm-pop relative grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-foreground">
              <ShoppingBasket className="size-5" aria-hidden />
              <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold">{basket.length}</span>
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-lg font-bold tabular-nums">{formatRupees(bill.total)}</span>
              <span className="block truncate text-xs text-brand-soft">
                {bill.saved > 0
                  ? `${t("{pct}% off", { pct: bill.percentOff })} · ${t("You save {amount}", { amount: formatRupees(bill.saved) })}`
                  : bill.nextDiscountRate
                    ? t("Add 1 more to save {pct}%", { pct: Math.round(bill.nextDiscountRate * 100) })
                    : t("Your basket")}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 font-semibold">
              {t("View basket")}
              <ChevronRight className="size-5" aria-hidden />
            </span>
          </button>
        </div>
      ) : null}

      <CheckoutSheet
        open={sheet}
        onClose={() => onSheet(false)}
        basket={basket}
        more={open.filter((key) => !basket.includes(key))}
        onToggle={toggle}
        cycle={cycle}
        onCycle={props.onCycle}
        offer={offer}
        onOfferEnd={props.onOfferEnd}
        addOns={addOns}
        modules={modules}
        online={online}
        requested={!online && basket.length > 0 && basket.every((key) => addOns[key]?.requestedAt)}
        busy={busy}
        cameBack={props.cameBack}
        onPay={(total) => props.onPay(basket, total)}
      />
    </div>
  );
}
