"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { branchLabel } from "@/features/restaurant/lib/branch";
import { ownerFetch } from "@/lib/owner/api-client";
import type { ShareResult } from "@/lib/owner/branches-server";
import { t, tMessage } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

const errorText = (err: unknown) => tMessage(err instanceof Error ? err.message : null, "Something went wrong");

/** Chooses which branch takes over another one's menu, and says what that changes. */
export function ShareMenuDialog({
  branches,
  open,
  onClose,
  onDone,
}: {
  branches: Restaurant[];
  /** The branch that is open now: most likely the one with the good menu. */
  open: Restaurant;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const mains = branches.filter((b) => !b.menuFrom);
  const followersFor = (main: string) =>
    branches.filter((b) => b.id !== main && !b.menuFrom && !branches.some((other) => other.menuFrom === b.id));
  const [from, setFrom] = useState(() => {
    const inUse = mains.find((b) => branches.some((other) => other.menuFrom === b.id));
    return (inUse ?? (open.menuFrom ? mains[0] : open)).id;
  });
  const choices = followersFor(from);
  const [picked, setPicked] = useState("");
  const to = choices.some((b) => b.id === picked) ? picked : (choices[0]?.id ?? "");
  const [preview, setPreview] = useState<{ key: string; result?: ShareResult; error?: string } | null>(null);
  const [keepPrices, setKeepPrices] = useState(true);
  const [busy, setBusy] = useState(false);
  const key = `${from}>${to}`;
  const shown = preview?.key === key ? preview : null;

  const send = (go: boolean) =>
    ownerFetch<ShareResult>("/api/owner/branches/menu", { method: "POST", body: JSON.stringify({ from, to, keepPrices, go }) });

  useEffect(() => {
    if (!to) return;
    let active = true;
    ownerFetch<ShareResult>("/api/owner/branches/menu", {
      method: "POST",
      body: JSON.stringify({ from, to, keepPrices: true, go: false }),
    })
      .then((result) => active && setPreview({ key, result }))
      .catch((err) => active && setPreview({ key, error: errorText(err) }));
    return () => {
      active = false;
    };
  }, [from, to, key]);

  async function share() {
    setBusy(true);
    try {
      await send(true);
      await onDone();
      toast.success(t("The menu is shared now"));
      onClose();
    } catch (err) {
      setPreview({ key, error: errorText(err) });
      setBusy(false);
    }
  }

  const options = (list: Restaurant[]) => list.map((b) => ({ value: b.id, label: branchLabel(b, branches) }));
  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Share one menu")}</DialogTitle>
          <DialogDescription>
            {t("Dishes, photos, sections and translations then change in one place. Each branch keeps its own prices, sold out and extra dishes.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="share-from">{t("Main menu")}</Label>
          <AppSelect id="share-from" value={from} onValueChange={setFrom} options={options(mains)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="share-to">{t("Branch that follows it")}</Label>
          <AppSelect id="share-to" value={to} onValueChange={setPicked} options={options(choices)} placeholder={t("No other branch can follow this menu.")} />
        </div>
        <div aria-live="polite" className="space-y-3">
          {shown?.result ? (
            <>
              <p className="rounded-xl bg-muted p-3">
                {t("Dishes with the same name become one: {same}. Added: {added}. Only at this branch: {own}.", shown.result)}
              </p>
              {shown.result.prices > 0 ? (
                <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 py-2 font-medium">
                  <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={keepPrices} onChange={(e) => setKeepPrices(e.target.checked)} />
                  {t("Keep this branch’s own prices (dishes that differ: {n})", { n: shown.result.prices })}
                </label>
              ) : null}
            </>
          ) : shown?.error ? (
            <p role="alert" className="text-destructive">{shown.error}</p>
          ) : to ? (
            <p className="text-muted-foreground">{t("Working…")}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
          <Button type="button" disabled={busy || !shown?.result} onClick={() => void share()}>{busy ? t("Working…") : t("Share the menu")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StopSharingDialog({ branch, name, onClose, onDone }: { branch: Restaurant; name: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function stop() {
    setBusy(true);
    try {
      await ownerFetch("/api/owner/branches/menu", { method: "DELETE", body: JSON.stringify({ id: branch.id }) });
      await onDone();
      toast.success(t("{name} has its own menu again", { name }));
      onClose();
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
    }
  }
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => !next && !busy && onClose()}
      title={t("Stop sharing the menu?")}
      description={t("{name} keeps its menu as it is now. Later changes to the main menu no longer reach it.", { name })}
      confirmLabel={t("Stop sharing")}
      busy={busy}
      onConfirm={stop}
    />
  );
}
