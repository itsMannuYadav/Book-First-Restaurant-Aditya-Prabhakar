"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CountInput, NOTHING } from "@/features/cash/components/count-input";
import type { CashCount, CashOpen } from "@/features/cash/lib/cash";
import { money } from "@/features/pos/lib/pos";
import { round2 } from "@/features/billing/lib/bill-calcs";
import { Field, toNumber } from "@/features/stock/components/fields";
import { closeCash } from "@/lib/supabase/cash";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

/** Doesn't say what should be there: whoever counts would just type that. */
export function CloseDialog({ restaurantId, currency, open, onClose, onClosed }: {
  restaurantId: string;
  currency: string;
  open: CashOpen;
  onClose: () => void;
  onClosed: (count: CashCount) => void;
}) {
  const [counted, setCounted] = useState(NOTHING);
  const [left, setLeft] = useState<string | null>(null);
  // Counted again: the first note is still worth keeping.
  const [note, setNote] = useState(open.note);
  const [busy, setBusy] = useState(false);

  const total = toNumber(counted.text);
  // Usually the same float stays every night.
  const leftText = left ?? (total === null ? "" : String(Math.min(open.opening, total)));
  const stays = leftText.trim() ? toNumber(leftText) : 0;
  const good = total !== null && stays !== null && stays <= total;

  async function save() {
    if (total === null || stays === null) return void toast.error(t("Check the cash amount."));
    if (!good) return void toast.error(t("You can't leave more than you counted."));
    setBusy(true);
    try {
      onClosed(await closeCash(restaurantId, open.id, { counted: total, left: stays, pieces: counted.pieces, note: note.trim() }));
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Count and close")}</DialogTitle>
          <DialogDescription>{t("Count all the cash in the drawer. You see afterwards whether it adds up.")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <CountInput id="cash-counted" label={t("Cash in the drawer")} currency={currency} value={counted} onChange={setCounted} />
          <Field
            id="cash-left"
            label={t("Leave in the drawer for next time")}
            hint={good ? t("Take out to keep safe: {amount}", { amount: money(currency, round2(total - stays)) }) : undefined}
          >
            <Input id="cash-left" inputMode="decimal" autoComplete="off" placeholder={currency} value={leftText} onChange={(e) => setLeft(e.target.value)} />
          </Field>
          <Field id="cash-note" label={t("Note (optional)")}>
            <Input id="cash-note" autoComplete="off" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy || total === null}>{busy ? t("Saving…") : t("Close the count")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
