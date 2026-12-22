"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { atSharedPrices, hasOwnPrice, sharedPriceIfOther } from "@/features/branches/lib/shared-prices";
import { getErrorMessage } from "@/lib/supabase/errors";
import { setMenuItemPrices } from "@/lib/supabase/menu-items";
import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord } from "@/types";

/** A dish of the main menu, as one branch may change it: only what it costs here. */
export function SharedDishDialog({
  item,
  currency,
  mainName,
  onClose,
  onSaved,
  onTakeOff,
}: {
  item: MenuItemRecord;
  currency: string;
  mainName: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onTakeOff: () => void;
}) {
  const [draft, setDraft] = useState({ price: item.price, variants: item.variants, addons: item.addons });
  const [busy, setBusy] = useState(false);
  const setChoice = (list: "variants" | "addons", id: string, price: number) =>
    setDraft((now) => ({ ...now, [list]: now[list].map((c) => (c.id === id ? { ...c, price } : c)) }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const missing = draft.variants.length ? draft.variants.find((v) => !(v.price > 0)) : !(draft.price > 0) ? { name: "" } : undefined;
    if (missing) {
      toast.error(missing.name ? t("Add a price for “{name}”", { name: missing.name }) : t("Add a price for this dish"));
      return;
    }
    setBusy(true);
    try {
      await setMenuItemPrices(item.id, {
        ...draft,
        price: draft.variants.length ? Math.min(...draft.variants.map((v) => v.price)) : draft.price,
      });
      await onSaved();
      toast.success(t("Price saved"));
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  const field = (id: string, label: string, price: number, onChange: (price: number) => void) => {
    const shared = sharedPriceIfOther(item, id, price);
    return (
      <div key={id} className="space-y-1.5">
        <Label htmlFor={`shared-${id}`}>{label}</Label>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted-foreground">{currency}</span>
          <Input
            id={`shared-${id}`}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            className="pl-9"
            value={price || ""}
            onChange={(e) => onChange(Number(e.target.value))}
          />
        </div>
        {shared !== undefined ? (
          <p className="text-xs text-muted-foreground">{t("Main menu: {price}", { price: `${currency}${shared}` })}</p>
        ) : null}
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <form className="grid gap-4" onSubmit={(event) => void save(event)}>
          <DialogHeader>
            <DialogTitle>{item.name}</DialogTitle>
            <DialogDescription>
              {t("Set what it costs at this branch. Name, photo and description change at {name}.", { name: mainName })}
            </DialogDescription>
          </DialogHeader>
          {draft.variants.length
            ? draft.variants.map((v) => field(v.id, v.name, v.price, (price) => setChoice("variants", v.id, price)))
            : field("", t("Price"), draft.price, (price) => setDraft((now) => ({ ...now, price })))}
          {draft.addons.map((a) => field(a.id, `+ ${a.name}`, a.price, (price) => setChoice("addons", a.id, price)))}
          {hasOwnPrice({ ...item, ...draft }) ? (
            <Button type="button" variant="outline" onClick={() => setDraft(atSharedPrices(item))}>{t("Use the main menu’s prices")}</Button>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={busy} className="text-red-700 hover:bg-red-50 hover:text-red-800 sm:mr-auto" onClick={onTakeOff}>
              {t("Don’t sell here")}
            </Button>
            <Button type="submit" disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
