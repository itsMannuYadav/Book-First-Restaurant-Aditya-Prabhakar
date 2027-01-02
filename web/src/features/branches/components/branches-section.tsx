"use client";

import { useState } from "react";
import Link from "next/link";
import { Link2, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShareMenuDialog, StopSharingDialog } from "@/features/branches/components/share-menu";
import { mainMenuName } from "@/features/branches/components/shared-menu-note";
import { ROUTES } from "@/constants/routes";
import { ADD_ONS, formatRupees, placesAllowed } from "@/constants/plan";
import { ExtraHint } from "@/features/plan/components/locked-extra";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { MAX_BRANCHES, branchLabel, forgetBranchList, openBranch } from "@/features/restaurant/lib/branch";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { ownerFetch } from "@/lib/owner/api-client";
import { t, tMessage } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/** Settings: the owner's branches, and the way to open another one. */
export function BranchesSection() {
  const { user, modules, profile } = useAuth();
  const { restaurant, branches, refresh } = useOwnerRestaurant();
  const [sharing, setSharing] = useState(false);
  const [stopping, setStopping] = useState<Restaurant | null>(null);
  const [adding, setAdding] = useState(false);
  if (!user || !restaurant) return null;
  // One that neither follows a menu nor is followed can still join.
  const free = branches.filter((b) => !b.menuFrom && !branches.some((other) => other.menuFrom === b.id));
  const on = modules.branches;
  const allowed = placesAllowed(modules, profile?.addOns ?? {});
  const canShare = on && restaurant.canShareMenu && branches.length > 1 && free.length > 0;

  return (
    <>
      <ul className="divide-y divide-border">
        {branches.map((branch, i) => (
          <li key={branch.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium break-words">{branchLabel(branch, branches)}</span>
              <span className="block text-sm text-muted-foreground">
                {branch.status === "published" ? t("Live") : t("Draft")}
                {i >= allowed ? ` · ${t("Not on your plan: no orders")}` : null}
                {branch.menuFrom ? ` · ${t("Follows the menu of {name}", { name: mainMenuName(branch, branches) })}` : null}
              </span>
            </span>
            {branch.menuFrom ? (
              <Button variant="ghost" aria-label={`${t("Stop sharing")}: ${branchLabel(branch, branches)}`} onClick={() => setStopping(branch)}>
                {t("Stop sharing")}
              </Button>
            ) : null}
            {branch.id === restaurant.id ? (
              <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-xs font-semibold text-brand-ink">{t("Open now")}</span>
            ) : (
              <Button
                variant="outline"
                aria-label={t("Open {name}", { name: branchLabel(branch, branches) })}
                onClick={() => openBranch(user.uid, branch.id, ROUTES.dashboard)}
              >
                {t("Open")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {branches.length >= MAX_BRANCHES ? null : on && branches.length < allowed ? (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            {t("Add a branch")}
          </Button>
        ) : on ? (
          <Link href={`${ROUTES.plan}?add=branches`} className={buttonVariants({ variant: "outline" })}>
            <Plus aria-hidden />
            {t("One more restaurant for {price}/month", { price: formatRupees(ADD_ONS.branches.monthly) })}
          </Link>
        ) : null}
        {canShare ? (
          <Button variant="outline" onClick={() => setSharing(true)}>
            <Link2 aria-hidden />
            {t("Share one menu")}
          </Button>
        ) : null}
      </div>
      <ExtraHint addOn="branches" />
      {branches.length < MAX_BRANCHES ? null : (
        <p className="mt-3 text-sm text-muted-foreground">{t("You have {n} branches, the most one account can have. Contact us to add more.", { n: MAX_BRANCHES })}</p>
      )}
      {sharing ? <ShareMenuDialog branches={branches} open={restaurant} onClose={() => setSharing(false)} onDone={refresh} /> : null}
      {stopping ? (
        <StopSharingDialog branch={stopping} name={branchLabel(stopping, branches)} onClose={() => setStopping(null)} onDone={refresh} />
      ) : null}
      {adding ? <AddBranch from={restaurant} mainName={restaurant.menuFrom ? mainMenuName(restaurant, branches) : restaurant.name} uid={user.uid} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function AddBranch({ from, mainName, uid, onClose }: { from: Restaurant; mainName: string; uid: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [menu, setMenu] = useState<"shared" | "copy" | "empty">(from.canShareMenu ? "shared" : "copy");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError(t("Enter the branch’s name."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { id } = await ownerFetch<{ id: string }>("/api/owner/branches", {
        method: "POST",
        body: JSON.stringify({ from: from.id, name, address, menu }),
      });
      await forgetBranchList(uid);
      openBranch(uid, id, ROUTES.dashboard);
    } catch (err) {
      setError(tMessage(err instanceof Error ? err.message : null, "Something went wrong"));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <form onSubmit={(event) => void save(event)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("Add a branch")}</DialogTitle>
            <DialogDescription>
              {t("It gets its own tables, staff, stock, bills and QR code. Guests see it only after you put it live.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="branch-name">{t("Branch name")}</Label>
            <Input id="branch-name" value={name} maxLength={80} autoFocus placeholder={`${from.name}, MG Road`} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="branch-address">{t("Address (printed on bills)")}</Label>
            <Input id="branch-address" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm leading-none font-semibold">{t("Menu")}</legend>
            {(
              [
                ...(from.canShareMenu ? [["shared", t("Share the menu of {name}: change a dish once, for both", { name: mainName })] as const] : []),
                ["copy", t("Copy it now, then change each on its own")],
                ["empty", t("Start with an empty menu")],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2 font-medium">
                <input type="radio" name="branch-menu" className="size-5 shrink-0 accent-primary" checked={menu === value} onChange={() => setMenu(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="text-muted-foreground">
            {t("GST number, UPI, logo and colours are copied too. If the branch is in another state, change its GST number under Restaurant before the first bill.")}
          </p>
          {error ? <p role="alert" className="text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
            <Button type="submit" disabled={busy}>{busy ? t("Working…") : t("Add the branch")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
