"use client";

import { useState } from "react";
import { Check, Minus, Plus, QrCode, ShoppingBasket } from "lucide-react";
import {
  ADD_ONS,
  ADD_ON_KEYS,
  FREE_MENU_FEATURES,
  TRIAL_DAYS,
  YEARLY_MONTHS_CHARGED,
  formatRupees,
  quoteBasket,
  type BillingCycle,
} from "@/constants/plan";
import { ADD_ON_ICONS } from "@/features/plan/components/add-on-scene";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

/** The landing page's price list. Owners signed in get PlanView instead. */
export function PricingBasket({ signupHref }: { signupHref: string }) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [basket, setBasket] = useState<AddOnKey[]>([]);

  const quote = quoteBasket(basket, cycle);

  function toggle(key: AddOnKey) {
    setBasket((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  return (
    <div className="space-y-6 pb-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label="Billing cycle"
          className="inline-flex rounded-full border border-border bg-white p-1 text-sm"
        >
          {(["monthly", "yearly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cycle === c}
              onClick={() => setCycle(c)}
              className={cn(
                "rounded-full px-4 py-1.5 font-medium transition-colors",
                cycle === c ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c === "monthly" ? "Monthly" : "Yearly · 2 months free"}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Add 2 add-ons, save 10%. Add all 3, save 20%.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <article className="flex flex-col rounded-2xl border border-border bg-foreground p-6 text-primary-foreground md:row-span-2">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand text-foreground">
              <QrCode className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-heading text-2xl font-bold">
                QR Menu
              </h3>
              <p className="text-sm text-primary-foreground/70">Everything a guest needs to browse.</p>
            </div>
          </div>
          <p className="mt-6 font-heading text-4xl font-bold">
            Free
            <span className="ml-2 text-base font-normal text-primary-foreground/70">forever</span>
          </p>
          <ul className="mt-6 space-y-2.5 text-sm">
            {FREE_MENU_FEATURES.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-brand-soft" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <p className="mt-auto pt-6 text-xs text-primary-foreground/60">
            No card needed. No time limit.
          </p>
        </article>

        {ADD_ON_KEYS.map((key) => {
          const addOn = ADD_ONS[key];
          const Icon = ADD_ON_ICONS[key];
          const inBasket = basket.includes(key);
          const price = cycle === "yearly" ? addOn.monthly * YEARLY_MONTHS_CHARGED : addOn.monthly;
          return (
            <article
              key={key}
              className={cn(
                "flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition-all",
                inBasket ? "border-primary ring-2 ring-primary/15" : "border-border",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-2xl bg-foreground/5 text-foreground">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold text-foreground">{addOn.name}</h3>
                    <p className="text-sm text-foreground">
                      <span className="font-bold">{formatRupees(price)}</span>
                      <span className="text-muted-foreground">{cycle === "yearly" ? "/year" : "/month"}</span>
                    </p>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{addOn.tagline}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {addOn.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-4">
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    aria-pressed={inBasket}
                    aria-label={`${inBasket ? "Added — tap to remove" : "ADD"}: ${addOn.name}`}
                    className={cn(
                      "inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold tracking-wide transition-colors",
                      inBasket
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-foreground/25 text-foreground hover:bg-foreground/5",
                    )}
                  >
                    {inBasket ? <Minus className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                    {inBasket ? "Added — tap to remove" : "ADD"}
                  </button>
              </div>
            </article>
          );
        })}
      </div>

      {basket.length > 0 ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3 sm:px-6 sm:pb-6"
        >
          <div
            className="mx-auto max-w-4xl space-y-3 rounded-2xl bg-foreground px-4 py-3 text-primary-foreground shadow-2xl sm:px-5"
            role="region"
            aria-label="Your basket"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="relative grid size-10 place-items-center rounded-xl bg-brand text-foreground">
                <ShoppingBasket className="size-5" aria-hidden />
                <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold text-foreground">
                  {quote.count}
                </span>
              </span>
              <div className="leading-tight">
                <p className="font-bold">
                  {formatRupees(quote.total)}
                  <span className="font-normal text-primary-foreground/70">
                    {cycle === "yearly" ? "/year" : "/month"}
                  </span>
                  {quote.discount > 0 ? (
                    <span className="ml-2 text-sm font-normal text-primary-foreground/50 line-through">
                      {formatRupees(quote.subtotal)}
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-brand-soft">
                  {quote.discount > 0
                    ? `You save ${formatRupees(quote.discount)}`
                    : null}
                  {quote.discount > 0 && quote.nextDiscountRate ? " · " : null}
                  {quote.nextDiscountRate
                    ? `Add 1 more to save ${Math.round(quote.nextDiscountRate * 100)}%`
                    : null}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
                <a
                  href={signupHref}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-foreground sm:flex-none"
                >
                  Start free — try add-ons for {TRIAL_DAYS} days
                </a>
            </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
