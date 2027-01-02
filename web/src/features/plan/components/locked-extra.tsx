"use client";

import Link from "next/link";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { ADD_ONS, TRIAL_DAYS, canTry, formatRupees, needsOf, trialUnused } from "@/constants/plan";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ADD_ON_ICONS, AddOnScene } from "@/features/plan/components/add-on-scene";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

/** An extra the owner doesn't have: one tap to try it, or its price once the trial is used. */
export function LockedExtra({ addOn: key, busy, onTry }: { addOn: AddOnKey; busy: boolean; onTry: (key: AddOnKey) => void }) {
  const { profile, modules } = useAuth();
  const addOn = ADD_ONS[key];
  const free = canTry(key, profile?.addOns ?? {}, modules);
  const needs = needsOf(key).filter((need) => !modules[need]);
  const missing = needs.map((need) => t(ADD_ONS[need].name)).join(", ");
  const ended = !trialUnused(profile?.addOns?.[key], modules[key]);
  const button = "mt-5 h-13 w-full rounded-2xl text-base whitespace-normal";
  const price = formatRupees(addOn.monthly);
  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-card shadow-[0_1px_4px_rgba(28,25,23,0.12)]">
      <AddOnScene addOn={key} className="h-36" />
      <div className="p-5 sm:p-7">
        <h1 className="font-heading text-2xl font-bold text-foreground">{t(addOn.name)}</h1>
        <p className="mt-1 text-muted-foreground">{t(addOn.tagline)}</p>
        <ul className="mt-4 space-y-2 text-sm text-foreground">
          {addOn.features.map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              {t(feature)}
            </li>
          ))}
        </ul>
        {free ? (
          <Button disabled={busy} onClick={() => onTry(key)} className={button}>
            {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {t("Try free for {n} days", { n: TRIAL_DAYS })}
          </Button>
        ) : (
          <Link href={`${ROUTES.plan}?add=${key}`} className={cn(buttonVariants(), button)}>
            {t("Add for {price}/month", { price })}
          </Link>
        )}
        {!free && missing ? (
          <p className="mt-3 text-center text-sm font-semibold text-brand-ink">
            {t("Needs {names} too, {amount}", { names: missing, amount: formatRupees(needs.reduce((sum, need) => sum + ADD_ONS[need].monthly, 0)) })}
          </p>
        ) : null}
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {free ? t("Then {price}/month, only if you keep it.", { price }) : ended ? t("Your free trial has ended. Everything you added is still saved.") : null}
          {free && missing ? ` ${t("Also turns on {names}, which it needs.", { names: missing })}` : null}
        </p>
      </div>
    </div>
  );
}

/** Inside a page that works without this extra: one line that says what it would add. Owners only. */
export function ExtraHint({ addOn: key, className }: { addOn: AddOnKey; className?: string }) {
  const { staff, loading, hasModule } = useAuth();
  if (staff || loading || hasModule(key)) return null;
  const Icon = ADD_ON_ICONS[key];
  return (
    <Link
      href={`${ROUTES.plan}?see=${key}`}
      className={cn("flex items-center gap-3 rounded-2xl border border-dashed border-brand/60 bg-card px-4 py-3 text-sm outline-none hover:bg-brand-tint/40 focus-visible:ring-3 focus-visible:ring-ring/30", className)}
    >
      <Icon className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t(ADD_ONS[key].name)}</span>
        <span className="block text-muted-foreground">{t(ADD_ONS[key].tagline)}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
