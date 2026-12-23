"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { findAccounts, wouldPass, type CreditAccount, type CreditState } from "@/features/khata/lib/khata";
import { money } from "@/features/pos/lib/pos";
import { getErrorMessage } from "@/lib/supabase/errors";
import { khataNotSetUp } from "@/lib/supabase/khata";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

/** Whose account does this bill go on? */
export function ChargeAccount({
  load,
  total,
  currency,
  busy,
  onCharge,
}: {
  load: () => Promise<CreditState>;
  total: number;
  currency: string;
  busy: boolean;
  onCharge: (account: CreditAccount) => void;
}) {
  const [state, setState] = useState<CreditState | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState("");

  useEffect(() => {
    let stale = false;
    load()
      .then((next) => !stale && setState(next))
      .catch((err) => {
        if (!stale) setError(khataNotSetUp(err) ? t("Khata isn’t switched on yet. The owner can do it from the Khata page.") : getErrorMessage(err));
      });
    return () => {
      stale = true;
    };
  }, [load]);

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!state) return <Skeleton className="h-24 rounded-xl" />;
  if (!state.accounts.length) {
    return <p className="text-sm text-muted-foreground">{t("No accounts yet. The owner or a manager opens them on the Khata page.")}</p>;
  }
  const account = state.accounts.find((a) => a.id === picked);
  const over = account ? wouldPass(account, total) : false;
  return (
    <div className="space-y-3">
      {state.accounts.length > 6 ? (
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name or number")} aria-label={t("Name or number")} />
      ) : null}
      <ul className="max-h-52 space-y-1.5 overflow-y-auto">
        {findAccounts(state.accounts, query).map((a) => (
          <li key={a.id}>
            <button
              type="button"
              aria-pressed={picked === a.id}
              onClick={() => setPicked(a.id)}
              className={cn(
                "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border-2 px-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                picked === a.id ? "border-brand bg-brand-tint" : "border-border hover:bg-muted",
              )}
            >
              <span className="min-w-0 font-medium break-words">{a.name}</span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{t("Owes {amount}", { amount: money(currency, a.owed) })}</span>
            </button>
          </li>
        ))}
      </ul>
      {over ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t("{name} may owe up to {amount}.", { name: account!.name, amount: money(currency, account!.maxOwed!) })}{" "}
          {state.full ? null : t("Ask a manager or the owner.")}
        </p>
      ) : null}
      <Button size="lg" className="w-full" disabled={busy || !account || !total || (over && !state.full)} onClick={() => account && onCharge(account)}>
        {busy ? t("Saving…") : t("Put {amount} on the account", { amount: money(currency, total) })}
      </Button>
    </div>
  );
}
