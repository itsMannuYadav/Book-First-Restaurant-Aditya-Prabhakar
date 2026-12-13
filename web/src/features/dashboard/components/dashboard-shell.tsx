"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Languages,
  LayoutDashboard,
  ClipboardList,
  Receipt,
  Store,
  Layers3,
  UtensilsCrossed,
  Palette,
  QrCode,
  Settings,
  LogOut,
  Users,
  ShoppingBasket,
  Menu,
} from "lucide-react";
import { BRAND } from "@/constants/brand";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { cn } from "@/lib/utils";
import { MobileDrawer } from "@/components/shared/mobile-drawer";
import { PendingApprovalBanner } from "@/features/auth/components/pending-approval-banner";
import type { ModuleKey } from "@/types";
import { t } from "@/lib/i18n/owner";
import { OwnerLanguageSelect } from "@/features/dashboard/components/owner-language";
import { staffCanAccess, STAFF_ROLES } from "@/constants/staff";
import { PlanSync } from "@/features/plan/components/plan-sync";
import { OrderAlerts } from "@/features/orders/components/order-alerts";

const NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  module?: ModuleKey;
}> = [
  { href: ROUTES.dashboard, label: "Dashboard", icon: LayoutDashboard },
  { href: ROUTES.orders, label: "Orders", icon: ClipboardList, module: "orders" },
  { href: ROUTES.billing, label: "Billing", icon: Receipt, module: "billing" },
  { href: ROUTES.restaurant, label: "Restaurant", icon: Store, module: "menu" },
  { href: ROUTES.categories, label: "Categories", icon: Layers3, module: "menu" },
  { href: ROUTES.menuItems, label: "Menu Items", icon: UtensilsCrossed, module: "menu" },
  { href: ROUTES.themes, label: "Themes", icon: Palette, module: "menu" },
  { href: ROUTES.translations, label: "Languages", icon: Languages, module: "menu" },
  { href: ROUTES.qr, label: "QR Code", icon: QrCode, module: "menu" },
  { href: ROUTES.staff, label: "Staff", icon: Users, module: "staff" },
  { href: ROUTES.plan, label: "Plan & add-ons", icon: ShoppingBasket },
  { href: ROUTES.settings, label: "Settings", icon: Settings },
];

const OWNER_ONLY_NAV = new Set<string>([
  ROUTES.dashboard,
  ROUTES.restaurant,
  ROUTES.themes,
  ROUTES.staff,
  ROUTES.plan,
  ROUTES.settings,
]);

function NavLinks({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const { hasModule, staff, modules } = useAuth();
  // Owners see every page — add-ons they don't have yet carry a "Try" tag.
  // Staff see only what their role allows.
  const items = staff
    ? NAV.filter(
        (item) =>
          !OWNER_ONLY_NAV.has(item.href) &&
          staffCanAccess(staff.role, modules, item.href),
      )
    : NAV.filter((item) => item.module !== "menu" || hasModule("menu"));

  return (
    <nav className="flex flex-col gap-1" aria-label={t("Dashboard")}>
      {items.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
              active
                ? "bg-[#14110e] text-[#f4efe6] shadow-sm"
                : "text-[#5c554a] hover:bg-[#14110e]/5 hover:text-[#14110e]",
              compact && "justify-center px-2",
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-transform group-hover:scale-105",
                active ? "text-[#e6c875]" : "text-[#8a8173]",
              )}
            />
            {!compact ? t(item.label) : null}
            {!compact && !staff && item.module && item.module !== "menu" && !hasModule(item.module) ? (
              <span
                className={cn(
                  "ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase",
                  active ? "bg-[#e6c875] text-[#14110e]" : "bg-[#e6c875]/40 text-[#5c4a14]",
                )}
              >
                {t("Try")}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, signOut, staff } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  async function handleSignOut() {
    await signOut();
    router.replace(staff ? ROUTES.staffLogin : ROUTES.login);
  }

  const who = staff
    ? `${staff.name} · ${t(STAFF_ROLES[staff.role].label)}`
    : user?.email;

  // Print routes render bare — no sidebar, header, or page padding.
  if (pathname.endsWith("/print")) {
    return <>{children}</>;
  }

  const sideEffects = (
    <>
      <PlanSync />
      <OrderAlerts />
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#f3efe7]">
      {sideEffects}
      <aside className="relative hidden w-64 shrink-0 flex-col border-r border-[#14110e]/8 bg-[#faf7f1] px-4 py-6 lg:flex">
        <Link
          href={ROUTES.dashboard}
          className="mb-8 px-2 font-[family-name:var(--font-serif-display)] text-xl font-bold tracking-tight text-[#14110e]"
        >
          {BRAND.name}
        </Link>

        <div className="flex-1">
          <NavLinks />
        </div>

        <div className="mt-auto space-y-3 border-t border-[#14110e]/8 pt-4">
          <OwnerLanguageSelect />
          <p className="truncate px-2 text-xs text-[#7a7164]">{who}</p>
          <button
            type="button"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "w-full justify-start gap-2 border-[#14110e]/10",
            )}
            onClick={() => void handleSignOut()}
          >
            <LogOut className="size-4" />
            {t("Sign out")}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[#14110e]/8 bg-[#faf7f1]/90 px-4 backdrop-blur-md lg:hidden">
          <Link
            href={ROUTES.dashboard}
            className="font-[family-name:var(--font-serif-display)] text-lg font-bold"
          >
            {BRAND.name}
          </Link>
          <button
            type="button"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-label={t("Open menu")}
          >
            <Menu className="size-5" />
          </button>
        </header>

        <MobileDrawer

          open={mobileOpen}

          onClose={closeMobile}

          title={BRAND.name}

          closeLabel={t("Close menu")}

        >
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            <OwnerLanguageSelect className="mt-4" />
            <button
              type="button"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "mt-4 w-full justify-start gap-2",
              )}
              onClick={() => void handleSignOut()}
            >
              <LogOut className="size-4" />
              {t("Sign out")}
            </button>

        </MobileDrawer>

        {/* Bottom padding keeps the last button on a page (e.g. Save
            changes) clear of the floating order-sound pill. */}
        <main className="flex-1 px-4 pt-6 pb-24 sm:px-6 md:px-8 md:pt-8">
          <div className="mx-auto w-full max-w-5xl bf-fade-up">
            <PendingApprovalBanner />
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
