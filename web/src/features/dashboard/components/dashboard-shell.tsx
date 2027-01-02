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
  Wallet,
  Palette,
  QrCode,
  Settings,
  LogOut,
  Users,
  ShoppingBasket,
  Menu,
  Armchair,
  Boxes,
  Contact,
  NotebookText,
  ChartColumn,
  ChevronDown,
  Lock,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ADD_ONS, ADD_ON_KEYS, SHELF_KEYS, SHELVES } from "@/constants/plan";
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
import { BranchSwitcher } from "@/features/branches/components/branch-switcher";
import { ADD_ON_ICONS } from "@/features/plan/components/add-on-scene";
import { PlanSync } from "@/features/plan/components/plan-sync";
import { OfflineStatus } from "@/features/dashboard/components/offline-status";
import { MenuWatch } from "@/features/dashboard/components/menu-watch";
import { keepsUnsentWork } from "@/features/pos/lib/sync";
import { PrintHost } from "@/features/printing/components/print-host";
import { OrderAlerts } from "@/features/orders/components/order-alerts";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  module?: ModuleKey;
};

const NAV_GROUPS: ReadonlyArray<{ title?: string; items: readonly NavItem[] }> = [
  {
    items: [
      { href: ROUTES.dashboard, label: "Dashboard", icon: LayoutDashboard },
      { href: ROUTES.tables, label: "Tables", icon: Armchair, module: "orders" },
      { href: ROUTES.orders, label: "Orders", icon: ClipboardList, module: "orders" },
      { href: ROUTES.billing, label: "Billing", icon: Receipt, module: "billing" },
      { href: ROUTES.reports, label: "Reports", icon: ChartColumn, module: "billing" },
      { href: ROUTES.cash, label: "Cash count", icon: Wallet, module: "khata" },
      { href: ROUTES.stock, label: "Stock", icon: Boxes, module: "stock" },
      { href: ROUTES.customers, label: "Customers", icon: Contact, module: "customers" },
      { href: ROUTES.khata, label: "Khata", icon: NotebookText, module: "khata" },
    ],
  },
  {
    title: "Your menu",
    items: [
      { href: ROUTES.menuItems, label: "Menu Items", icon: UtensilsCrossed, module: "menu" },
      { href: ROUTES.categories, label: "Categories", icon: Layers3, module: "menu" },
      { href: ROUTES.themes, label: "Themes", icon: Palette, module: "menu" },
      { href: ROUTES.translations, label: "Languages", icon: Languages, module: "menu" },
      { href: ROUTES.qr, label: "QR Code", icon: QrCode, module: "menu" },
    ],
  },
  {
    title: "Your business",
    items: [
      { href: ROUTES.restaurant, label: "Restaurant", icon: Store, module: "menu" },
      { href: ROUTES.staff, label: "Staff", icon: Users, module: "staff" },
      { href: ROUTES.plan, label: "Plan & add-ons", icon: ShoppingBasket },
      { href: ROUTES.settings, label: "Settings", icon: Settings },
    ],
  },
];

/** What the phone's bottom bar offers, most used first; the rest is under "More". */
const TAB_ORDER = [
  ROUTES.dashboard,
  ROUTES.tables,
  ROUTES.orders,
  ROUTES.menuItems,
  ROUTES.billing,
  ROUTES.qr,
  ROUTES.restaurant,
] as const;
const MAX_TABS = 4;

const OWNER_ONLY_NAV = new Set<string>([
  ROUTES.dashboard,
  ROUTES.restaurant,
  ROUTES.themes,
  ROUTES.staff,
  ROUTES.plan,
  ROUTES.settings,
]);

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * Pages this person may open. What an owner doesn't have waits under "More
 * you can add"; staff see only what their role allows.
 */
function useNavGroups() {
  const { hasModule, staff, modules } = useAuth();
  const allowed = (item: NavItem) =>
    staff
      ? !OWNER_ONLY_NAV.has(item.href) && staffCanAccess(staff.role, modules, item.href)
      : !item.module || hasModule(item.module);
  return NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter(allowed) })).filter(
    (group) => group.items.length > 0,
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = useNavGroups();

  return (
    <nav className="space-y-5" aria-label={t("Dashboard")}>
      {groups.map((group, i) => (
        <div key={group.title ?? i}>
          {group.title ? (
            <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">{t(group.title)}</p>
          ) : null}
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors pointer-coarse:h-11",
                    active
                      ? "bg-brand-tint font-semibold text-brand-ink"
                      : "text-foreground/75 hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon
                    className={cn("size-[1.125rem] shrink-0", active ? "text-primary" : "text-muted-foreground")}
                    aria-hidden
                  />
                  {t(item.label)}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      <MoreToAdd onNavigate={onNavigate} />
    </nav>
  );
}

/** Extras the owner doesn't have, out of the way until they look. */
function MoreToAdd({ onNavigate }: { onNavigate?: () => void }) {
  const { hasModule, staff, isAdmin, loading } = useAuth();
  const left = ADD_ON_KEYS.filter((key) => !hasModule(key));
  if (staff || isAdmin || loading || !left.length) return null;
  return (
    <details className="group rounded-2xl bg-muted">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
        <Sparkles className="size-4 text-primary" aria-hidden />
        {t("More you can add")}
        <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-1 pb-2">
        {SHELF_KEYS.map((shelf) => {
          const items = left.filter((key) => ADD_ONS[key].shelf === shelf);
          if (!items.length) return null;
          return (
            <div key={shelf}>
              <p className="px-2.5 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">{t(SHELVES[shelf].name)}</p>
              {items.map((key) => {
                const Icon = ADD_ON_ICONS[key];
                return (
                  <Link key={key} href={`${ROUTES.plan}?see=${key}`} onClick={onNavigate} className="flex min-h-10 items-center gap-3 rounded-xl px-2.5 py-1.5 text-sm leading-tight font-medium text-foreground/75 hover:bg-card hover:text-foreground pointer-coarse:min-h-11">
                    <Icon className="size-[1.125rem] shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1">{t(ADD_ONS[key].name)}</span>
                    <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
    </details>
  );
}

/** Thumb-reach navigation for phones and tablets. */
function BottomTabs({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const pathname = usePathname();
  const { hasModule } = useAuth();
  const items = useNavGroups().flatMap((group) => group.items);
  const tabs = TAB_ORDER.map((href) => items.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item && (!item.module || hasModule(item.module))))
    .slice(0, MAX_TABS);
  const cell =
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors";

  return (
    <nav
      aria-label={t("Dashboard")}
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {tabs.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(cell, active ? "text-brand-ink" : "text-muted-foreground")}
          >
            <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-brand-tint")}>
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="max-w-full truncate px-1">{t(item.label)}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        aria-expanded={moreOpen}
        className={cn(cell, "text-muted-foreground")}
      >
        <span className="grid h-7 w-12 place-items-center">
          <Menu className="size-5" aria-hidden />
        </span>
        {t("More")}
      </button>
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
    if (keepsUnsentWork()) return;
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
      <PrintHost />
    </>
  );

  const signOutButton = (
    <button
      type="button"
      className={cn(
        buttonVariants({ variant: "ghost" }),
        "w-full justify-start gap-3 px-3 font-medium text-foreground/75",
      )}
      onClick={() => void handleSignOut()}
    >
      <LogOut className="size-[1.125rem] text-muted-foreground" aria-hidden />
      {t("Sign out")}
    </button>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {sideEffects}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
        <Link href={ROUTES.dashboard} className="block px-6 pt-5 pb-4 text-foreground">
          <BrandLogo className="h-9" />
        </Link>
        <div className="px-3 not-empty:pb-4">
          <BranchSwitcher />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <NavLinks />
        </div>
        <div className="space-y-1 border-t border-border p-3">
          <OwnerLanguageSelect />
          {signOutButton}
          <p className="truncate px-3 text-xs text-muted-foreground">{who}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-md lg:hidden">
          <Link href={ROUTES.dashboard} className="shrink-0 text-foreground">
            <BrandLogo className="h-8" />
          </Link>
          <BranchSwitcher className="max-w-52" />
        </header>

        <MobileDrawer
          open={mobileOpen}
          onClose={closeMobile}
          title={<BrandLogo className="h-9" />}
          closeLabel={t("Close menu")}
        >
          <NavLinks onNavigate={closeMobile} />
          <div className="mt-5 space-y-1 border-t border-border pt-4">
            <OwnerLanguageSelect />
            {signOutButton}
            <p className="truncate px-3 text-xs text-muted-foreground">{who}</p>
          </div>
        </MobileDrawer>

        {/* Bottom padding keeps a page's last button clear of the phone tab
            bar and the floating order-sound pill. */}
        <main className="flex-1 px-4 pt-6 pb-40 sm:px-6 lg:px-10 lg:pt-9 lg:pb-24">
          {/* The floor uses the whole screen: more tables in view. */}
          <div className={cn("mx-auto w-full", pathname === ROUTES.tables || pathname === ROUTES.practice ? "max-w-7xl" : "max-w-5xl")}>
            <OfflineStatus />
            <MenuWatch />
            {pathname === ROUTES.dashboard ? <PendingApprovalBanner /> : null}
            {children}
          </div>
        </main>
      </div>

      <BottomTabs onMore={() => setMobileOpen(true)} moreOpen={mobileOpen} />
    </div>
  );
}
