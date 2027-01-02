"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ADD_ONS, TRIAL_DAYS, formatRupees } from "@/constants/plan";
import { ADD_ON_ICONS, AddOnScene } from "@/features/plan/components/add-on-scene";
import { Confetti } from "@/features/plan/components/confetti";
import { formatDate } from "@/features/plan/lib/dates";
import { FIRST_STEP } from "@/features/plan/lib/first-step";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

/** What they picked, and everything that came on with it. */
export type Gift = { keys: AddOnKey[]; on: AddOnKey[]; until: string };

const names = (keys: AddOnKey[]) => keys.map((key) => t(ADD_ONS[key].name)).join(", ");

/** The price falls to zero in front of them. */
function useFallToZero(from: number): number {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const done = window.setTimeout(() => setShown(0));
      return () => window.clearTimeout(done);
    }
    const start = performance.now() + 450;
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - start) / 800));
      setShown(Math.round(from * (1 - part) ** 3));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    // A page in the background draws no frames: never leave a price standing.
    const end = window.setTimeout(() => setShown(0), 1600);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(end);
    };
  }, [from]);
  return shown;
}

function Ticket({ worth, until }: { worth: number; until: string }) {
  const shown = useFallToZero(worth);
  return (
    <div className="grid grid-cols-2 items-end rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50 px-4 py-3.5 text-left text-emerald-950">
      <p>
        <span className="block text-sm font-medium">{t("Price")}</span>
        <s className="text-xl font-semibold text-emerald-950/70 tabular-nums">{formatRupees(worth)}</s>
        <span className="text-sm text-emerald-950/70">{t("/month")}</span>
      </p>
      <p className="text-right">
        <span className="block text-sm font-medium">{t("You pay")}</span>
        <span className="sr-only">₹0</span>
        <span aria-hidden className={cn("block font-heading text-[2.75rem] leading-none font-extrabold text-emerald-700 tabular-nums", shown === 0 && "mm-pop")}>{formatRupees(shown)}</span>
      </p>
      <p className="col-span-2 mt-2.5 border-t border-emerald-300 pt-2.5 text-center">{t("{n} days free, till {date}", { n: TRIAL_DAYS, date: formatDate(until) })}</p>
    </div>
  );
}

/** A trial just started. It should feel like being handed something. */
export function TrialGift({ gift, onClose }: { gift: Gift | null; onClose: () => void }) {
  const first = gift?.keys[0];
  const one = gift?.keys.length === 1;
  const also = gift?.on.filter((key) => !gift.keys.includes(key)) ?? [];
  return (
    <Dialog open={gift !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      {gift && first ? (
        <DialogContent showCloseButton={false} className="max-h-[94dvh] gap-3 overflow-x-hidden overflow-y-auto rounded-3xl px-5 pt-0 pb-4 text-center">
          <Confetti />
          {one ? (
            <AddOnScene addOn={first} className="-mx-5 h-36" />
          ) : (
            <div aria-hidden className="-mx-5 flex h-36 items-center justify-center gap-3 bg-brand-tint">
              {gift.keys.slice(0, 5).map((key) => {
                const Icon = ADD_ON_ICONS[key];
                return (
                  <span key={key} className="mm-drop-in grid size-12 place-items-center rounded-full bg-primary text-white">
                    <Icon className="size-6" />
                  </span>
                );
              })}
            </div>
          )}
          <DialogTitle className="mt-2 pr-0 text-[1.9rem] leading-tight text-balance">{one ? t("It’s yours, free!") : t("All {n} are yours, free!", { n: gift.keys.length })}</DialogTitle>
          <DialogDescription className="text-base">
            <b className="text-foreground">{names(gift.keys)}</b>
            {also.length ? ` ${t("with {names}, which it needs", { names: names(also) })}` : null}
          </DialogDescription>
          <Ticket worth={gift.on.reduce((sum, key) => sum + ADD_ONS[key].monthly, 0)} until={gift.until} />
          <Link href={FIRST_STEP[first].href} onClick={onClose} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-13 rounded-2xl py-2 text-center text-base whitespace-normal")}>
            {t(FIRST_STEP[first].label)}
          </Link>
          <Button variant="ghost" className="h-11" onClick={onClose}>{t("Keep looking")}</Button>
          <p className="text-sm text-muted-foreground">{t("No card needed. We’ll remind you before it ends.")}</p>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
