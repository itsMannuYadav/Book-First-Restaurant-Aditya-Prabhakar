"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Contact, Download, Gift, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { CustomerDialog } from "@/features/customers/components/customer-dialog";
import { LoyaltyDialog } from "@/features/customers/components/loyalty-dialog";
import {
  customersCsv, daysSince, FILTERS, matches, rewardReady, rewardText, search, type CustomerList, type Filter,
} from "@/features/customers/lib/customers";
import { money } from "@/features/pos/lib/pos";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { customersNotSetUp, listCustomers } from "@/lib/supabase/customers";
import { getErrorMessage } from "@/lib/supabase/errors";
import { formatWhatsApp } from "@/lib/menu/whatsapp";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import { useRetry } from "@/lib/hooks/use-retry";

const LABEL: Record<Filter, string> = { all: "Everyone", regular: "Regulars", away: "Not seen for a month", ready: "Reward ready" };
/** Long lists open quickly; searching still looks through everyone. */
const PAGE = 100;

function lastSeen(days: number): string {
  if (days <= 0) return t("Today");
  if (days === 1) return t("Yesterday");
  return t("{n} days ago", { n: days });
}

export function CustomersPage() {
  const { restaurant } = useOwnerRestaurant();
  const { staff } = useAuth();
  const restaurantId = restaurant?.id;
  const [loaded, setLoaded] = useState<CustomerList | null>(null);
  const [today, setToday] = useState("");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [openPhone, setOpenPhone] = useState<string | null>(null);
  const [setting, setSetting] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) return;
    try {
      setLoaded(await listCustomers(restaurantId));
      setToday(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
      setError("");
    } catch (err) {
      setError(customersNotSetUp(err) ? t("Customers aren’t switched on yet. Run 20261229000000_customers.sql in Supabase first, then refresh.") : getErrorMessage(err));
    }
  }, [restaurantId]);
  useRetry(!loaded && error !== "", load);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
  }, [load]);

  const loyalty = loaded?.loyalty ?? null;
  const groups = useMemo(() => {
    const people = loaded?.people ?? [];
    return Object.fromEntries(FILTERS.map((key) => [key, people.filter((p) => matches(p, key, loaded?.loyalty ?? null, today))])) as Record<Filter, CustomerList["people"]>;
  }, [loaded, today]);
  const found = useMemo(() => search(groups[filter], query), [groups, filter, query]);
  const open = loaded?.people.find((p) => p.phone === openPhone);

  function download() {
    const url = URL.createObjectURL(new Blob([customersCsv(found)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `customers-${today}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("Customers")} description={t("Who comes back, who stopped coming, and a reward for regulars.")} />
      {error ? <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {!loaded || !restaurant ? (
        error ? null : <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4">
            <Gift className="size-5 shrink-0 text-brand" aria-hidden />
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-semibold">{t("Loyalty card")}</p>
              <p className="text-sm text-muted-foreground">
                {loyalty?.active
                  ? t(loyalty.visits === 1 ? "{reward} after 1 visit" : "{reward} after {n} visits", { reward: rewardText(loyalty, restaurant.currency), n: loyalty.visits })
                  : t("Off. For example: ₹100 off after 5 visits.")}
              </p>
              {loaded.rewards.count ? (
                <p className="text-sm text-muted-foreground">
                  {t("Rewards used in the last 30 days: {n}, worth {amount}", { n: loaded.rewards.count, amount: money(restaurant.currency, loaded.rewards.value) })}
                </p>
              ) : null}
            </div>
            {staff ? null : (
              <Button variant="outline" onClick={() => setSetting(true)}>{loyalty?.active ? t("Change") : t("Set up")}</Button>
            )}
          </section>

          {!loaded.people.length ? (
            <EmptyState
              icon={Contact}
              title={t("No customers yet")}
              description={t("Type the guest’s phone number when you make a bill. Once it is paid, they show up here by themselves.")}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label={t("Show")}>
                {FILTERS.filter((key) => key !== "ready" || loyalty?.active).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      setShown(PAGE);
                    }}
                    className={cn(
                      "min-h-10 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                      filter === key ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
                    )}
                  >
                    {t(LABEL[key])} <span className="tabular-nums opacity-70">{groups[key].length}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name or number")} aria-label={t("Name or number")} className="pl-10" />
                </div>
                {staff ? null : (
                  <Button variant="outline" disabled={!found.length} onClick={download} aria-label={t("Download for Excel")} title={t("Download for Excel")}>
                    <Download aria-hidden />
                    <span className="hidden sm:inline">{t("Download for Excel")}</span>
                  </Button>
                )}
              </div>
              {found.length ? (
                <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                  {found.slice(0, shown).map((person) => (
                    <li key={person.phone}>
                      <button
                        type="button"
                        onClick={() => setOpenPhone(person.phone)}
                        className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium break-words">{person.name || formatWhatsApp(person.phone)}</span>
                          <span className="block text-sm text-muted-foreground">
                            {person.visits === 1 ? t("1 visit") : t("{n} visits", { n: person.visits })} · {lastSeen(daysSince(person.lastDay, today))}
                          </span>
                        </span>
                        {rewardReady(person.stamps, loyalty) ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">{t("Reward ready")}</span>
                        ) : null}
                        <span className="shrink-0 font-semibold tabular-nums">{money(restaurant.currency, person.spent)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">{t("Nobody here.")}</p>
              )}
              {found.length > shown ? (
                <Button variant="outline" className="w-full" onClick={() => setShown(shown + PAGE)}>{t("Show more")}</Button>
              ) : null}
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {t("Tell guests why you ask for their number, and only send offers to those who said yes. A guest can ask you to delete their details: open their name to do it.")}
          </p>
          {open ? <CustomerDialog key={open.phone} person={open} restaurant={restaurant} loyalty={loyalty} onClose={() => setOpenPhone(null)} onChanged={load} /> : null}
          {setting ? (
            <LoyaltyDialog restaurantId={restaurant.id} currency={restaurant.currency} loyalty={loyalty} onClose={() => setSetting(false)} onSaved={load} />
          ) : null}
        </>
      )}
    </div>
  );
}
