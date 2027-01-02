"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, CircleCheck, Loader2, Lock, Plus, QrCode, ShoppingBasket, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Offer } from "@/constants/offers";
import {
  ADD_ONS,
  ADD_ON_KEYS,
  MAX_PLACES,
  SHELF_KEYS,
  SHELVES,
  TRIAL_DAYS,
  addOnPhase,
  basketTime,
  canRenew,
  canTry,
  formatRupees,
  isSettled,
  needsOf,
  placesAllowed,
  quoteBasket,
  shelfKeys,
  type BasketQuote,
  type BillingCycle,
  type Shelf,
} from "@/constants/plan";
import { AddOnScene } from "@/features/plan/components/add-on-scene";
import { DiscountBadge } from "@/features/plan/components/discount-badge";
import { formatDate } from "@/features/plan/lib/dates";
import { FIRST_STEP } from "@/features/plan/lib/first-step";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey, AddOnStates, OwnerModules } from "@/types";

const CARD = "rounded-3xl bg-card shadow-[0_1px_4px_rgba(28,25,23,0.12)]";
const names = (keys: AddOnKey[]) => keys.map((key) => t(ADD_ONS[key].name)).join(", ");

export type ShelvesProps = {
  addOns: AddOnStates;
  modules: OwnerModules;
  offer: Offer | null;
  basket: AddOnKey[];
  onToggle: (key: AddOnKey) => void;
  cycle: BillingCycle;
  /** The public price page: nothing is owned yet, and trials start after signing up. */
  web?: { onCycle: (cycle: BillingCycle) => void; signupHref: string };
  onTrial?: (keys: AddOnKey[]) => void;
  /** Puts these in the basket for 6 months. */
  onDeal: (keys: AddOnKey[]) => void;
  /** An extra to show first. */
  start?: AddOnKey;
  online?: boolean;
  busy?: boolean;
};

/** True once the box has gone up behind the page header. */
function useGoneAbove<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const watch = new IntersectionObserver(([entry]) => setGone(!entry.isIntersecting && entry.boundingClientRect.top < 0), { rootMargin: "-64px 0px 0px 0px" });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return [ref, gone] as const;
}

export function PlanShelves(props: ShelvesProps) {
  const { addOns, modules, offer, basket, onToggle, cycle, web, onTrial, onDeal, start, busy, online } = props;
  const [shelf, setShelf] = useState<Shelf>(start ? ADD_ONS[start].shelf : "daily");
  const [lineOpen, setLineOpen] = useState(false);
  const [box, gone] = useGoneAbove<HTMLElement>();

  const settled = (key: AddOnKey) => isSettled(key, addOns, modules);
  const trying = (key: AddOnKey) => addOnPhase(addOns[key]) === "trial";
  const mine = ADD_ON_KEYS.filter(settled);
  const onTrialNow = ADD_ON_KEYS.filter((key) => trying(key) && !basket.includes(key));
  const count = mine.length + onTrialNow.length + basket.length;
  const pieces = [
    mine.length > 5 ? t("All {n} extras", { n: mine.length }) : names(mine),
    onTrialNow.length ? t("Trying {names}", { names: names(onTrialNow) }) : "",
    basket.length ? t("Adding {names}", { names: names(basket) }) : "",
  ].filter(Boolean);
  const title = web ? t("Your pick") : t("Your plan");
  const says = count ? t("Mix from any tab. Everything you add works together.") : t("Just the free QR menu so far. Add from any tab.");

  const chip = "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium";
  const chips = (
    <div className="flex flex-wrap gap-2">
      <span className={cn(chip, "bg-emerald-100 text-emerald-950")}>
        <QrCode className="size-4" aria-hidden />
        {t("QR menu, free")}
      </span>
      {(mine.length > 5 ? [t("All {n} extras", { n: mine.length })] : mine.map((key) => t(ADD_ONS[key].name))).map((name) => (
        <span key={name} className={cn(chip, "bg-emerald-100 text-emerald-950")}>
          <Check className="size-4" aria-hidden />
          {name}
        </span>
      ))}
      {onTrialNow.map((key) => (
        <span key={key} className={cn(chip, "bg-amber-100 text-amber-950")}>
          {t("{name}, free till {date}", { name: t(ADD_ONS[key].name), date: formatDate(addOns[key]!.trialEndsAt!) })}
        </span>
      ))}
      {basket.map((key) => (
        <button key={key} type="button" disabled={busy} onClick={() => onToggle(key)} aria-label={t("Remove {name}", { name: t(ADD_ONS[key].name) })} className={cn(chip, "border border-primary bg-brand-tint text-brand-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/40 pointer-coarse:min-h-11")}>
          {t(ADD_ONS[key].name)}
          <X className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );

  const untried = web ? [] : shelfKeys(shelf).filter((key) => canTry(key, addOns, modules) && !basket.includes(key));

  return (
    <div className="[overflow-anchor:none]">
      {/* Cards pass behind the slim line and the tabs, not between them. */}
      <div aria-hidden className={cn("sticky z-5 h-0", web ? "top-16" : "top-14 lg:top-0")}>
        {gone ? <div className={cn("absolute -inset-x-1 -top-2 h-32", web ? "bg-[#f3efe7]" : "bg-background")} /> : null}
      </div>
      {/* The same box as one slim line, once the full one has scrolled away. */}
      <div className={cn("sticky z-20 h-0", web ? "top-16" : "top-14 lg:top-0")}>
        <div className={cn("absolute inset-x-0 top-1.5 transition-[opacity,translate] duration-200", gone ? "opacity-100" : "invisible -translate-y-3 opacity-0")}>
          <div className="rounded-2xl border border-brand/40 bg-card shadow-lg">
            <button type="button" onClick={() => setLineOpen(!lineOpen)} aria-expanded={lineOpen} className="flex min-h-11 w-full items-center gap-2 rounded-2xl px-3.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <ShoppingBasket className="size-4 shrink-0 text-primary" aria-hidden />
              <b className="shrink-0">{title}</b>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{lineOpen ? null : pieces.join(" + ") || t("Free QR menu")}</span>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-tint text-xs font-bold text-brand-ink">{count}</span>
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", lineOpen && "rotate-180")} aria-hidden />
            </button>
            {lineOpen && gone ? (
              <div className="space-y-3 px-3.5 pb-3.5">
                <p className="text-sm text-muted-foreground">{says}</p>
                {chips}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <section ref={box} aria-label={title} className={cn(CARD, "scroll-mt-20 space-y-3 px-4 py-4 sm:px-5")}>
        <div>
          <h2 className="font-heading text-xl font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{says}</p>
        </div>
        {chips}
      </section>

      <div role="group" aria-label={t("Extras")} className={cn("sticky z-10 mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-stone-200 p-1", web ? "top-[7.5rem]" : "top-[6.9rem] lg:top-[3.4rem]")}>
        {SHELF_KEYS.map((key) => {
          const all = shelfKeys(key);
          const added = all.filter((k) => settled(k) || trying(k) || basket.includes(k)).length;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={shelf === key}
              onClick={() => {
                setShelf(key);
                if (gone) box.current?.scrollIntoView({ block: "start" });
              }}
              className={cn(
                "min-h-14 rounded-xl px-1.5 py-1.5 text-center leading-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                shelf === key ? "bg-card shadow-sm" : "text-foreground/80",
              )}
            >
              <span className="block font-heading text-base font-bold sm:text-lg">{t(SHELVES[key].name)}</span>
              <span className="block text-xs text-stone-600 sm:text-sm">
                {added === all.length ? t("All {n} added", { n: added }) : added ? t("{n} of {all} added", { n: added, all: all.length }) : t("{n} to pick from", { n: all.length })}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl leading-tight font-semibold text-balance sm:text-2xl">{t(SHELVES[shelf].title)}</h2>
          <p className="text-sm text-muted-foreground">{t(SHELVES[shelf].note)}</p>
        </div>
        {web ? (
          <div role="radiogroup" aria-label={t("Billing cycle")} className="flex w-full rounded-full border border-border bg-card p-1 text-sm sm:w-auto">
            {(["monthly", "halfyear"] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cycle === c}
                onClick={() => web.onCycle(c)}
                className={cn("min-h-10 grow rounded-full px-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50", cycle === c ? "bg-foreground text-background" : "text-muted-foreground")}
              >
                {c === "monthly" ? t("Monthly") : t("Pay for {paid} months, get {n}", { paid: 5, n: 6 })}
              </button>
            ))}
          </div>
        ) : untried.length > 1 ? (
          <Button variant="outline" disabled={busy} onClick={() => onTrial?.(untried)} className="h-auto min-h-11 w-full shrink bg-card py-2 whitespace-normal sm:w-auto">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {t("Try all {n} free for {d} days", { n: untried.length, d: TRIAL_DAYS })}
          </Button>
        ) : null}
      </div>

      <div className={cn("grid gap-4 md:grid-cols-2", shelf !== "grow" && "lg:grid-cols-3")}>
        {shelfKeys(shelf).map((key) => (
          <ExtraCard key={key} extra={key} addOns={addOns} modules={modules} basket={basket} web={Boolean(web)} online={online === true} busy={busy === true} onToggle={onToggle} onTrial={onTrial} />
        ))}
      </div>

      <Deal shelf={shelf} addOns={addOns} modules={modules} offer={offer} basket={basket} busy={busy} web={Boolean(web)} onDeal={onDeal} />

      <details open={Boolean(web)} className={cn(CARD, "group mt-6")}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-3xl px-5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
          {t("All prices on one page")}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-x-8 gap-y-4 px-5 md:grid-cols-3">
          {SHELF_KEYS.map((key) => (
            <div key={key}>
              <h3 className="pb-2 font-heading text-lg font-semibold">{t(SHELVES[key].name)}</h3>
              <dl className="text-sm">
                {shelfKeys(key).map((k) => (
                  <div key={k} className="flex justify-between gap-3 border-t border-border py-2">
                    <dt>{t(ADD_ONS[k].name)}</dt>
                    <dd className="font-semibold tabular-nums">{formatRupees(ADD_ONS[k].monthly)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
        <p className="px-5 pt-3 pb-5 text-sm text-muted-foreground">{t("Prices are for one month. Any 2 together: 10% off. Any 3 or more: 20% off. The QR menu is free.")}</p>
      </details>
    </div>
  );
}

function Tell({ tone, icon: Icon, title, children }: { tone: "good" | "off"; icon: typeof Lock; title: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex gap-2.5 rounded-2xl border px-3 py-2.5 text-sm", tone === "good" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-border bg-muted text-foreground")}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "good" && "text-emerald-700")} aria-hidden />
      <p>
        <b className="block">{title}</b>
        {children}
      </p>
    </div>
  );
}

function ExtraCard({ extra: key, addOns, modules, basket, web, online, busy, onToggle, onTrial }: Pick<ShelvesProps, "addOns" | "modules" | "basket" | "onToggle" | "onTrial"> & { extra: AddOnKey; web: boolean; online: boolean; busy: boolean }) {
  const [more, setMore] = useState(false);
  const addOn = ADD_ONS[key];
  const name = t(addOn.name);
  const state = addOns[key];
  const phase = addOnPhase(state);
  const have = isSettled(key, addOns, modules);
  const inBasket = basket.includes(key);
  const free = !web && canTry(key, addOns, modules);
  const missing = needsOf(key).filter((need) => !isSettled(need, addOns, modules) && !basket.includes(need));
  const renew = online && canRenew(state);
  const another = key === "branches" && phase === "paid" && !renew && placesAllowed(modules, addOns) < MAX_PLACES;
  const canAdd = !have || renew || another;
  const open = have || phase === "trial";

  return (
    <article className={cn(CARD, "flex flex-col overflow-hidden", inBasket && "ring-2 ring-primary")}>
      <AddOnScene addOn={key} />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-heading text-xl leading-tight font-semibold">{name}</h3>
          <p className="shrink-0 text-right leading-tight">
            <span className="text-lg font-bold">{formatRupees(addOn.monthly)}</span>
            <span className="text-sm text-muted-foreground">{t("/month")}</span>
          </p>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t(addOn.tagline)}</p>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="mt-1 flex min-h-10 items-center gap-1 self-start rounded-lg text-sm font-semibold text-brand-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/40 pointer-coarse:min-h-11 lg:hidden">
          {t("What you get")}
          <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} aria-hidden />
        </button>
        <ul className={cn("mb-3 space-y-1.5 text-sm text-stone-600 lg:mt-3 lg:block", !more && "hidden")}>
          {addOn.features.map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              {t(feature)}
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-2.5">
          {missing.length && !have ? (
            <p className="text-sm font-semibold text-brand-ink">{t("Needs {names} too, {amount}", { names: names(missing), amount: formatRupees(missing.reduce((sum, need) => sum + ADD_ONS[need].monthly, 0)) })}</p>
          ) : null}
          {have ? (
            <Tell tone="good" icon={CircleCheck} title={state?.paidUntil && phase === "paid" ? t("Active till {date}", { date: formatDate(state.paidUntil) }) : t("On your plan")}>
              {key === "branches" && phase === "paid" ? t("For {n} restaurants.", { n: placesAllowed(modules, addOns) }) : t("You have this.")}
            </Tell>
          ) : phase === "trial" ? (
            <Tell tone="good" icon={CircleCheck} title={t("Free till {date}", { date: formatDate(state!.trialEndsAt!) })}>
              {inBasket ? t("Your paid time starts after that.") : t("Nothing to pay. Then it turns off, unless you keep it.")}
            </Tell>
          ) : phase === "expired" ? (
            <Tell tone="off" icon={Lock} title={state?.paidUntil ? t("Your paid time ended") : t("Free trial ended")}>
              {t("Add it to switch it back on.")}
            </Tell>
          ) : free ? (
            <p className="text-sm text-muted-foreground">{t("{n} days free. No card needed.", { n: TRIAL_DAYS })}</p>
          ) : null}
          <div className="flex gap-2">
            {open ? (
              <Link href={FIRST_STEP[key].href} aria-label={t("Open {name}", { name })} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-11 flex-1 shrink px-2 py-2 leading-tight whitespace-normal")}>
                {t("Open")}
              </Link>
            ) : free && !inBasket ? (
              <Button variant="outline" disabled={busy} aria-label={`${t("Try free")}: ${name}`} onClick={() => onTrial?.([key])} className="h-auto min-h-11 flex-1 shrink px-2 py-2 leading-tight whitespace-normal">
                {t("Try free")}
              </Button>
            ) : null}
            {canAdd ? (
              <Button disabled={busy} aria-pressed={inBasket} aria-label={`${inBasket ? t("Remove") : t("Add")}: ${name}`} onClick={() => onToggle(key)} className={cn("h-auto min-h-11 flex-1 shrink px-2 py-2 leading-tight whitespace-normal", inBasket && "bg-emerald-700 hover:bg-emerald-800")}>
                {inBasket ? <Check className="size-4" aria-hidden /> : open && !another ? null : <Plus className="size-4" aria-hidden />}
                {inBasket ? t("In basket") : renew ? t("Renew") : another ? t("One more") : phase === "trial" ? t("Keep it") : t("Add")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

/** Everything up to this shelf for 6 months, at the price it really costs. */
function Deal({ shelf, addOns, modules, offer, basket, busy, web, onDeal }: Pick<ShelvesProps, "addOns" | "modules" | "offer" | "basket" | "busy" | "onDeal"> & { shelf: Shelf; web: boolean }) {
  const [now] = useState(() => Date.now());
  const reach = SHELF_KEYS.slice(0, SHELF_KEYS.indexOf(shelf) + 1);
  const left = ADD_ON_KEYS.filter((key) => reach.includes(ADD_ONS[key].shelf) && !isSettled(key, addOns, modules));
  if (left.length < 2 || left.every((key) => basket.includes(key))) return null;
  const time = basketTime(left, "halfyear", offer, { addOns, modules }, now);
  const deal = quoteBasket(left, "halfyear", offer, time);
  if (deal.saved <= 0) return null;
  const owned = ADD_ON_KEYS.some((key) => isSettled(key, addOns, modules));
  const what =
    left.length < 3
      ? names(left)
      : owned
        ? t("All {n} you don’t have yet", { n: left.length })
        : shelf === "daily"
          ? t("All of Daily work")
          : shelf === "grow"
            ? t("Daily work and Grow")
            : t("Everything we make");
  return (
    <section className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4 rounded-3xl bg-emerald-100 p-5 text-emerald-950 sm:p-6">
      <DiscountBadge percent={deal.percentOff} className="size-22" />
      <div className="min-w-0 flex-1 basis-40">
        <h2 className="font-heading text-xl leading-tight font-bold text-balance">
          {time.join === undefined ? t("{what} for {n} months", { what, n: deal.months }) : t("{what}, till {date}", { what, date: formatDate(time.until) })}
        </h2>
        <p className="mt-1">
          <s className="text-emerald-950/75">{formatRupees(deal.full)}</s> <span className="text-2xl font-bold">{formatRupees(deal.total)}</span>
        </p>
        <p className="text-sm font-semibold">{t("You save {amount}", { amount: formatRupees(deal.saved) })}</p>
      </div>
      <Button disabled={busy} onClick={() => onDeal(left)} className="h-auto min-h-12 w-full shrink rounded-2xl bg-emerald-800 py-2 whitespace-normal px-6 text-base hover:bg-emerald-900 sm:w-auto">
        {web ? t("Add all {n}", { n: left.length }) : t("Get this deal")}
      </Button>
    </section>
  );
}

/** What is in the basket and what it costs, always in reach. */
export function BasketBar({ count, quote, until, className, action }: { count: number; quote: BasketQuote; /** Set when it joins paid time that already runs. */ until?: string; className?: string; action: { label: string; href: string } | { label: string; onClick: () => void } }) {
  const inside = (
    <>
      <span key={count} className="mm-pop relative grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-foreground">
        <ShoppingBasket className="size-5" aria-hidden />
        <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold">{count}</span>
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-bold tabular-nums sm:text-lg">
          {until
            ? t("{amount} till {date}", { amount: formatRupees(quote.total), date: formatDate(until) })
            : quote.months > 1
              ? t("{amount} for {n} months", { amount: formatRupees(quote.total), n: quote.months })
              : `${formatRupees(quote.total)}${t("/month")}`}
        </span>
        <span className="block truncate text-sm text-brand-soft">
          {quote.saved > 0
            ? t("You save {amount}", { amount: formatRupees(quote.saved) })
            : quote.nextDiscountRate
              ? t("Add 1 more to save {pct}%", { pct: Math.round(quote.nextDiscountRate * 100) })
              : t("Your basket")}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold sm:text-base">
        {action.label}
        <ChevronRight className="size-5" aria-hidden />
      </span>
    </>
  );
  const look = "mm-sheet-up pointer-events-auto mx-auto flex h-16 w-full max-w-xl items-center gap-3 rounded-2xl bg-foreground pr-4 pl-3 text-left text-white shadow-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
  return (
    <div className={cn("pointer-events-none fixed inset-x-0 z-30 px-3 pb-3 sm:px-6", className)}>
      {"href" in action ? <a href={action.href} className={look}>{inside}</a> : <button type="button" onClick={action.onClick} className={look}>{inside}</button>}
    </div>
  );
}
