"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

/** The order a new owner sets up their menu in. */
export const SETUP_FLOW = [
  { href: ROUTES.restaurant, label: "Restaurant details", cta: "Add restaurant details" },
  { href: ROUTES.categories, label: "Categories", cta: "Add categories" },
  { href: ROUTES.menuItems, label: "Menu Items", cta: "Add dishes" },
  { href: ROUTES.themes, label: "Themes", cta: "Pick a theme" },
  { href: ROUTES.qr, label: "QR Code", cta: "Get your QR code" },
] as const;

export function nextSetupStep(current: string) {
  const index = SETUP_FLOW.findIndex((step) => step.href === current);
  return index >= 0 ? SETUP_FLOW[index + 1] : undefined;
}

/**
 * "What now?" card at the end of a setup page, so owners always know the
 * next thing to do. Shows the step number to make progress visible.
 */
export function NextStepCard({
  current,
  hint,
  className,
}: {
  current: string;
  /** One line on why the next step matters. */
  hint?: string;
  className?: string;
}) {
  const index = SETUP_FLOW.findIndex((step) => step.href === current);
  const next = index >= 0 ? SETUP_FLOW[index + 1] : undefined;
  if (!next) return null;

  return (
    <aside
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-2xl border border-[#14110e]/8 bg-[#faf7f1] p-4 sm:p-5",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold tracking-wide text-[#8a8173] uppercase">
          {t("Next · step {n} of {total}", { n: index + 2, total: SETUP_FLOW.length })}
        </p>
        <p className="mt-0.5 font-semibold text-[#14110e]">{t(next.cta)}</p>
        {hint ? <p className="mt-0.5 text-sm text-[#7a7164]">{hint}</p> : null}
      </div>
      <Link
        href={next.href}
        className={cn(
          buttonVariants({ size: "lg" }),
          "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c] pointer-coarse:h-11",
        )}
      >
        {t("Continue")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </aside>
  );
}
