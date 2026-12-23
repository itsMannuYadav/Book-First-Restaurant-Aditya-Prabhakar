"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money } from "@/features/pos/lib/pos";
import type { TipMode } from "@/lib/supabase/feedback";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";

const MODES: Array<{ mode: TipMode; label: string }> = [
  { mode: "cash", label: "Cash" },
  { mode: "upi", label: "UPI" },
  { mode: "card", label: "Card" },
];

/**
 * After the bill is paid, never on it: the rules don't allow a service charge
 * on the food bill, or a tip added by default. Starts empty on purpose.
 */
export function TipBox({ currency, onSave }: { currency: string; onSave: (amount: number, mode: TipMode) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const amount = Number(text) || 0;

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        {saved ? t("Tip of {amount} saved. Change it", { amount: money(currency, saved) }) : t("They left a tip")}
      </Button>
    );
  }
  async function save(mode: TipMode) {
    setBusy(true);
    try {
      await onSave(amount, mode);
      setSaved(amount);
      setOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <Label htmlFor="tip-amount">{t("Tip, only what they chose to give")}</Label>
      <div className="flex gap-2">
        <Input id="tip-amount" type="number" inputMode="decimal" min={0} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
        {MODES.map(({ mode, label }) => (
          <Button key={mode} variant="outline" disabled={busy || (amount <= 0 && !saved)} onClick={() => void save(mode)}>{t(label)}</Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t("It stays off the bill. Keep cash tips out of the drawer, or the cash count won’t add up.")}</p>
    </div>
  );
}
