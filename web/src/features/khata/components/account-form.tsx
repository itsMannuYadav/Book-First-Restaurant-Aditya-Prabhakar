"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CreditAccount, CreditState } from "@/features/khata/lib/khata";
import { Field, toNumber } from "@/features/stock/components/fields";
import { getErrorMessage } from "@/lib/supabase/errors";
import { saveKhataAccount } from "@/lib/supabase/khata";
import { t } from "@/lib/i18n/owner";

/** Opens an account, or changes one. */
export function AccountForm({
  restaurantId,
  account,
  onClose,
  onSaved,
}: {
  restaurantId: string;
  account?: CreditAccount;
  onClose: () => void;
  onSaved: (state: CreditState, id: string) => void;
}) {
  const [id] = useState(() => account?.id ?? crypto.randomUUID());
  const [name, setName] = useState(account?.name ?? "");
  const [phone, setPhone] = useState(account?.phone ?? "");
  const [limit, setLimit] = useState(account?.maxOwed == null ? "" : String(account.maxOwed));
  const [busy, setBusy] = useState(false);
  const max = toNumber(limit);

  async function save(closed = false) {
    setBusy(true);
    try {
      const next = await saveKhataAccount(restaurantId, { id, name: name.trim(), phone: phone.trim(), maxOwed: max, closed });
      toast.success(closed ? t("Account closed") : t("Saved"));
      onSaved(next, id);
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{account ? t("Change account") : t("New account")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field id="khata-name" label={t("Name")}>
            <Input id="khata-name" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id="khata-phone" label={t("Phone, for reminders (optional)")}>
            <Input id="khata-phone" type="tel" maxLength={20} autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field id="khata-limit" label={t("The most they may owe (optional)")}>
            <Input id="khata-limit" type="number" inputMode="decimal" min={0} step="any" autoComplete="off" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Field>
          <p className="text-sm text-muted-foreground">{t("Cashiers can’t go over the limit. You and your managers can.")}</p>
          <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim() || (Boolean(limit.trim()) && max === null)}>
            {busy ? t("Saving…") : t("Save")}
          </Button>
          {account && !account.owed ? (
            <Button type="button" variant="ghost" className="w-full text-destructive" disabled={busy} onClick={() => void save(true)}>
              {t("Close this account")}
            </Button>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}
