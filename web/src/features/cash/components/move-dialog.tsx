"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CashMove, CashState } from "@/features/cash/lib/cash";
import { Field, toNumber, useTapKey } from "@/features/stock/components/fields";
import { moveCash } from "@/lib/supabase/cash";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

const REASONS = {
  out: ["Vegetables", "Milk", "Gas", "Staff advance", "Given to the owner"],
  in: ["Change from the bank", "From the owner"],
};

export function MoveDialog({ restaurantId, currency, kind, onClose, onSaved }: {
  restaurantId: string;
  currency: string;
  kind: CashMove["kind"];
  onClose: () => void;
  onSaved: (state: CashState) => void;
}) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const tapKey = useTapKey();

  async function save() {
    const n = toNumber(amount);
    if (!n) return void toast.error(t("Check the cash amount."));
    if (!reason.trim()) return void toast.error(t("Say what it was for."));
    setBusy(true);
    try {
      onSaved(await moveCash(restaurantId, { id: tapKey(`${n}:${reason.trim()}`), kind, amount: n, reason: reason.trim() }));
      toast.success(t("Saved"));
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{kind === "out" ? t("Take cash out") : t("Put cash in")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field id="cash-amount" label={t("Amount")}>
            <Input id="cash-amount" inputMode="decimal" autoComplete="off" autoFocus placeholder={currency} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field id="cash-reason" label={t("What for?")}>
            <Input id="cash-reason" autoComplete="off" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-2">
              {REASONS[kind].map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => setReason(t(text))}
                  className="min-h-10 rounded-full border border-border bg-card px-3.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {t(text)}
                </button>
              ))}
            </div>
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
