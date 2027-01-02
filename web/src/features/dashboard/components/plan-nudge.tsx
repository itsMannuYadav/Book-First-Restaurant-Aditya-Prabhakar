"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { Offer } from "@/constants/offers";
import { ROUTES } from "@/constants/routes";
import { OfferCard } from "@/features/plan/components/offer-card";
import { fetchPlan } from "@/features/plan/lib/plan-client";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

/** The offer that is open, on the page owners see first. Nothing without a deadline. */
export function PlanNudge() {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let gone = false;
    fetchPlan().then((state) => gone || setOffer(state.offer ?? null), () => {});
    return () => {
      gone = true;
    };
  }, [asked]);
  if (!offer?.endsAt) return null;
  return (
    <OfferCard offer={offer} onEnd={() => setAsked((n) => n + 1)}>
      <Link href={ROUTES.plan} className={cn(buttonVariants({ size: "lg" }), "mt-4 bg-brand text-foreground hover:bg-brand-soft")}>
        {t("See extras")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </OfferCard>
  );
}
