"use client";

import { useState } from "react";
import { addToBasket, basketTime, quoteBasket, takeFromBasket, type BillingCycle } from "@/constants/plan";
import { FREE_MODULES } from "@/constants/modules";
import { BasketBar, PlanShelves } from "@/features/plan/components/plan-shelves";
import type { AddOnKey } from "@/types";

/** The public price list: the owner's Plan page, before there is an owner. */
export function PricingBasket({ signupHref }: { signupHref: string }) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [basket, setBasket] = useState<AddOnKey[]>([]);
  const [now] = useState(() => Date.now());
  const quote = quoteBasket(basket, cycle, null, basketTime(basket, cycle, null, { addOns: {}, modules: FREE_MODULES }, now));
  return (
    <>
      <PlanShelves
        addOns={{}}
        modules={FREE_MODULES}
        offer={null}
        basket={basket}
        onToggle={(key) => setBasket((now) => (now.includes(key) ? takeFromBasket(now, key, {}, FREE_MODULES) : addToBasket(now, key, {}, FREE_MODULES)))}
        cycle={cycle}
        web={{ onCycle: setCycle, signupHref }}
        onDeal={(keys) => {
          setCycle("halfyear");
          setBasket(keys);
        }}
      />
      {basket.length ? <BasketBar count={basket.length} quote={quote} action={{ label: "Start free", href: signupHref }} className="bottom-0 sm:pb-6" /> : null}
    </>
  );
}
