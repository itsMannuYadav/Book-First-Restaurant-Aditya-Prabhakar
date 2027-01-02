"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Celebration } from "@/features/plan/components/celebration";
import { publishRestaurant } from "@/lib/supabase/restaurants";
import { getErrorMessage } from "@/lib/supabase/errors";
import { ROUTES } from "@/constants/routes";
import { usePlatform } from "@/lib/platform/use-platform";
import { isSampleDish } from "@/lib/supabase/seed-menu";
import { cn } from "@/lib/utils";
import type { MenuItemRecord, Restaurant } from "@/types";
import { t } from "@/lib/i18n/owner";

/** Dishes needed before a menu feels "real" to guests. */
const MIN_DISHES = 3;

type Step = {
  id: string;
  title: string;
  body: string;
  href: string;
  done: boolean;
};

function buildSteps(
  restaurant: Restaurant,
  ownDishes: number,
  awaitingApproval: boolean,
  scanOn: boolean,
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
      done: hasDetails,
    },
    {
      id: "dishes",
      title: t("Add at least {n} dishes", { n: MIN_DISHES }),
      body: scanOn
        ? t("Scan your printed menu or pick from popular dishes. We add photos for you.")
        : t("Pick from popular dishes and just add your prices, or add your own."),
      href: ROUTES.menuItems,
      done: ownDishes >= MIN_DISHES,
    },
    {
      id: "publish",
      title: t("Publish your menu"),
      body: awaitingApproval
        ? t("Unlocks once our team approves your account — usually soon after sign-up.")
        : ownDishes >= MIN_DISHES
          ? t("Guests can see it as soon as you tap. You can keep changing it.")
          : t("Add your dishes first, then go live in one tap."),
      href: ROUTES.restaurant,
      done: restaurant.status === "published",
    },
    {
      id: "qr",
      title: t("Print your QR code"),
      body: t("Download it and place it on tables, the counter and takeaway bags."),
      href: ROUTES.qr,
      // Can't track printing; mark done once live so the list can complete.
      done: restaurant.status === "published",
    },
  ];
}

/** What's left before guests can scan. Hidden once the menu is live. */
export function SetupChecklist({
  restaurant,
  items,
  awaitingApproval,
  onPublished,
}: {
  restaurant: Restaurant;
  items: MenuItemRecord[];
  awaitingApproval: boolean;
  onPublished: () => void;
}) {
  const [publishing, setPublishing] = useState(false);
  const [live, setLive] = useState(false);
  // The sample dishes every account starts with aren't the owner's menu yet.
  const { scanOn } = usePlatform();
  const ownDishes = items.filter((item) => !isSampleDish(item)).length;
  const steps = buildSteps(restaurant, ownDishes, awaitingApproval, scanOn);
  const doneCount = steps.filter((s) => s.done).length;
  const menuLink = () => `${window.location.origin}${ROUTES.publicMenu(restaurant.slug)}`;
  const celebration = (
    <Celebration open={live} onClose={() => setLive(false)} title={t("Your menu is live")} body={t("Guests can open it right now. Share it, then put the QR code on your tables.")}>
      <Button
        size="lg"
        className="h-12"
        onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${restaurant.name}: ${menuLink()}`)}`, "_blank", "noopener")}
      >
        {t("Share on WhatsApp")}
      </Button>
      <Link href={ROUTES.qr} className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12")}>
        {t("Print QR cards")}
      </Link>
      <Button variant="ghost" onClick={() => setLive(false)}>{t("Later")}</Button>
    </Celebration>
  );
  if (doneCount === steps.length) return celebration;

  const nextStep = steps.find((s) => !s.done);

  async function goLive() {
    setPublishing(true);
    try {
      await publishRestaurant(restaurant.id);
      setLive(true);
      onPublished();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPublishing(false);
    }
  }

  return (
    <section
      aria-labelledby="setup-title"
      className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgba(28,25,23,0.05)] sm:p-7"
    >
      {celebration}
      <h2 id="setup-title" className="font-heading text-xl font-semibold text-foreground sm:text-2xl">
        {t("Get your menu live")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("{done} of {total} done. Finish these and your guests can start scanning.", {
          done: doneCount,
          total: steps.length,
        })}
      </p>
      <div
        className="mt-4 flex gap-1.5"
        role="progressbar"
        aria-label={t("Setup progress")}
        aria-valuenow={doneCount}
        aria-valuemin={0}
        aria-valuemax={steps.length}
      >
        {steps.map((step, i) => (
          <span
            key={step.id}
            className={cn("h-1.5 flex-1 rounded-full", i < doneCount ? "bg-emerald-600" : "bg-foreground/10")}
          />
        ))}
      </div>

      <ol className="mt-5 space-y-1">
        {steps.map((step, index) => {
          const isNext = step.id === nextStep?.id;
          const blocked = step.id === "publish" && awaitingApproval && !step.done;
          const row = (
            <>
              <span
                aria-hidden
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold",
                  step.done
                    ? "bg-emerald-600 text-white"
                    : isNext
                      ? "bg-primary text-primary-foreground"
                      : "bg-foreground/8 text-muted-foreground",
                )}
              >
                {step.done ? <Check className="size-4" strokeWidth={3} /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block font-semibold", step.done ? "text-muted-foreground" : "text-foreground")}>
                  {step.title}
                  <span className="sr-only">{step.done ? ` (${t("done")})` : ` (${t("to do")})`}</span>
                </span>
                {!step.done ? (
                  <span className="mt-0.5 block text-sm text-muted-foreground">{step.body}</span>
                ) : null}
              </span>
              {step.id === "publish" && !step.done && !blocked ? (ownDishes >= MIN_DISHES ? (
                <Button size="lg" disabled={publishing} onClick={() => void goLive()}>
                  {publishing ? t("Saving…") : t("Go live")}
                </Button>
              ) : null) : !step.done && !blocked ? (
                <ArrowRight
                  className={cn("size-5 shrink-0", isNext ? "text-primary" : "text-muted-foreground")}
                  aria-hidden
                />
              ) : null}
            </>
          );
          const rowClass = cn(
            "flex items-center gap-3.5 rounded-xl px-3 py-3",
            isNext && "bg-brand-tint",
          );
          return (
            <li key={step.id}>
              {step.done || blocked || step.id === "publish" ? (
                <div className={rowClass}>{row}</div>
              ) : (
                <Link
                  href={step.href}
                  className={cn(
                    rowClass,
                    "transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
                    !isNext && "hover:bg-muted",
                  )}
                >
                  {row}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
