"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { listCategories } from "@/lib/supabase/categories";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/types";
import { t } from "@/lib/i18n/owner";

/** Dishes needed before a menu feels "real" to guests. */
const MIN_DISHES = 3;

type Step = {
  id: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  done: boolean;
};

function buildSteps(
  restaurant: Restaurant,
  counts: { categories: number; items: number },
  awaitingApproval: boolean,
): Step[] {
  // Opening hours come pre-set, so they don't count as the owner's details.
  const hasDetails = Boolean(
    restaurant.address?.trim() || restaurant.phone?.trim(),
  );
  return [
    {
      id: "details",
      title: t("Add your restaurant details"),
      body: t("Address, phone and opening hours so guests know where and when."),
      href: ROUTES.restaurant,
      cta: t("Add details"),
      done: hasDetails,
    },
    {
      id: "category",
      title: t("Create your first category"),
      body: t("Starters, Mains, Drinks — the sections guests scroll through."),
      href: ROUTES.categories,
      cta: t("Add a category"),
      done: counts.categories > 0,
    },
    {
      id: "dishes",
      title: t("Add at least {n} dishes", { n: MIN_DISHES }),
      body: t("Name, price and a veg tag. Photos make dishes sell faster."),
      href: ROUTES.menuItems,
      cta: t("Add dishes"),
      done: counts.items >= MIN_DISHES,
    },
    {
      id: "publish",
      title: t("Publish your menu"),
      body: awaitingApproval
        ? t("Unlocks once our team approves your account — usually soon after sign-up.")
        : t("Switch your restaurant from Draft to Published so guests can see it."),
      href: ROUTES.restaurant,
      cta: awaitingApproval ? t("Waiting for approval") : t("Publish"),
      done: restaurant.status === "published",
    },
    {
      id: "qr",
      title: t("Print your QR code"),
      body: t("Download it and place it on tables, the counter and takeaway bags."),
      href: ROUTES.qr,
      cta: t("Get QR code"),
      // Can't track printing; mark done once live so the list can complete.
      done: restaurant.status === "published",
    },
  ];
}

export function SetupChecklist({
  restaurant,
  awaitingApproval,
}: {
  restaurant: Restaurant;
  awaitingApproval: boolean;
}) {
  const [counts, setCounts] = useState<{
    categories: number;
    items: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCategories(restaurant.id), listMenuItems(restaurant.id)])
      .then(([categories, items]) => {
        if (!cancelled) {
          setCounts({ categories: categories.length, items: items.length });
        }
      })
      .catch(() => {
        // Checklist is a guide, not critical — hide it if counts fail.
        if (!cancelled) setCounts(null);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurant.id]);

  if (!counts) return null;

  const steps = buildSteps(restaurant, counts, awaitingApproval);
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const nextStep = steps.find((s) => !s.done);
  const percent = Math.round((doneCount / steps.length) * 100);

  return (
    <section
      aria-labelledby="setup-title"
      className="mt-6 rounded-3xl border border-[#14110e]/8 bg-white p-4 shadow-sm sm:mt-8 sm:p-7"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="setup-title"
            className="font-[family-name:var(--font-serif-display)] text-xl font-bold text-[#14110e] sm:text-2xl"
          >
            {t("Get your menu live")}
          </h2>
          <p className="mt-1 text-sm text-[#7a7164]">
            {t("{done} of {total} done. Finish these and your guests can start scanning.", { done: doneCount, total: steps.length })}
          </p>
        </div>
        <span className="text-sm font-semibold text-[#14110e]">
          {percent}%
        </span>
      </div>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-[#14110e]/8"
        role="progressbar"
        aria-label={t("Setup progress")}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#c4a35a] to-[#e6c875] transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-4 space-y-1 sm:mt-6 sm:space-y-2">
        {steps.map((step) => {
          const isNext = step.id === nextStep?.id;
          const blocked = step.id === "publish" && awaitingApproval && !step.done;
          return (
            <li
              key={step.id}
              className={cn(
                // Phones: the button wraps under the text, lined up with it,
                // so the text keeps the full width.
                "flex flex-wrap items-start gap-x-3 gap-y-2.5 rounded-2xl px-3 transition-colors sm:flex-nowrap sm:gap-4",
                step.done ? "py-1.5" : "py-3",
                isNext && "bg-[#f6f1e8]",
              )}
            >
              <span
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-full border",
                  step.done ? "mt-0.5 size-5" : "mt-0.5 size-6",
                  step.done
                    ? "border-[#14110e] bg-[#14110e] text-[#e6c875]"
                    : "border-[#14110e]/20 bg-white",
                )}
                aria-hidden
              >
                {step.done ? <Check className="size-3" /> : null}
              </span>
              <div className="min-w-0 flex-1 basis-[calc(100%-2.25rem)] sm:basis-auto">
                <p
                  className={cn(
                    step.done ? "text-sm" : "font-medium",
                    step.done
                      ? "text-[#8a8173] line-through decoration-[#14110e]/20"
                      : "text-[#14110e]",
                  )}
                >
                  {step.title}
                  <span className="sr-only">
                    {step.done ? ` (${t("done")})` : ` (${t("to do")})`}
                  </span>
                </p>
                {!step.done ? (
                  <p className="mt-0.5 text-sm text-[#7a7164]">{step.body}</p>
                ) : null}
              </div>
              {!step.done && !blocked ? (
                <Link
                  href={step.href}
                  className={cn(
                    "ml-9 inline-flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-sm font-medium transition-colors active:scale-95 sm:ml-0 sm:px-3.5 sm:py-1.5",
                    isNext
                      ? "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]"
                      : "text-[#14110e] hover:bg-[#14110e]/5",
                  )}
                >
                  {step.cta}
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
