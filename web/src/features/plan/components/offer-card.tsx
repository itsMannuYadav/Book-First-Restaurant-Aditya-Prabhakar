"use client";

import { useEffect, useState } from "react";
import { Gift, Timer } from "lucide-react";
import { offerFestival, type Offer } from "@/constants/offers";
import { istDate } from "@/lib/menu/occasions";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const HOUR = 3_600_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Ticks every second in the last two days, and says so once when time is up. */
function useTimeLeft(endsAt: string | null, onEnd?: () => void): number | null {
  const [now, setNow] = useState(() => Date.now());
  const left = endsAt ? Math.max(0, Date.parse(endsAt) - now) : null;
  const over = left === 0;
  useEffect(() => {
    if (!endsAt) return;
    if (over) {
      onEnd?.();
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
    // onEnd is called for the offer that ended, not for each new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, over]);
  return left;
}

const whenText = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

export function offerName(offer: Offer): string {
  if (offer.kind !== "launch") return offer.kind === "trial" ? t("Free trial offer") : t("Last chance offer");
  const festival = offerFestival(istDate());
  return festival ? t("{festival} offer", { festival: t(festival) }) : t("Launch offer");
}

export function offerHeadline(offer: Offer): string {
  return offer.bonusMonths ? t("Pay for 1 month, get 2") : t("{n}% off your first month", { n: offer.percent });
}

export function OfferClock({ offer, onEnd, className }: { offer: Offer; onEnd?: () => void; className?: string }) {
  const left = useTimeLeft(offer.endsAt, onEnd);
  if (!offer.endsAt || left === null) return null;
  const ends = t("Ends {date}", { date: whenText(offer.endsAt) });
  if (left > 48 * HOUR) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", className)}>
        <Timer className="size-4" aria-hidden />
        {ends}
      </span>
    );
  }
  const seconds = Math.floor(left / 1000);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", className)}>
      <span className="sr-only">{ends}</span>
      <Timer className="size-4" aria-hidden />
      <span aria-hidden className="tabular-nums">
        {pad(Math.floor(seconds / 3600))}:{pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}
      </span>
    </span>
  );
}

/** The open offer in one line, so the Plan page starts with the plan. */
export function OfferLine({ offer, onEnd }: { offer: Offer; onEnd?: () => void }) {
  return (
    <section aria-label={offerName(offer)} className="flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-white">
      <Gift className="size-6 shrink-0 text-brand" aria-hidden />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-sm font-semibold text-brand-soft">{offerName(offer)}</p>
        <p className="font-heading text-lg font-bold text-balance">{offerHeadline(offer)}</p>
      </div>
      <OfferClock key={offer.endsAt} offer={offer} onEnd={onEnd} className="shrink-0 rounded-full bg-white/12 px-2.5 py-1" />
    </section>
  );
}

/** The one offer that is open now, at the top of the dashboard. */
export function OfferCard({ offer, onEnd, children }: { offer: Offer; onEnd?: () => void; children?: React.ReactNode }) {
  return (
    <section aria-label={offerName(offer)} className="relative overflow-hidden rounded-3xl bg-foreground p-5 text-white sm:p-6">
      <Gift className="mm-drift absolute -right-5 -bottom-6 size-32 text-brand/45 sm:right-6 sm:size-36" strokeWidth={1.25} aria-hidden />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-brand-soft">{offerName(offer)}</p>
          <OfferClock key={offer.endsAt} offer={offer} onEnd={onEnd} className="rounded-full bg-white/12 px-3 py-1" />
        </div>
        <h2 className="mt-3 max-w-[14ch] font-heading text-[2rem] leading-[1.05] font-bold text-balance sm:max-w-none sm:text-4xl">{offerHeadline(offer)}</h2>
        <p className="mt-2 max-w-[30ch] text-sm text-white/75 sm:max-w-md">
          {offer.bonusMonths ? t("On your first payment, for any extra you pick. You keep your free trial days too.") : t("On your first monthly payment. You keep your free trial days too.")}
        </p>
        {children}
      </div>
    </section>
  );
}
