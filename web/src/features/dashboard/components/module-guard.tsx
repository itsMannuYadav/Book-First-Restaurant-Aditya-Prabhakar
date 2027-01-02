"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { t, tMessage } from "@/lib/i18n/owner";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { ROUTES } from "@/constants/routes";
import { moduleForPath, MODULE_LABELS } from "@/constants/modules";
import { ADD_ONS, TRIAL_DAYS, formatRupees, trialUnused } from "@/constants/plan";
import { AddOnScene } from "@/features/plan/components/add-on-scene";
import { refreshClaims, startTrial } from "@/features/plan/lib/plan-client";
import { staffCanAccess } from "@/constants/staff";
import { Button, buttonVariants } from "@/components/ui/button";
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

/** An extra the owner doesn't have: one tap to try it, or its price once the trial is used. */
function LockedExtra({ addOn: key }: { addOn: AddOnKey }) {
  const { profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const addOn = ADD_ONS[key];
  const canTry = trialUnused(profile?.addOns[key], false);

  async function start() {
    setBusy(true);
    try {
      await startTrial([key]);
      await refreshClaims();
      toast.success(t("{names} switched on — free for {n} days", { names: t(addOn.name), n: TRIAL_DAYS }));
      // Opens the page behind this one.
      await refreshProfile();
    } catch (err) {
      toast.error(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
      setBusy(false);
    }
  }

  const button = "mt-5 h-13 w-full rounded-2xl text-base";
  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-card shadow-[0_1px_4px_rgba(28,25,23,0.12)]">
      <AddOnScene addOn={key} className="h-36" />
      <div className="p-5 sm:p-7">
        <h1 className="font-heading text-2xl font-bold text-foreground">{t(addOn.name)}</h1>
        <p className="mt-1 text-muted-foreground">{t(addOn.tagline)}</p>
        <ul className="mt-4 space-y-2 text-sm text-foreground">
          {addOn.features.map((f) => (
            <li key={f} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              {t(f)}
            </li>
          ))}
        </ul>
        {canTry ? (
          <Button disabled={busy} onClick={() => void start()} className={button}>
            {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
            {t("Try free for {n} days", { n: TRIAL_DAYS })}
          </Button>
        ) : (
          <Link href={`${ROUTES.plan}?add=${key}`} className={cn(buttonVariants(), button)}>
            {t("Switch on for {price}/month", { price: formatRupees(addOn.monthly) })}
          </Link>
        )}
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {canTry ? t("Then {price}/month. Cancel any time.", { price: formatRupees(addOn.monthly) }) : t("Your free trial has ended. Everything you added is still saved.")}
        </p>
      </div>
    </div>
  );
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
    return <LockedExtra addOn={required} />;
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

  return <>{children}</>;
}
