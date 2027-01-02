"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { Offer } from "@/constants/offers";
import { ADD_ONS, ADD_ON_KEYS, MAX_PLACES, addOnPhase, addToBasket, basketTime, canRenew, isSettled, needsOf, quoteBasket, takeFromBasket, type BasketTime, type BillingCycle } from "@/constants/plan";
import { CheckoutSheet } from "@/features/plan/components/checkout-sheet";
import { OfferLine } from "@/features/plan/components/offer-card";
import { BasketBar, PlanShelves } from "@/features/plan/components/plan-shelves";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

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
  /** An extra they came here for. */
  start?: AddOnKey;
  sheet: boolean;
  onSheet: (open: boolean) => void;
  cameBack: boolean;
  onTrial: (keys: AddOnKey[]) => void;
  onPay: (keys: AddOnKey[], total: number, places?: number) => void;
};

export function PlanView(props: PlanViewProps) {
  const { addOns, modules, offer, online, busy, cycle, sheet, onSheet, onBasket } = props;
  const [asked, setAsked] = useState<number | undefined>();
  // Changes with the basket, not with every second.
  const [now] = useState(() => Date.now());

  /** Worth putting in a basket: not there yet, in its last week, or one more restaurant. */
  const buyable = (key: AddOnKey) => !isSettled(key, addOns, modules) || (addOnPhase(addOns[key]) === "paid" && (key === "branches" || (online && canRenew(addOns[key]))));
  // Once paid for, an extra leaves the basket, so nobody pays for it twice.
  const basket = props.basket.filter(buyable);

  // One more restaurant on top of those paid for, or all of them from scratch.
  const running = addOns.branches?.places ?? 1;
  const extraPlace = addOnPhase(addOns.branches) === "paid" && !canRenew(addOns.branches);
  const mostPlaces = Math.max(1, MAX_PLACES - 1 - (extraPlace ? running : 0));
  const places = basket.includes("branches") ? Math.min(mostPlaces, asked ?? (extraPlace ? 1 : running)) : undefined;

  const timeOf = (keys: AddOnKey[]): BasketTime => basketTime(keys, cycle, offer, { addOns, modules, places }, now);
  const time = timeOf(basket);
  const quote = quoteBasket(basket, cycle, offer, time);

  function toggle(key: AddOnKey) {
    const taking = basket.includes(key);
    const next = taking ? takeFromBasket(basket, key, addOns, modules) : addToBasket(basket, key, addOns, modules);
    onBasket(next);
    // Or the next one added would open it by itself.
    if (!next.length) onSheet(false);
    const also = (taking ? basket.filter((k) => !next.includes(k)) : next.filter((k) => !basket.includes(k))).filter((k) => k !== key);
    if (!also.length) return;
    const vars = { names: also.map((k) => t(ADD_ONS[k].name)).join(", "), name: t(ADD_ONS[key].name) };
    toast.message(taking ? t("Also removed {names}. It can’t work without {name}.", vars) : t("Also added {names}, which {name} needs.", vars));
  }

  // Only the next two that already work with this basket.
  const more = ADD_ON_KEYS.filter((key) => !basket.includes(key) && !isSettled(key, addOns, modules) && needsOf(key).every((need) => basket.includes(need) || isSettled(need, addOns, modules))).slice(0, 2);

  return (
    <div className={cn("space-y-4", basket.length > 0 && "pb-20")}>
      {offer ? <OfferLine offer={offer} onEnd={props.onOfferEnd} /> : null}
      <PlanShelves
        addOns={addOns}
        modules={modules}
        offer={offer}
        basket={basket}
        onToggle={toggle}
        cycle={cycle}
        start={props.start}
        online={online}
        busy={busy}
        onTrial={props.onTrial}
        onDeal={(keys) => {
          props.onCycle("halfyear");
          onBasket(keys);
          onSheet(true);
        }}
      />
      {basket.length ? (
        // Above the phone tab bar, beside the sidebar.
        <BasketBar
          count={basket.length}
          quote={quote}
          until={time.join === undefined ? undefined : time.until}
          action={{ label: t("View basket"), onClick: () => onSheet(true) }}
          className="bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 lg:left-64 lg:pb-6"
        />
      ) : null}
      <CheckoutSheet
        open={sheet}
        onClose={() => onSheet(false)}
        basket={basket}
        more={more}
        totalWith={(key) => quoteBasket([...basket, key], cycle, offer, timeOf([...basket, key])).total}
        onToggle={toggle}
        cycle={cycle}
        onCycle={props.onCycle}
        offer={offer}
        onOfferEnd={props.onOfferEnd}
        addOns={addOns}
        modules={modules}
        time={time}
        places={places}
        mostPlaces={mostPlaces}
        onPlaces={setAsked}
        online={online}
        requested={!online && basket.length > 0 && basket.every((key) => addOns[key]?.requestedAt)}
        busy={busy}
        cameBack={props.cameBack}
        onPay={(total) => props.onPay(basket, total, places)}
      />
    </div>
  );
}
