"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SwitchRow } from "@/components/ui/switch";
import { rewardText, type Loyalty } from "@/features/customers/lib/customers";
import { Field, toNumber } from "@/features/stock/components/fields";
import { getErrorMessage } from "@/lib/supabase/errors";
import { saveLoyalty } from "@/lib/supabase/customers";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

export function LoyaltyDialog({
  restaurantId, currency, loyalty, onClose, onSaved,
}: {
  restaurantId: string;
  currency: string;
  loyalty: Loyalty | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [active, setActive] = useState(loyalty?.active ?? true);
  const [visits, setVisits] = useState(String(loyalty?.visits ?? 5));
  const [kind, setKind] = useState<Loyalty["kind"]>(loyalty?.kind ?? "amount");
  const [value, setValue] = useState(String(loyalty?.value ?? 100));
  const [minBill, setMinBill] = useState(loyalty?.minBill ? String(loyalty.minBill) : "");
  const [busy, setBusy] = useState(false);

  const n = toNumber(visits);
  const off = toNumber(value);
  const min = minBill.trim() ? toNumber(minBill) : 0;
  const good = n !== null && Number.isInteger(n) && n >= 1 && n <= 50 && off !== null && off > 0 && off <= (kind === "percent" ? 100 : 100_000) && min !== null;

  async function save() {
    if (!good) return void toast.error(t("Check the numbers."));
    setBusy(true);
    try {
      await saveLoyalty(restaurantId, { active, visits: n, kind, value: off, minBill: min });
      await onSaved();
      toast.success(t("Saved"));
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Loyalty card")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <SwitchRow
            id="loyalty-on"
            title={t("Give a reward to guests who come back")}
            hint={loyalty && !loyalty.active && active ? t("Everyone starts from zero again.") : undefined}
            checked={active}
            onCheckedChange={setActive}
          />
          <Field id="loyalty-visits" label={t("After how many visits?")}>
            <Input id="loyalty-visits" inputMode="numeric" autoComplete="off" value={visits} onChange={(e) => setVisits(e.target.value)} />
          </Field>
          <Field id="loyalty-value" label={t("Off their next bill")}>
            <div className="flex gap-2">
              <Input id="loyalty-value" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} className="min-w-0 flex-1" />
              <div className="flex shrink-0 rounded-xl bg-muted p-1" role="group" aria-label={t("Discount in")}>
                {(["amount", "percent"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={kind === type}
                    aria-label={type === "percent" ? t("Percent") : t("Amount")}
                    onClick={() => setKind(type)}
                    className={cn(
                      "h-9 min-w-10 rounded-lg px-2.5 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                      kind === type ? "bg-card shadow-sm" : "text-muted-foreground",
                    )}
                  >
                    {type === "percent" ? "%" : currency}
                  </button>
                ))}
              </div>
            </div>
          </Field>
          <Field id="loyalty-min" label={t("Smallest bill that counts (optional)")}>
            <Input id="loyalty-min" inputMode="decimal" autoComplete="off" placeholder={currency} value={minBill} onChange={(e) => setMinBill(e.target.value)} />
          </Field>
          {good ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm">
              {t(n === 1 ? "After 1 visit, the next bill gets {reward}. Several bills on one day are one visit." : "After {n} visits, the next bill gets {reward}. Several bills on one day are one visit.", { n, reward: rewardText({ kind, value: off }, currency) })}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
