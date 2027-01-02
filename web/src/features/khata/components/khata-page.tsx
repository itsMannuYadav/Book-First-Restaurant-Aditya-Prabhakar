"use client";

import { useCallback, useEffect, useState } from "react";
import { NotebookText, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountDialog } from "@/features/khata/components/account-dialog";
import { AccountForm } from "@/features/khata/components/account-form";
import { findAccounts, owedTotal, type CreditState } from "@/features/khata/lib/khata";
import { money } from "@/features/pos/lib/pos";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getErrorMessage } from "@/lib/supabase/errors";
import { khataNotSetUp, loadKhata } from "@/lib/supabase/khata";
import { t } from "@/lib/i18n/owner";
import { useRetry } from "@/lib/hooks/use-retry";

/** Who owes what, and taking their money. */
export function KhataPage() {
  const { restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;
  const [state, setState] = useState<CreditState | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    try {
      setState(await loadKhata(restaurantId));
      setError("");
    } catch (err) {
      setError(khataNotSetUp(err) ? t("Khata isn’t switched on yet. Run 20270105000000_khata.sql in Supabase first, then refresh.") : getErrorMessage(err));
    }
  }, [restaurantId]);
  useRetry(!state && error !== "", load);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
  }, [load]);

  const open = state?.accounts.find((a) => a.id === openId);
  const found = findAccounts(state?.accounts ?? [], query);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("Khata")} description={t("Regulars who eat now and pay later. Put a bill on their account when you take payment at the table.")} />
      {error ? <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {!state || !restaurant ? (
        error ? null : <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-card p-5">
            <div>
              <p className="text-sm text-muted-foreground">{t("Owed to you")}</p>
              <p className="font-heading text-4xl font-bold tabular-nums">{money(restaurant.currency, owedTotal(state.accounts))}</p>
            </div>
            {state.full ? (
              <Button onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                {t("New account")}
              </Button>
            ) : null}
          </section>
          {!state.accounts.length ? (
            <EmptyState
              icon={NotebookText}
              title={t("No accounts yet")}
              description={state.full ? t("Open one for each regular or office that pays at the end of the month.") : t("The owner or a manager opens accounts.")}
            />
          ) : (
            <div className="space-y-4">
              {state.accounts.length > 6 ? (
                <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name or number")} aria-label={t("Name or number")} />
              ) : null}
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {found.map((account) => (
                  <li key={account.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(account.id)}
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium break-words">{account.name}</span>
                        {account.maxOwed !== null ? (
                          <span className={account.owed > account.maxOwed ? "block text-sm text-destructive" : "block text-sm text-muted-foreground"}>
                            {t("Limit {amount}", { amount: money(restaurant.currency, account.maxOwed) })}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{account.owed ? money(restaurant.currency, account.owed) : t("Settled")}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {found.length ? null : <p className="py-10 text-center text-sm text-muted-foreground">{t("Nobody here.")}</p>}
            </div>
          )}
          {open ? <AccountDialog key={open.id} account={open} full={state.full} restaurant={restaurant} onClose={() => setOpenId(null)} onChanged={setState} /> : null}
          {adding ? (
            <AccountForm
              restaurantId={restaurant.id}
              onClose={() => setAdding(false)}
              onSaved={(next, id) => {
                setState(next);
                setAdding(false);
                setOpenId(id);
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
