"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle, Pencil, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/constants/routes";
import { AccountForm } from "@/features/khata/components/account-form";
import { reminderUrl, type CreditAccount, type CreditEntry, type CreditState } from "@/features/khata/lib/khata";
import { money } from "@/features/pos/lib/pos";
import { istDay } from "@/features/reports/lib/days";
import { dayText, MODE_LABEL } from "@/features/reports/lib/report";
import { Field, toNumber } from "@/features/stock/components/fields";
import { getErrorMessage } from "@/lib/supabase/errors";
import { addKhataEntry, loadKhataEntries, undoKhataEntry } from "@/lib/supabase/khata";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const MODES = ["cash", "upi", "card"] as const;

/** One account: take money, remind, and everything that ever happened on it. */
export function AccountDialog({
  account,
  full,
  restaurant,
  onClose,
  onChanged,
}: {
  account: CreditAccount;
  full: boolean;
  restaurant: { id: string; name: string; currency: string };
  onClose: () => void;
  onChanged: (state: CreditState) => void;
}) {
  const [entries, setEntries] = useState<CreditEntry[] | null>(null);
  const [version, setVersion] = useState(0);
  const [kind, setKind] = useState<"payment" | "old">(account.owed ? "payment" : "old");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<(typeof MODES)[number]>("cash");
  /** Kept until it is saved, so a retry can't write it twice. */
  const [entryId, setEntryId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const m = (n: number) => money(restaurant.currency, n);

  useEffect(() => {
    let stale = false;
    loadKhataEntries(restaurant.id, account.id)
      .then((list) => !stale && setEntries(list))
      .catch((err) => !stale && toast.error(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [restaurant.id, account.id, account.owed, version]);

  async function run(work: () => Promise<CreditState>, message: string) {
    setBusy(true);
    try {
      onChanged(await work());
      setVersion((v) => v + 1);
      setAmount("");
      setEntryId(crypto.randomUUID());
      toast.success(message);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <AccountForm
        restaurantId={restaurant.id}
        account={account}
        onClose={() => setEditing(false)}
        onSaved={(next) => {
          onChanged(next);
          setEditing(false);
          if (!next.accounts.some((a) => a.id === account.id)) onClose();
        }}
      />
    );
  }

  const value = toNumber(amount) ?? 0;
  const paying = kind === "payment" && account.owed > 0;
  const tooMuch = paying && value > account.owed;
  const reminder = account.owed > 0 ? reminderUrl(account, restaurant.name, restaurant.currency) : "";
  const text = (entry: CreditEntry) =>
    entry.kind === "payment" ? t("Paid by {mode}", { mode: t(MODE_LABEL[entry.mode ?? "other"]) }) : entry.kind === "old" ? t("Owed from before") : t("Bill {number}", { number: entry.label });

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{account.name}</DialogTitle>
          <DialogDescription>{account.owed ? t("Owes {amount}", { amount: m(account.owed) }) : t("Nothing to pay")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {reminder ? (
            <a href={reminder} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
              <MessageCircle aria-hidden />
              {t("Remind on WhatsApp")}
            </a>
          ) : null}
          {full ? (
            <Button variant="outline" className="flex-1" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              {t("Change account")}
            </Button>
          ) : null}
        </div>
        {account.owed || full ? (
          <form
            className="space-y-3 rounded-xl bg-muted p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () => addKhataEntry(restaurant.id, account.id, { id: entryId, kind: paying ? "payment" : "old", amount: value, ...(paying ? { mode } : {}) }),
                paying ? t("{amount} received", { amount: m(value) }) : t("Saved"),
              );
            }}
          >
            <Field id="khata-amount" label={paying ? t("Money received") : t("What they already owe from before")}>
              <Input
                id="khata-amount"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                autoComplete="off"
                className="bg-card"
                placeholder={paying ? String(account.owed) : undefined}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            {paying ? (
              <div className="flex gap-2" role="group" aria-label={t("How are they paying?")}>
                {MODES.map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={mode === x}
                    onClick={() => setMode(x)}
                    className={cn(
                      "h-11 flex-1 rounded-xl border-2 bg-card text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                      mode === x ? "border-brand bg-brand-tint" : "border-border",
                    )}
                  >
                    {t(MODE_LABEL[x])}
                  </button>
                ))}
              </div>
            ) : null}
            {tooMuch ? <p role="alert" className="text-sm font-medium text-destructive">{t("That is more than they owe.")}</p> : null}
            <Button type="submit" className="w-full" disabled={busy || !value || tooMuch}>
              {busy ? t("Saving…") : paying ? t("Save payment") : t("Save")}
            </Button>
            {full && account.owed ? (
              <button type="button" className="min-h-10 w-full text-sm underline underline-offset-4" onClick={() => setKind(paying ? "old" : "payment")}>
                {paying ? t("Add something they owe from before") : t("Take a payment instead")}
              </button>
            ) : null}
          </form>
        ) : null}
        {!entries ? (
          <Skeleton className="h-24 rounded-xl" />
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((entry) => (
              <li key={entry.id} className="flex min-h-12 items-center gap-3 py-2">
                <span className={cn("min-w-0 flex-1", entry.undoneBy !== null && "text-muted-foreground line-through")}>
                  {entry.billId ? (
                    <Link href={ROUTES.bill(entry.billId)} className="font-medium underline-offset-2 hover:underline">
                      {text(entry)}
                    </Link>
                  ) : (
                    <span className="font-medium">{text(entry)}</span>
                  )}
                  <span className="block text-sm text-muted-foreground">
                    {dayText(istDay(entry.at))} · {entry.by || t("Owner")}
                  </span>
                </span>
                <span className={cn("shrink-0 font-semibold tabular-nums", entry.undoneBy !== null ? "text-muted-foreground line-through" : entry.kind === "payment" && "text-emerald-800")}>
                  {entry.kind === "payment" ? "−" : ""}
                  {m(entry.amount)}
                </span>
                {full && entry.kind !== "bill" && entry.undoneBy === null ? (
                  <Button size="icon" variant="ghost" disabled={busy} aria-label={t("Undo")} onClick={() => void run(() => undoKhataEntry(restaurant.id, entry.id), t("Undone"))}>
                    <Undo2 aria-hidden />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
