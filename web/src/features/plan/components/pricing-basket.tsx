"use client";

import { useMemo, useState } from "react";
import {
  BellRing,
  Check,
  Minus,
  Plus,
  QrCode,
  Receipt,
  ShoppingBasket,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  ADD_ONS,
  ADD_ON_KEYS,
  FREE_MENU_FEATURES,
  TRIAL_DAYS,
  addOnPhase,
  daysLeft,
  formatRupees,
  paidTime,
  quoteBasket,
  trialUnused,
  type AddOnPhase,
  type BillingCycle,
  YEARLY_MONTHS_CHARGED,
} from "@/constants/plan";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

const ICONS: Record<AddOnKey, LucideIcon> = {
  orders: BellRing,
  billing: Receipt,
  staff: Users,
};

/** Plain text in, translated text out. Landing passes identity. */
export type Translator = (text: string, vars?: Record<string, string | number>) => string;

const identity: Translator = (text, vars) => {
  let out = text;
  for (const [k, v] of Object.entries(vars ?? {})) out = out.replaceAll(`{${k}}`, String(v));
  return out;
};

type OwnerProps = {
  addOns: AddOnStates;
  modules: OwnerModules;
  busy?: boolean;
  /** Pay here and now, rather than asking for a payment link. */
  online?: boolean;
  /** Resolves true once the trial is on, so the basket can clear. */
  onTrial: (keys: AddOnKey[]) => Promise<boolean>;
  onRequest: (keys: AddOnKey[], cycle: BillingCycle) => void;
};

type Props = {
  t?: Translator;
  /** Landing page: the basket CTA links to sign-up. */
  signupHref?: string;
  owner?: OwnerProps;
};

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(
    new Date(iso),
  );
}

function StatusChip({
  phase,
  state,
  t,
}: {
  phase: AddOnPhase | "grandfathered";
  state?: AddOnStates[AddOnKey];
  t: Translator;
}) {
  const base = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold";
  if (phase === "trial" && state?.trialEndsAt) {
    const left = daysLeft(state.trialEndsAt);
    return (
      <span className={cn(base, "bg-amber-100 text-amber-900")}>
        {left === 1 ? t("Free trial · 1 day left") : t("Free trial · {n} days left", { n: left })}
      </span>
    );
  }
  if (phase === "paid" && state?.paidUntil) {
    return (
      <span className={cn(base, "bg-emerald-100 text-emerald-900")}>
        {t("Active till {date}", { date: formatDate(state.paidUntil) })}
      </span>
    );
  }
  if (phase === "manual" || phase === "grandfathered") {
    return <span className={cn(base, "bg-emerald-100 text-emerald-900")}>{t("On your plan")}</span>;
  }
  if (phase === "expired") {
    return <span className={cn(base, "bg-foreground/8 text-muted-foreground")}>{t("Trial ended")}</span>;
  }
  return null;
}

/** Says, with the owner's own dates, that paying early costs them nothing. */
function DaysKept({ owner, basket, cycle, t }: { owner: OwnerProps; basket: AddOnKey[]; cycle: BillingCycle; t: Translator }) {
  const [now] = useState(() => Date.now());
  const times = basket.map((key) => {
    const state = owner.addOns[key];
    return {
      key,
      free: trialUnused(state, owner.modules[key]) || addOnPhase(state, now) === "trial",
      ...paidTime(state, owner.modules[key], cycle === "yearly" ? 12 : 1, now),
    };
  });
  if (!times.some(({ from }) => Date.parse(from) > now)) return null;
  const lines = new Map<string, string[]>();
  for (const { key, from, until } of times) {
    const dates = t("{from} to {until}", { from: formatDate(from), until: formatDate(until) });
    lines.set(dates, [...(lines.get(dates) ?? []), t(ADD_ONS[key].name)]);
  }
  return (
    <div className="border-b border-primary-foreground/15 pb-3 text-sm">
      <p className="font-semibold text-brand-soft">
        {times.some(({ free }) => free) ? t("Pay now and keep all your free days.") : t("Pay now and keep the days you already paid for.")}
      </p>
      {/* Paid by link, the dates depend on when the money arrives. */}
      {owner.online
        ? [...lines].map(([dates, names]) => (
            <p key={dates} className="text-primary-foreground/80">
              {t("Paid time for {names}: {dates}", { names: names.join(", "), dates })}
            </p>
          ))
        : null}
    </div>
  );
}

export function PricingBasket({ t = identity, signupHref, owner }: Props) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [picked, setBasket] = useState<AddOnKey[]>([]);

  const phases = useMemo(() => {
    const out = {} as Record<AddOnKey, AddOnPhase | "grandfathered">;
    for (const key of ADD_ON_KEYS) {
      const phase = addOnPhase(owner?.addOns[key]);
      out[key] = phase === "off" && owner?.modules[key] ? "grandfathered" : phase;
    }
    return out;
  }, [owner]);

  // Paid, admin-granted and grandfathered add-ons are already settled. Online, a
  // paid one can be renewed in its last week.
  const settled = (key: AddOnKey) =>
    (phases[key] === "paid" && !(owner?.online && daysLeft(owner.addOns[key]?.paidUntil) <= 7)) || phases[key] === "manual" || phases[key] === "grandfathered";

  // Once paid for, an add-on leaves the basket, so nobody pays for it twice.
  const basket = picked.filter((key) => !owner || !settled(key));
  const quote = quoteBasket(basket, cycle);
  const trialKeys = basket.filter((key) => phases[key] === "off");
  const requested = !owner?.online && basket.length > 0 && basket.every((key) => owner?.addOns[key]?.requestedAt);

  function toggle(key: AddOnKey) {
    setBasket((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  return (
    <div className={cn("space-y-6", owner && basket.length > 0 ? "pb-64" : "pb-28")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label={t("Billing cycle")}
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
              {c === "monthly" ? t("Monthly") : t("Yearly · 2 months free")}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("Add 2 add-ons, save 10%. Add all 3, save 20%.")}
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
                {t("QR Menu")}
              </h3>
              <p className="text-sm text-primary-foreground/70">{t("Everything a guest needs to browse.")}</p>
            </div>
          </div>
          <p className="mt-6 font-heading text-4xl font-bold">
            {t("Free")}
            <span className="ml-2 text-base font-normal text-primary-foreground/70">{t("forever")}</span>
          </p>
          <ul className="mt-6 space-y-2.5 text-sm">
            {FREE_MENU_FEATURES.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-brand-soft" aria-hidden />
                {t(f)}
              </li>
            ))}
          </ul>
          <p className="mt-auto pt-6 text-xs text-primary-foreground/60">
            {owner ? t("Included in your account.") : t("No card needed. No time limit.")}
          </p>
        </article>

        {ADD_ON_KEYS.map((key) => {
          const addOn = ADD_ONS[key];
          const Icon = ICONS[key];
          const inBasket = basket.includes(key);
          const isSettled = owner ? settled(key) : false;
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
                    <h3 className="font-semibold text-foreground">{t(addOn.name)}</h3>
                    <p className="text-sm text-foreground">
                      <span className="font-bold">{formatRupees(price)}</span>
                      <span className="text-muted-foreground">{cycle === "yearly" ? t("/year") : t("/month")}</span>
                    </p>
                  </div>
                </div>
                {owner ? <StatusChip phase={phases[key]} state={owner.addOns[key]} t={t} /> : null}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{t(addOn.tagline)}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {addOn.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                    {t(f)}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-4">
                {isSettled ? (
                  <p className="text-sm font-medium text-emerald-800">{t("You have this")}</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    aria-pressed={inBasket}
                    aria-label={`${inBasket ? t("Added — tap to remove") : t("ADD")}: ${t(addOn.name)}`}
                    className={cn(
                      "inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold tracking-wide transition-colors",
                      inBasket
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-foreground/25 text-foreground hover:bg-foreground/5",
                    )}
                  >
                    {inBasket ? <Minus className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                    {inBasket ? t("Added — tap to remove") : t("ADD")}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {basket.length > 0 ? (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 z-40 px-3 pb-3 sm:px-6 sm:pb-6",
            // In the dashboard: above the phone tab bar, beside the sidebar.
            owner && "bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 lg:left-64",
          )}
        >
          <div
            className="mx-auto max-w-4xl space-y-3 rounded-2xl bg-foreground px-4 py-3 text-primary-foreground shadow-2xl sm:px-5"
            role="region"
            aria-label={t("Your basket")}
          >
            {owner ? <DaysKept owner={owner} basket={basket} cycle={cycle} t={t} /> : null}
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
                    {cycle === "yearly" ? t("/year") : t("/month")}
                  </span>
                  {quote.discount > 0 ? (
                    <span className="ml-2 text-sm font-normal text-primary-foreground/50 line-through">
                      {formatRupees(quote.subtotal)}
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-brand-soft">
                  {quote.discount > 0
                    ? t("You save {amount}", { amount: formatRupees(quote.discount) })
                    : null}
                  {quote.discount > 0 && quote.nextDiscountRate ? " · " : null}
                  {quote.nextDiscountRate
                    ? t("Add 1 more to save {pct}%", { pct: Math.round(quote.nextDiscountRate * 100) })
                    : null}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {owner ? (
                <>
                  {trialKeys.length > 0 ? (
                    <button
                      type="button"
                      disabled={owner.busy}
                      onClick={() => {
                        void owner.onTrial(trialKeys).then((ok) => {
                          if (ok) setBasket([]);
                        });
                      }}
                      className="h-10 flex-1 rounded-xl bg-brand px-4 text-sm font-bold text-foreground disabled:opacity-60 sm:flex-none"
                    >
                      {owner.busy ? t("Starting…") : t("Try free for {n} days", { n: TRIAL_DAYS })}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={owner.busy || requested}
                    onClick={() => owner.onRequest(basket, cycle)}
                    className="h-10 flex-1 rounded-xl border border-primary-foreground/30 px-4 text-sm font-semibold disabled:opacity-60 sm:flex-none"
                  >
                    {requested ? t("Payment requested") : owner.online ? t("Pay {amount}", { amount: formatRupees(quote.total) }) : t("Pay & keep")}
                  </button>
                </>
              ) : (
                <a
                  href={signupHref}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-foreground sm:flex-none"
                >
                  {t("Start free — try add-ons for {n} days", { n: TRIAL_DAYS })}
                </a>
              )}
            </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
