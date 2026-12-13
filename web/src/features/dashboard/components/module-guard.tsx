"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { t } from "@/lib/i18n/owner";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ROUTES } from "@/constants/routes";
import { moduleForPath, MODULE_LABELS } from "@/constants/modules";
import { ADD_ONS, TRIAL_DAYS, formatRupees } from "@/constants/plan";
import { staffCanAccess } from "@/constants/staff";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AddOnKey } from "@/types";

/** Pages only the owner (never a staff PIN login) may open. */
const OWNER_ONLY = [
  ROUTES.dashboard,
  ROUTES.restaurant,
  ROUTES.themes,
  ROUTES.settings,
  ROUTES.plan,
  ROUTES.staff,
];

function isAddOn(key: string | null): key is AddOnKey {
  return key === "orders" || key === "billing" || key === "staff";
}

/**
 * Client-side gate for dashboard pages. Owners who open an add-on they don't
 * have see what it does and a way to try it; staff are kept to their role's
 * pages. Real enforcement lives in database row level security and the API routes.
 */
export function ModuleGuard({ children }: { children: React.ReactNode }) {
  const { loading, isAdmin, hasModule, homePath, staff, modules } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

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
    const addOn = ADD_ONS[required];
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#14110e]/10 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#14110e]/5">
          <Lock className="size-5 text-[#14110e]" aria-hidden />
        </span>
        <h1 className="mt-4 font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#14110e]">
          {t(addOn.name)}
        </h1>
        <p className="mt-2 text-sm text-[#7a7164]">{t(addOn.tagline)}</p>
        <ul className="mx-auto mt-4 max-w-sm space-y-1 text-left text-sm text-[#5c554a]">
          {addOn.features.map((f) => (
            <li key={f}>✓ {t(f)}</li>
          ))}
        </ul>
        <Link
          href={ROUTES.plan}
          className={cn(
            buttonVariants({ size: "lg" }),
            "mt-6 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
          )}
        >
          {t("Try free for {n} days", { n: TRIAL_DAYS })}
        </Link>
        <p className="mt-3 text-xs text-[#8a8173]">
          {t("Then {price}/month. Cancel any time.", { price: formatRupees(addOn.monthly) })}
        </p>
      </div>
    );
  }

  if (redirect) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl border border-[#14110e]/10 bg-white p-8 text-center shadow-sm">
          <h1 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#14110e]">
            {required && !staff
              ? t("{module} isn’t on your plan", { module: t(MODULE_LABELS[required]) })
              : t("Redirecting…")}
          </h1>
          <p className="mt-3 text-sm text-[#7a7164]">{t("Taking you to your workspace.")}</p>
        </div>
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return <>{children}</>;
}
