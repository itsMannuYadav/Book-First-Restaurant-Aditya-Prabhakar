"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Armchair,
  ArrowUpRight,
  ClipboardList,
  Copy,
  Palette,
  Printer,
  Receipt,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MenuPreview } from "@/components/shared/menu-preview";
import { SetupChecklist } from "@/features/dashboard/components/setup-checklist";
import { PlanNudge } from "@/features/dashboard/components/plan-nudge";
import { FirstBill } from "@/features/dashboard/components/first-bill";
import { CashAlert } from "@/features/cash/components/cash-alert";
import { NewFeedback } from "@/features/feedback/components/new-feedback";
import { StockLow } from "@/features/stock/components/stock-low";
import { PlaceClosed } from "@/features/branches/components/place-closed";
import { BranchSales } from "@/features/branches/components/branch-sales";
import { istDay } from "@/features/reports/lib/days";
import { SalesToday } from "@/features/reports/components/sales-today";
import { MenuToday } from "@/features/dashboard/components/menu-today";
import { InsightsPanel } from "@/features/dashboard/components/insights-panel";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { isOwnerAwaitingApproval } from "@/features/auth/components/pending-approval-banner";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { toPreviewDishes } from "@/lib/menu/preview";
import { usePlatform } from "@/lib/platform/use-platform";
import { cn } from "@/lib/utils";
import type { MenuItemRecord, ModuleKey } from "@/types";
import { t } from "@/lib/i18n/owner";

const ACTIONS: Array<{
  title: string;
  href: string;
  icon: typeof ClipboardList;
  module: ModuleKey;
}> = [
  { title: "Take an order", href: ROUTES.tables, icon: Armchair, module: "orders" },
  { title: "Orders", href: ROUTES.orders, icon: ClipboardList, module: "orders" },
  { title: "New bill", href: ROUTES.billingNew, icon: Receipt, module: "billing" },
  { title: "Dishes & prices", href: ROUTES.menuItems, icon: UtensilsCrossed, module: "menu" },
  { title: "Print QR cards", href: ROUTES.qr, icon: Printer, module: "menu" },
  { title: "Change theme", href: ROUTES.themes, icon: Palette, module: "menu" },
  { title: "Restaurant details", href: ROUTES.restaurant, icon: Store, module: "menu" },
];

export default function DashboardHomePage() {
  const { restaurant, branches, loading, refresh } = useOwnerRestaurant();
  const { profile, hasModule } = useAuth();
  const platform = usePlatform();
  const [today] = useState(() => istDay(new Date()));
  const restaurantId = restaurant?.id;
  const [items, setItems] = useState<MenuItemRecord[] | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    listMenuItems(restaurantId)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch(() => {
        // The checklist and preview are guides: leave them out if this fails.
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  const showMenu = hasModule("menu");
  const actions = ACTIONS.filter((action) => hasModule(action.module));
  const live = restaurant?.status === "published";
  const awaitingApproval = isOwnerAwaitingApproval({
    accountStatus: profile?.accountStatus,
    approvalStatus: restaurant?.approvalStatus,
  });

  async function copyLink() {
    if (!restaurant) return;
    await navigator.clipboard.writeText(`${window.location.origin}${ROUTES.publicMenu(restaurant.slug)}`);
    toast.success(t("Link copied"));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 font-heading text-[1.75rem] leading-tight font-semibold tracking-tight break-words text-foreground md:text-3xl">
          {restaurant?.name ?? t("Dashboard")}
        </h1>
        {restaurant && showMenu ? (
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold",
              live ? "bg-emerald-100 text-emerald-900" : "bg-foreground/8 text-foreground",
            )}
          >
            <span className={cn("size-2 rounded-full", live ? "bg-emerald-600" : "bg-foreground/40")} aria-hidden />
            {live ? t("Live") : t("Draft")}
          </span>
        ) : null}
      </div>

      {restaurant ? <PlaceClosed restaurant={restaurant} branches={branches} /> : null}
      {/* Comes back with the launch offer once the menu goes live. */}
      {restaurant ? <PlanNudge key={restaurant.status} /> : null}
      {restaurant && hasModule("billing") ? <SalesToday restaurant={restaurant} /> : null}
      {restaurant && hasModule("billing") && hasModule("branches") ? <BranchSales title={t("All branches today")} branches={branches} openId={restaurant.id} from={today} to={today} /> : null}
      {restaurant && hasModule("khata") ? <CashAlert restaurantId={restaurant.id} currency={restaurant.currency} /> : null}
      {restaurant && hasModule("orders") && hasModule("billing") ? <FirstBill key={restaurant.id} restaurantId={restaurant.id} /> : null}
      {restaurant && hasModule("reports") ? <NewFeedback key={`said:${restaurant.id}`} restaurantId={restaurant.id} /> : null}
      {restaurant && hasModule("stock") ? <StockLow restaurantId={restaurant.id} /> : null}

      {restaurant && showMenu && items ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
          <div className="space-y-6">
            <SetupChecklist restaurant={restaurant} items={items} awaitingApproval={awaitingApproval} onPublished={() => void refresh()} />
            <MenuToday restaurant={restaurant} items={items} />
            <QuickActions actions={actions} />
          </div>
          <aside aria-label={t("Guest menu link")} className="mx-auto w-full max-w-[17rem]">
            <MenuPreview
              theme={restaurant.theme}
              name={restaurant.name}
              tagline={restaurant.tagline}
              logoUrl={restaurant.logoUrl}
              currency={restaurant.currency}
              dishes={toPreviewDishes(items, platform)}
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                href={ROUTES.publicMenu(restaurant.slug)}
                target="_blank"
                className={cn(buttonVariants({ variant: "outline" }), "px-2")}
              >
                {t("Open menu")}
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={() => void copyLink()}
                className={cn(buttonVariants({ variant: "outline" }), "px-2")}
              >
                <Copy className="size-4" aria-hidden />
                {t("Copy link")}
              </button>
            </div>
          </aside>
        </div>
      ) : restaurant && showMenu ? (
        <Skeleton className="h-80 w-full rounded-2xl" />
      ) : (
        <QuickActions actions={actions} />
      )}

      {restaurant && showMenu ? (
        <InsightsPanel restaurantId={restaurant.id} showOrders={hasModule("orders")} isLive={live} />
      ) : null}
    </div>
  );
}

function QuickActions({ actions }: { actions: typeof ACTIONS }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {actions.slice(0, 4).map((action) => {
        const Icon = action.icon;
        return (
          <li key={action.href}>
            <Link
              href={action.href}
              className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-sm font-semibold text-foreground transition-colors outline-none hover:border-brand/50 hover:bg-brand-tint/50 focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <Icon className="size-5 text-primary" aria-hidden />
              {t(action.title)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
