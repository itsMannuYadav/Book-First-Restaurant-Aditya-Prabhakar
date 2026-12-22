"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { adminFetch, AdminApiError } from "@/lib/admin/api-client";
import {
  MODULE_KEYS,
  MODULE_LABELS,
  MODULE_PRESETS,
  detectPreset,
} from "@/constants/modules";
import { PresetPicker } from "@/features/admin/components/preset-picker";
import { Switch } from "@/components/ui/switch";
import { useAdminPlatform } from "@/features/admin/hooks/use-admin-platform";
import { cn } from "@/lib/utils";
import type { ModulePreset, OwnerModules, UserProfile } from "@/types";

function grantsCaption(modules: OwnerModules): string {
  const on = MODULE_KEYS.filter((k) => modules[k]).map((k) => MODULE_LABELS[k]);
  return on.length ? `Grants: ${on.join(", ")}` : "Grants nothing";
}

export default function AdminApprovalsPage() {
  const { data: platform, saving, patch } = useAdminPlatform();
  const autoApprove = platform?.settings.autoApprove === true;
  const [owners, setOwners] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [presetByUid, setPresetByUid] = useState<Record<string, ModulePreset>>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<{ owners: UserProfile[] }>(
        "/api/admin/owners?pending=1",
      );
      setOwners(data.owners);
    } catch (err) {
      toast.error(
        err instanceof AdminApiError ? err.message : "Failed to load approvals",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount
    void refresh();
  }, [refresh]);

  function modulesFor(uid: string): OwnerModules {
    const preset = presetByUid[uid];
    return MODULE_PRESETS[preset && preset !== "custom" ? preset : "core"];
  }

  async function approve(uid: string) {
    setPendingId(uid);
    try {
      await adminFetch(`/api/admin/owners/${uid}`, {
        method: "PATCH",
        body: JSON.stringify({
          accountStatus: "active",
          preset: presetByUid[uid] ?? "core",
        }),
      });
      toast.success("Owner approved");
      await refresh();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.message : "Update failed");
    } finally {
      setPendingId(null);
    }
  }

  async function reject(uid: string) {
    setPendingId(uid);
    try {
      await adminFetch(`/api/admin/owners/${uid}`, {
        method: "PATCH",
        body: JSON.stringify({
          accountStatus: "suspended",
          suspendReason: "Application rejected by team",
        }),
      });
      toast.success("Application rejected");
      await refresh();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.message : "Update failed");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Approvals"
        description="New owners stay in draft until you approve them — pick their plan here."
      />

      {platform ? (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-card p-5">
          <p className="min-w-0 flex-1">
            <span id="auto-approve" className="block font-semibold text-foreground">
              Let new restaurants go live at once
            </span>
            <span className="text-sm text-muted-foreground">
              {autoApprove
                ? "On. New owners can publish the day they sign up. Suspend a fake listing under Owners."
                : "Off. Every new restaurant waits here until you approve it."}
            </span>
          </p>
          <Switch
            checked={autoApprove}
            disabled={saving !== null}
            aria-labelledby="auto-approve"
            onCheckedChange={(on) =>
              void patch("approval", { autoApprove: on }, on ? "New restaurants go live at once" : "New restaurants wait for approval")
            }
          />
        </div>
      ) : null}

      {loading ? (
        <div className="mt-6 space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : owners.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-border bg-white px-4 py-6 text-sm text-muted-foreground">
          No pending approvals. Nice and clear.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {owners.map((owner) => {
            const modules = modulesFor(owner.uid);
            const busy = pendingId === owner.uid;
            return (
              <li
                key={owner.uid}
                className="rounded-2xl border border-border bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">
                      {owner.displayName}
                    </p>
                    <p className="text-sm text-muted-foreground">{owner.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className={cn(buttonVariants({ size: "sm" }))}
                      onClick={() => void approve(owner.uid)}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className={cn(
                        buttonVariants({ size: "sm", variant: "outline" }),
                        "border-destructive/30 text-destructive",
                      )}
                      onClick={() => void reject(owner.uid)}
                    >
                      Reject
                    </button>
                  </div>
                </div>

                <div className="mt-3 border-t border-border pt-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Plan on approval
                  </p>
                  <div className="mt-1.5">
                    <PresetPicker
                      compact
                      disabled={busy}
                      modules={modules}
                      onChange={(m) =>
                        setPresetByUid((prev) => ({
                          ...prev,
                          [owner.uid]: detectPreset(m),
                        }))
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {grantsCaption(modules)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
