"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { MAX_BRANCHES, branchLabel, forgetBranchList, openBranch } from "@/features/restaurant/lib/branch";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { ownerFetch } from "@/lib/owner/api-client";
import { t, tMessage } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/** Settings: the owner's branches, and the way to open another one. */
export function BranchesSection() {
  const { user } = useAuth();
  const { restaurant, branches } = useOwnerRestaurant();
  const [adding, setAdding] = useState(false);
  if (!user || !restaurant) return null;

  return (
    <>
      <ul className="divide-y divide-border">
        {branches.map((branch) => (
          <li key={branch.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium break-words">{branchLabel(branch, branches)}</span>
              <span className="block text-sm text-muted-foreground">
                {branch.status === "published" ? t("Live") : t("Draft")}
              </span>
            </span>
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
      {branches.length < MAX_BRANCHES ? (
        <Button variant="outline" className="mt-3" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t("Add a branch")}
        </Button>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{t("You have {n} branches, the most one account can have. Contact us to add more.", { n: MAX_BRANCHES })}</p>
      )}
      {adding ? <AddBranch from={restaurant} uid={user.uid} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function AddBranch({ from, uid, onClose }: { from: Restaurant; uid: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [copyMenu, setCopyMenu] = useState(true);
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
        body: JSON.stringify({ from: from.id, name, address, copyMenu }),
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
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2 font-medium">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={copyMenu} onChange={(e) => setCopyMenu(e.target.checked)} />
            {t("Copy the menu and prices of {name}", { name: from.name })}
          </label>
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
