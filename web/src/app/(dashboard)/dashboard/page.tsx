"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  ClipboardList,
  Layers3,
  QrCode,
  Receipt,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanBadge } from "@/components/shared/plan-badge";
import { SetupChecklist } from "@/features/dashboard/components/setup-checklist";
import { InsightsPanel } from "@/features/dashboard/components/insights-panel";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { cn } from "@/lib/utils";
import type { ModuleKey } from "@/types";
import { t } from "@/lib/i18n/owner";

const actions: Array<{
  title: string;
  body: string;
  href: string;
  icon: typeof ClipboardList;
  module?: ModuleKey;
}> = [
  {
    title: "Orders",
    body: "Confirm, decline, and complete dine-in tickets.",
    href: ROUTES.orders,
    icon: ClipboardList,
    module: "orders",
  },
  {
    title: "Billing",
    body: "Raise and track customer invoices.",
    href: ROUTES.billing,
    icon: Receipt,
    module: "billing",
  },
  {
    title: "Restaurant",
    body: "Name, hours, address, pin, and tables.",
    href: ROUTES.restaurant,
    icon: Store,
    module: "menu",
  },
  {
    title: "Categories",
    body: "Sections guests scroll through.",
    href: ROUTES.categories,
    icon: Layers3,
    module: "menu",
  },
  {
    title: "Menu Items",
    body: "Dishes, prices, tags, and badges.",
    href: ROUTES.menuItems,
    icon: UtensilsCrossed,
    module: "menu",
  },
  {
    title: "QR Code",
    body: "Share the link guests scan.",
    href: ROUTES.qr,
    icon: QrCode,
    module: "menu",
  },
];

export default function DashboardHomePage() {
  const { restaurant, loading } = useOwnerRestaurant();
  const { profile, hasModule } = useAuth();

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-5 w-80" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      </div>
    );
  }

  const visibleActions = actions.filter((a) => !a.module || hasModule(a.module));
  const showMenu = hasModule("menu");

  const statusLabel =
    restaurant?.status === "published"
      ? t("Live")
      : restaurant?.status === "draft"
        ? t("Draft")
        : t("Setup");

  const awaitingApproval =
    profile?.accountStatus === "pending" ||
    restaurant?.approvalStatus === "pending" ||
    restaurant?.approvalStatus === "rejected";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-[#8a8173] uppercase">
            {t("Workspace")}
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-serif-display)] text-4xl font-bold tracking-tight text-[#14110e]">
            {restaurant?.name ?? t("Dashboard")}
          </h1>
          <p className="mt-2 text-[#7a7164]">
            {awaitingApproval
              ? t("Build your menu while you wait — publishing unlocks after team approval.")
              : showMenu
                ? t("Keep your digital menu polished and ready to share.")
                : t("Raise and track customer bills from here.")}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="rounded-full border border-[#14110e]/10 bg-white px-3 py-1.5 text-sm text-[#5c554a]">
            {awaitingApproval ? (
              <>
                {t("Approval")} ·{" "}
                <span className="font-semibold text-amber-800">{t("Pending")}</span>
              </>
            ) : (
              <>
                {t("Status")} ·{" "}
                <span className="font-semibold text-[#14110e]">
                  {statusLabel}
                </span>
              </>
            )}
          </div>
          {profile ? (
            <div className="flex items-center gap-1.5">
              <PlanBadge preset={profile.modulePreset} />
              <span className="text-xs text-[#8a8173]">
                {t("Managed by the DineFirst team")}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {restaurant && showMenu ? (
        <SetupChecklist
          restaurant={restaurant}
          awaitingApproval={awaitingApproval}
        />
      ) : null}

      {restaurant && showMenu ? (
        <InsightsPanel
          showOrders={hasModule("orders")}
          isLive={restaurant.status === "published"}
        />
      ) : null}

      {restaurant && showMenu ? (
        <div className="mt-8 overflow-hidden rounded-3xl border border-[#14110e]/8 bg-[#14110e] px-6 py-6 text-[#f4efe6] shadow-[0_20px_50px_rgba(20,17,14,0.12)] sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-[#c9b896]">{t("Guest menu link")}</p>
              <p className="mt-1 font-[family-name:var(--font-serif-display)] text-2xl font-semibold">
                /m/{restaurant.slug}
              </p>
            </div>
            <Link
              href={ROUTES.publicMenu(restaurant.slug)}
              target="_blank"
              className={cn(
                buttonVariants({ size: "lg" }),
                "gap-2 bg-[#e6c875] text-[#14110e] hover:bg-[#f0d78a]",
              )}
            >
              {t("Open menu")}
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {visibleActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.href}
              href={action.href}
              className="group rounded-3xl border border-[#14110e]/8 bg-white/70 p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#14110e]/15 hover:shadow-md"
            >
              <div className="flex size-10 items-center justify-center rounded-2xl bg-[#14110e]/5 text-[#14110e] transition-colors group-hover:bg-[#14110e] group-hover:text-[#e6c875]">
                <Icon className="size-5" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#14110e]">
                {t(action.title)}
              </h2>
              <p className="mt-1 text-sm text-[#7a7164]">{t(action.body)}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
