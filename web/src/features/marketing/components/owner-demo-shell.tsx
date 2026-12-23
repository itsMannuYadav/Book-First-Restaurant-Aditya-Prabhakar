"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Armchair,
  ChartColumn,
  LayoutDashboard,
  ClipboardList,
  Receipt,
  Store,
  Layers3,
  UtensilsCrossed,
  Palette,
  QrCode,
  Settings,
  Lock,
  Sparkles,
  Menu,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ROUTES } from "@/constants/routes";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MobileDrawer } from "@/components/shared/mobile-drawer";

const NAV = [
  { href: ROUTES.ownerDemo, label: "Dashboard", icon: LayoutDashboard, locked: false },
  { href: ROUTES.ownerDemoTables, label: "Tables", icon: Armchair, locked: false },
  { href: ROUTES.ownerDemoOrders, label: "Orders", icon: ClipboardList, locked: false },
  { href: ROUTES.ownerDemoBilling, label: "Billing", icon: Receipt, locked: false },
  { href: ROUTES.ownerDemoReports, label: "Reports", icon: ChartColumn, locked: false },
  { href: ROUTES.ownerDemoMenu, label: "Menu Items", icon: UtensilsCrossed, locked: false },
  { href: ROUTES.signup, label: "Categories", icon: Layers3, locked: true },
  { href: ROUTES.signup, label: "Themes", icon: Palette, locked: true },
  { href: ROUTES.signup, label: "QR Code", icon: QrCode, locked: true },
  { href: ROUTES.signup, label: "Restaurant", icon: Store, locked: true },
  { href: ROUTES.signup, label: "Settings", icon: Settings, locked: true },
] as const;

function NavLinks({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="Sample dashboard">
      {NAV.map((item) => {
        const Icon = item.icon;
        const active = item.href === pathname;
        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
              active
                ? "bg-brand-tint text-brand-ink"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-transform group-hover:scale-105",
                active ? "text-brand-ink" : "text-muted-foreground",
              )}
            />
            <span className="flex-1">{item.label}</span>
            {item.locked ? (
              <Lock className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function OwnerDemoShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="relative hidden w-64 shrink-0 flex-col border-r border-border bg-card px-4 py-6 lg:flex">
        <Link
          href={ROUTES.home}
          className="mb-8 block px-2 text-foreground"
        >
          <BrandLogo className="h-10" />
        </Link>

        <div className="flex-1">
          <NavLinks />
        </div>

        <div className="mt-auto space-y-3 border-t border-border pt-4">
          <p className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            Sample workspace &middot; demo data
          </p>
          <Link
            href={ROUTES.signup}
            className={cn(
              buttonVariants(),
              "w-full",
            )}
          >
            Sign up free
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
          <Link
            href={ROUTES.home}
            className="text-foreground"
          >
            <BrandLogo className="h-9" />
          </Link>
          <button
            type="button"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
        </header>

        <MobileDrawer

          open={mobileOpen}

          onClose={closeMobile}

          title={<BrandLogo className="h-9" />}

          closeLabel={"Close menu"}

        >
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            <Link
              href={ROUTES.signup}
              className={cn(
                buttonVariants(),
                "mt-4 w-full",
              )}
            >
              Sign up free
            </Link>

        </MobileDrawer>

        <main className="flex-1 px-4 py-6 sm:px-6 md:px-8 md:py-8">
          <div className={cn("mx-auto w-full bf-fade-up", pathname === ROUTES.ownerDemoTables ? "max-w-7xl" : "max-w-5xl")}>
            <div
              role="status"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-tint px-4 py-3 text-sm text-foreground sm:px-5"
            >
              <p className="flex items-center gap-2 font-medium">
                <Sparkles className="size-4 text-primary" aria-hidden />
                This is a sample restaurant. Try anything: nothing is saved.
              </p>
              <Link
                href={ROUTES.signup}
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "bg-primary text-primary-foreground hover:bg-primary-strong",
                )}
              >
                Create your own
              </Link>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
