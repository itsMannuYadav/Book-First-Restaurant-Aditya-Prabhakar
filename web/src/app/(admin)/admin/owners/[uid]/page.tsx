"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { adminFetch, AdminApiError } from "@/lib/admin/api-client";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { PlanBadge } from "@/components/shared/plan-badge";
import { OwnerModulesEditor } from "@/features/admin/components/owner-modules-editor";
import { OwnerAddOnsPanel } from "@/features/admin/components/owner-addons-panel";
import type {
  OwnerModules,
  RestaurantApprovalStatus,
  RestaurantStatus,
  UserProfile,
} from "@/types";

type OwnerDetail = {
  owner: UserProfile;
  restaurants: Array<{
    id: string;
    name: string;
    slug: string;
    status: RestaurantStatus;
    approvalStatus: RestaurantApprovalStatus;
  }>;
};

function formatDate(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminOwnerDetailPage() {
  const { uid } = useParams<{ uid: string }>();
  const [detail, setDetail] = useState<OwnerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<OwnerDetail>(`/api/admin/owners/${uid}`);
      setDetail(data);
    } catch (err) {
      toast.error(
        err instanceof AdminApiError ? err.message : "Failed to load owner",
      );
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void refresh();
  }, [refresh]);

  async function patch(body: Record<string, unknown>, okMessage: string) {
    setBusy(true);
    try {
      await adminFetch(`/api/admin/owners/${uid}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      toast.success(okMessage);
      await refresh();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl border border-border bg-white px-4 py-6 text-sm text-muted-foreground">
          Owner not found.
        </p>
        <Link href={ROUTES.adminOwners} className="text-sm underline">
          Back to owners
        </Link>
      </div>
    );
  }

  const { owner, restaurants } = detail;
  const initial = (owner.displayName || owner.email || "?")
    .charAt(0)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <Link
        href={ROUTES.adminOwners}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Owners
      </Link>

      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary font-heading text-lg font-bold text-primary-foreground">
          {initial}
        </div>
        <div className="min-w-0">
          <PageHeader
            title={owner.displayName || "Owner"}
            description={owner.email}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="rounded-full bg-foreground/5 px-2.5 py-1 font-medium uppercase tracking-wide text-foreground">
          {owner.accountStatus}
        </span>
        <PlanBadge preset={owner.modulePreset} />
        <span>Joined {formatDate(owner.createdAt)}</span>
        {owner.modulesUpdatedBy ? (
          <span>
            · Access set by {owner.modulesUpdatedBy}
            {owner.modulesUpdatedAt
              ? ` on ${formatDate(owner.modulesUpdatedAt)}`
              : ""}
          </span>
        ) : null}
      </div>

      <OwnerModulesEditor
        modules={owner.modules}
        accountStatus={owner.accountStatus}
        ownerName={owner.displayName || owner.email}
        busy={busy}
        onApply={(next: OwnerModules) =>
          patch({ modules: next }, "Module access updated")
        }
      />

      <OwnerAddOnsPanel
        addOns={owner.addOns ?? {}}
        busy={busy}
        onMarkPaid={(addOn, months) =>
          patch({ markPaid: { addOn, months } }, "Payment recorded")
        }
      />

      <div className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-sm font-semibold text-foreground">Account</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {owner.accountStatus !== "active" ? (
            <button
              type="button"
              disabled={busy}
              className={cn(buttonVariants({ size: "sm" }))}
              onClick={() =>
                void patch({ accountStatus: "active" }, "Owner approved")
              }
            >
              Approve / reinstate
            </button>
          ) : null}
          {owner.accountStatus !== "suspended" ? (
            <button
              type="button"
              disabled={busy}
              className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
              onClick={() =>
                void patch(
                  { accountStatus: "suspended", suspendReason: reason },
                  "Owner suspended",
                )
              }
            >
              Suspend
            </button>
          ) : null}
        </div>
        {owner.accountStatus !== "suspended" ? (
          <Input
            className="mt-3"
            placeholder="Suspend reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        ) : owner.suspendReason ? (
          <p className="mt-3 text-xs text-destructive">{owner.suspendReason}</p>
        ) : null}
      </div>

      <div className="rounded-2xl border border-border bg-white p-5">
        <h2 className="text-sm font-semibold text-foreground">Restaurants</h2>
        {restaurants.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No restaurant yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {restaurants.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <Link
                  href={ROUTES.adminRestaurant(r.id)}
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  {r.name}
                </Link>
                <span className="text-xs uppercase tracking-wide text-muted-foreground">
                  {r.status} · {r.approvalStatus}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
