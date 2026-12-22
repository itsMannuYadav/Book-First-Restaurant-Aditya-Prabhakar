"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/supabase/errors";
import { getDiscountLimit, saveDiscountLimit } from "@/lib/supabase/money-log";
import { t } from "@/lib/i18n/owner";

/** The most a cashier may take off a bill. Give it a `key` per restaurant. */
export function DiscountLimit({ restaurantId }: { restaurantId: string }) {
  /** Undefined until it is known, and where the SQL file wasn't run. */
  const [saved, setSaved] = useState<number | null>();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    getDiscountLimit(restaurantId)
      .then((limit) => {
        if (stale) return;
        setSaved(limit);
        setValue(limit === null || limit === undefined ? "" : String(limit));
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [restaurantId]);

  if (saved === undefined) return null;
  const next = value.trim() ? Number(value) : null;
  const valid = next === null || (next >= 0 && next <= 100);

  async function save() {
    setBusy(true);
    try {
      await saveDiscountLimit(restaurantId, next);
      setSaved(next);
      toast.success(t("Saved"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 className="font-semibold">{t("Discounts by cashiers")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("Leave it empty for no limit. You and your managers can always give more. Every discount needs a reason, and shows in Reports.")}
      </p>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void save();
        }}
      >
        <div className="w-40 space-y-1.5">
          <Label htmlFor="discount-limit">{t("At most (%)")}</Label>
          <Input
            id="discount-limit"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="any"
            placeholder={t("No limit")}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy || !valid || next === saved}>
          {busy ? t("Saving…") : t("Save")}
        </Button>
      </form>
    </section>
  );
}
