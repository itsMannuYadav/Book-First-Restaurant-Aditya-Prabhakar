"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { t } from "@/lib/i18n/owner";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ROUTES } from "@/constants/routes";
import { moduleForPath, MODULE_LABELS } from "@/constants/modules";
import { LockedExtra } from "@/features/plan/components/locked-extra";
import { TrialGift } from "@/features/plan/components/trial-gift";
import { useTrial } from "@/features/plan/hooks";
import { staffCanAccess } from "@/constants/staff";
import { Skeleton } from "@/components/ui/skeleton";
import type { AddOnKey, ModuleKey } from "@/types";

/** Pages only the owner (never a staff PIN login) may open. */
const OWNER_ONLY = [
  ROUTES.dashboard,
  ROUTES.restaurant,
  ROUTES.themes,
  ROUTES.settings,
  ROUTES.plan,
  ROUTES.staff,
];

const isAddOn = (key: ModuleKey | null): key is AddOnKey => key !== null && key !== "menu";

/**
 * Client-side gate for dashboard pages. Owners who open an add-on they don't
 * have see what it does and a way to try it; staff are kept to their role's
 * pages. Real enforcement lives in database row level security and the API routes.
 */
export function ModuleGuard({ children }: { children: React.ReactNode }) {
  const { loading, isAdmin, hasModule, homePath, staff, modules } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const trial = useTrial();

  const required = moduleForPath(pathname);
  const onDashboardRoot =
    pathname === ROUTES.dashboard || pathname === `${ROUTES.dashboard}/`;

  const staffBlocked =
    !loading &&
    staff !== null &&
    (!staffCanAccess(staff.role, modules, pathname) ||
      OWNER_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`)));

  const ownerLocked =
    !loading && !isAdmin && staff === null && required !== null && !hasModule(required);

  const redirect =
    staffBlocked ||
    (ownerLocked && !isAddOn(required)) ||
    (!loading && !isAdmin && staff === null && onDashboardRoot && homePath !== ROUTES.dashboard);

  useEffect(() => {
    if (redirect && pathname !== homePath) router.replace(homePath);
  }, [redirect, homePath, pathname, router]);

  if (ownerLocked && isAddOn(required)) {
    return <LockedExtra addOn={required} busy={trial.busy} onTry={(key) => void trial.start([key])} />;
  }

  if (redirect) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
          <h1 className="font-heading text-2xl font-bold text-foreground">
            {required && !staff
              ? t("{module} isn’t on your plan", { module: t(MODULE_LABELS[required]) })
              : t("Redirecting…")}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">{t("Taking you to your workspace.")}</p>
        </div>
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <>
      {children}
      {/* The page behind has just opened. */}
      <TrialGift gift={trial.gift} onClose={trial.closeGift} />
    </>
  );
}
