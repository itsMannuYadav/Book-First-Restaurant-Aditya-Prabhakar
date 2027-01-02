"use client";

import { useState } from "react";
import Link from "next/link";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { CircleCheck, Loader2, Lock, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { ROUTES } from "@/constants/routes";
import type { Offer } from "@/constants/offers";
import { ADD_ONS, ADD_ON_KEYS, HALF_YEAR_MONTHS, addOnPhase, formatRupees, halfYearSaving, isSettled, quoteBasket, trialUnused, type BasketTime, type BillingCycle } from "@/constants/plan";
import { ADD_ON_ICONS } from "@/features/plan/components/add-on-scene";
import { DiscountBadge } from "@/features/plan/components/discount-badge";
import { OfferClock, offerHeadline, offerName } from "@/features/plan/components/offer-card";
import { formatDate } from "@/features/plan/lib/dates";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

type Props = {
  open: boolean;
  onClose: () => void;
  basket: AddOnKey[];
  /** Extras that could still be added, and what the basket costs with one of them. */
  more: AddOnKey[];
  totalWith: (key: AddOnKey) => number;
  onToggle: (key: AddOnKey) => void;
  cycle: BillingCycle;
  onCycle: (cycle: BillingCycle) => void;
  offer: Offer | null;
  onOfferEnd: () => void;
  addOns: AddOnStates;
  modules: OwnerModules;
  /** What the basket costs and buys next to what they already have. */
  time: BasketTime;
  /** Restaurants to pay for, with `branches` in the basket. */
  places?: number;
  mostPlaces: number;
  onPlaces: (places: number) => void;
  /** Pay here and now, rather than asking for a payment link. */
  online: boolean;
  requested: boolean;
  busy: boolean;
  /** They closed the payment window: say that nothing was lost. */
  cameBack: boolean;
  onPay: (total: number) => void;
};

/** "Pay for 5 months, get 6": says outright that the free month is one of the six. */
const payGet = (paid: number, months: number) => (paid === 1 && months === 2 ? t("Pay for 1 month, get 2") : t("Pay for {paid} months, get {n}", { paid, n: months }));

/** The full price next to theirs, drawn to scale. */
function Compare({ full, total, percentOff }: { full: number; total: number; percentOff: number }) {
  return (
    <div className="rounded-2xl bg-emerald-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="flex justify-between text-xs text-muted-foreground">
              {t("Price without discounts")}
              <s className="tabular-nums">{formatRupees(full)}</s>
            </p>
            <div aria-hidden className="mt-1 h-2.5 rounded-full bg-foreground/20" />
          </div>
          <div>
            <p className="flex items-baseline justify-between font-semibold text-emerald-900">
              {t("You pay")}
              <span className="text-base font-bold tabular-nums">{formatRupees(total)}</span>
            </p>
            <div aria-hidden className="mt-1 h-2.5 rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${(total / full) * 100}%` }} />
          </div>
        </div>
        <DiscountBadge percent={percentOff} />
      </div>
    </div>
  );
}

function Line({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", good && "font-medium text-emerald-800")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/** The owner's own dates: when free days end, and the one day everything ends. */
function When({ basket, addOns, modules, time }: Pick<Props, "basket" | "addOns" | "modules" | "time">) {
  const [now] = useState(() => Date.now());
  const withYear = new Date(time.until).getFullYear() !== new Date(now).getFullYear();
  const until = formatDate(time.until, withYear);
  const groups = new Map<string, string[]>();
  for (const key of basket) {
    // One more restaurant starts now, not after the time already paid for.
    const running = time.join !== undefined && addOnPhase(addOns[key], now) === "paid";
    const from = formatDate(running ? new Date(now).toISOString() : time.starts[key]!, withYear);
    groups.set(from, [...(groups.get(from) ?? []), t(ADD_ONS[key].name)]);
  }
  const free = basket.some((key) => trialUnused(addOns[key], modules[key]) || addOnPhase(addOns[key], now) === "trial");
  const stays = ADD_ON_KEYS.filter((key) => !basket.includes(key) && isSettled(key, addOns, modules));
  return (
    <div className="space-y-1 rounded-2xl bg-muted px-4 py-3">
      {free ? <p className="font-semibold text-foreground">{t("Pay now and keep all your free days.")}</p> : null}
      {[...groups].map(([from, names]) => (
        <p key={from} className="text-muted-foreground">
          {t("Paid time for {names}: {dates}", { names: names.join(", "), dates: t("{from} to {until}", { from, until }) })}
        </p>
      ))}
      {time.join !== undefined ? <p className="text-muted-foreground">{time.join
        ? t("Less than a week is left to share with your other extras, so this runs a month longer. Renew the others and everything ends on this day.")
        : t("It ends on the same day as the rest, so there is one date to remember. You pay only for the days until then.")}</p> : null}
      {stays.length ? (
        <p className="flex gap-2 pt-1 font-medium text-emerald-900">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
          {t("Everything you have stays on. You are only adding.")}
        </p>
      ) : null}
    </div>
  );
}

export function CheckoutSheet(props: Props) {
  const { open, onClose, basket, more, onToggle, cycle, onCycle, offer, onOfferEnd, online, requested, busy, cameBack, onPay, time, places, mostPlaces, onPlaces } = props;
  /** Goes onto paid time that already runs: no cycle to choose, and no first-payment offer. */
  const joins = time.join !== undefined;
  const bill = quoteBasket(basket, cycle, offer, time);
  const alone = { have: time.have, places: time.places };
  const aMonth = quoteBasket(basket, "monthly", null, alone).total;
  const half = quoteBasket(basket, "halfyear", offer, alone);
  const saveMore = joins ? 0 : halfYearSaving(basket, offer, alone);
  const price = (key: AddOnKey) => Math.round(ADD_ONS[key].monthly * (key === "branches" ? (time.places ?? 1) : 1) * ((time.join ?? (cycle === "halfyear" ? HALF_YEAR_MONTHS : 1)) + (time.gaps?.[key] ?? 0)));
  // An offer on the first month doesn't apply to a 6-month payment.
  const applies = offer && !joins && (offer.bonusMonths > 0 || cycle === "monthly");
  // What waiting really costs. Without a deadline there is nothing to hurry for.
  const hurry =
    applies && offer.endsAt
      ? offer.bonusMonths
        ? t("When this offer ends, you get 1 month less for the same price.")
        : t("When this offer ends, you pay {amount} more.", { amount: formatRupees(bill.offerDiscount) })
      : null;

  return (
    <DialogPrimitive.Root open={open && basket.length > 0} onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-card text-sm text-foreground shadow-2xl outline-none duration-300 data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom motion-reduce:animate-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:data-open:slide-in-from-bottom-6 sm:data-closed:slide-out-to-bottom-6">
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
            <DialogPrimitive.Title className="font-heading text-xl font-semibold">{t("Your basket")}</DialogPrimitive.Title>
            <DialogPrimitive.Close render={<Button variant="ghost" size="icon" disabled={busy} className="-mr-2" />}>
              <X className="size-5" aria-hidden />
              <span className="sr-only">{t("Close")}</span>
            </DialogPrimitive.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-5">
            {cameBack ? (
              <p role="status" className="rounded-2xl bg-amber-100 px-4 py-3 font-medium text-amber-950">
                {t("No money was taken. Your basket is still here.")}
              </p>
            ) : null}
            {applies ? (
              <p className="rounded-2xl bg-brand-tint px-4 py-3 font-semibold text-brand-ink">
                {offerName(offer)}: {offer.bonusMonths ? payGet(bill.months - bill.freeMonths, bill.months) : offerHeadline(offer)}
              </p>
            ) : null}

            <ul className="divide-y divide-border">
              {basket.map((key) => {
                const Icon = ADD_ON_ICONS[key];
                return (
                  <li key={key} className="flex items-center gap-3 py-2.5 first:pt-0">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 font-semibold">
                      {t(ADD_ONS[key].name)}
                      {key === "branches" && places && mostPlaces > 1 ? (
                        <span className="mt-1 flex items-center gap-1.5 font-normal">
                          <Button variant="outline" size="icon-sm" disabled={busy || places <= 1} onClick={() => onPlaces(places - 1)} aria-label={t("One less")}>
                            <Minus className="size-4" aria-hidden />
                          </Button>
                          <span className="text-sm tabular-nums">{t("{n} restaurants in all", { n: time.placesAfter + 1 })}</span>
                          <Button variant="outline" size="icon-sm" disabled={busy || places >= mostPlaces} onClick={() => onPlaces(places + 1)} aria-label={t("One more")}>
                            <Plus className="size-4" aria-hidden />
                          </Button>
                        </span>
                      ) : null}
                    </span>
                    <span className="tabular-nums">{formatRupees(price(key))}</span>
                    <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => onToggle(key)} aria-label={t("Remove {name}", { name: t(ADD_ONS[key].name) })}>
                      <X className="size-4 text-muted-foreground" aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
            {more.length ? (
            <ul className="space-y-2">
              {more.map((key) => {
                const extra = props.totalWith(key) - bill.total;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onToggle(key)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-brand bg-brand-tint/40 px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{t("Add {name} for {amount} more", { name: t(ADD_ONS[key].name), amount: formatRupees(extra) })}</span>
                        <span className="block text-xs text-muted-foreground">{t(ADD_ONS[key].tagline)}</span>
                      </span>
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-white">
                        <Plus className="size-4" aria-hidden />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            ) : null}

            {joins ? null : (
            <div role="radiogroup" aria-label={t("Billing cycle")} className="grid grid-cols-2 gap-2">
              {(["monthly", "halfyear"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={cycle === c}
                  disabled={busy}
                  onClick={() => onCycle(c)}
                  className={cn(
                    "relative rounded-2xl border-2 px-3 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                    cycle === c ? "border-primary bg-brand-tint/50" : "border-border",
                  )}
                >
                  {c === "halfyear" ? (
                    <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">{t("{pct}% off", { pct: half.percentOff })}</span>
                  ) : null}
                  <span className="block font-semibold">{c === "monthly" ? t("Monthly") : t("6 months")}</span>
                  <span className="block text-lg font-bold tabular-nums">
                    {formatRupees(c === "monthly" ? aMonth : half.perMonth)}
                    <span className="text-xs font-normal text-muted-foreground">{t("/month")}</span>
                  </span>
                  <span className={cn("block text-xs", c === "halfyear" ? "font-semibold text-emerald-800" : "text-muted-foreground")}>
                    {c === "monthly" ? t("Pay month by month") : payGet(half.months - half.freeMonths, half.months)}
                  </span>
                </button>
              ))}
            </div>
            )}
            {cycle === "monthly" && saveMore > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onCycle("halfyear")}
                className="flex min-h-11 w-full items-center justify-center rounded-2xl bg-emerald-100 px-3 py-2 text-center font-semibold text-emerald-900 outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                {t("Pay for 6 months and save {amount} more", { amount: formatRupees(saveMore) })}
              </button>
            ) : null}

            {bill.saved > 0 ? <Compare full={bill.full} total={bill.total} percentOff={bill.percentOff} /> : null}
            <dl className="space-y-1.5">
              <Line label={joins ? t("Price till {date}", { date: formatDate(time.until) }) : bill.months === 1 ? t("Price for 1 month") : t("Price for {n} months", { n: bill.months })} value={formatRupees(bill.full)} />
              {bill.freeMonths ? <Line good label={payGet(bill.months - bill.freeMonths, bill.months)} value={`−${formatRupees(bill.full - bill.subtotal)}`} /> : null}
              {bill.discount ? <Line good label={time.have ? t("{n} extras with what you have", { n: bill.count }) : t("{n} extras together", { n: bill.count })} value={`−${formatRupees(bill.discount)}`} /> : null}
              {bill.offerDiscount && offer ? <Line good label={offerHeadline(offer)} value={`−${formatRupees(bill.offerDiscount)}`} /> : null}
              <div className="flex items-baseline justify-between gap-4 border-t border-border pt-2.5 text-base font-bold">
                <dt>{t("To pay")}</dt>
                <dd className="text-xl tabular-nums">{formatRupees(bill.total)}</dd>
              </div>
            </dl>
            {online ? <When {...props} /> : null}
          </div>

          <div className="border-t border-border bg-card px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {bill.saved > 0 ? (
              <div className={cn("mb-3 rounded-xl px-3 py-2 text-center", hurry ? "bg-amber-100 text-amber-950" : "bg-emerald-100 text-emerald-900")}>
                <p className="flex flex-wrap items-center justify-center gap-x-3 font-semibold">
                  <span key={bill.saved} className="mm-pop">{t("You save {amount}", { amount: formatRupees(bill.saved) })} 🎉</span>
                  {hurry && offer ? <OfferClock key={offer.endsAt} offer={offer} onEnd={onOfferEnd} className="text-base font-bold" /> : null}
                </p>
                {hurry ? <p className="mt-0.5 text-xs">{hurry}</p> : null}
              </div>
            ) : null}
            <Button disabled={busy || requested} onClick={() => onPay(bill.total)} className="h-14 w-full rounded-2xl text-base">
              {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : online ? <Lock className="size-4" aria-hidden /> : null}
              {requested ? t("Payment requested") : busy ? t("Opening payment…") : online ? t("Pay {amount}", { amount: formatRupees(bill.total) }) : t("Pay & keep")}
            </Button>
            <p className="mt-2.5 text-center text-xs text-muted-foreground">
              {t("UPI or card. Nothing renews on its own.")}{" "}
              <Link href={ROUTES.refunds} target="_blank" className="underline underline-offset-2">
                {t("Refunds and cancellation")}
              </Link>
            </p>
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
