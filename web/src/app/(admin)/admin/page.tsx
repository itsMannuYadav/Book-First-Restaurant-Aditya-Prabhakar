"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { MessageUsePanel } from "@/features/admin/components/message-use";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { adminFetch, AdminApiError } from "@/lib/admin/api-client";
import { ROUTES } from "@/constants/routes";
import { PRESET_LABELS } from "@/constants/modules";
import { PlanBadge } from "@/components/shared/plan-badge";
import { cn } from "@/lib/utils";
import type { ModulePreset, Restaurant } from "@/types";

type OverviewResponse = {
  pendingApprovals: number;
  suspendedOwners: number;
  totalOwners: number;
  totalRestaurants: number;
  publishedRestaurants: number;
  ownersByPreset: Record<Exclude<ModulePreset, "custom"> | "custom", number>;
  billingOwners: number;
  recentRestaurants: Array<Restaurant & { ownerEmail?: string }>;
};

const PLAN_ORDER: ModulePreset[] = [
  "core",
  "menu_only",
  "billing_only",
  "full",
  "custom",
];

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void adminFetch<OverviewResponse>("/api/admin/overview")
      .then((next) => {
        if (cancelled) return;
        startTransition(() => {
          setData(next);
          setLoading(false);
        });
      })
      .catch((err) => {
        if (cancelled) return;
        startTransition(() => {
          setError(
            err instanceof AdminApiError
              ? err.message
              : "Failed to load admin overview.",
          );
          setLoading(false);
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error ?? "No data"}
      </div>
    );
  }

  const cards = [
    {
      label: "Pending approvals",
      value: data.pendingApprovals,
      href: ROUTES.adminApprovals,
    },
    {
      label: "Suspended owners",
      value: data.suspendedOwners,
      href: ROUTES.adminOwners,
    },
    {
      label: "Published menus",
      value: data.publishedRestaurants,
      href: ROUTES.adminRestaurants,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Team console"
        description={`${data.totalOwners} owners · ${data.totalRestaurants} restaurants`}
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className="mt-2 font-heading text-3xl font-bold text-foreground">
              {card.value}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">Plans</h2>
          <span className="text-xs text-muted-foreground">
            {data.billingOwners} owner{data.billingOwners === 1 ? "" : "s"} with
            billing
          </span>
        </div>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {PLAN_ORDER.map((preset) => (
            <Link
              key={preset}
              href={`${ROUTES.adminOwners}?plan=${preset}`}
              className="rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <PlanBadge preset={preset} />
              <p className="mt-2 font-heading text-2xl font-bold text-foreground">
                {data.ownersByPreset?.[preset] ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">{PRESET_LABELS[preset]}</p>
            </Link>
          ))}
        </div>
      </div>

      <MessageUsePanel />

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">
            Recent restaurants
          </h2>
          <Link
            href={ROUTES.adminRestaurants}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            View all
          </Link>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-white">
          {data.recentRestaurants.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">No restaurants yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.recentRestaurants.map((restaurant) => (
                <li key={restaurant.id}>
                  <Link
                    href={ROUTES.adminRestaurant(restaurant.id)}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-foreground/[0.03]"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {restaurant.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        /m/{restaurant.slug}
                        {restaurant.ownerEmail
                          ? ` · ${restaurant.ownerEmail}`
                          : ""}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {restaurant.approvalStatus} · {restaurant.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
