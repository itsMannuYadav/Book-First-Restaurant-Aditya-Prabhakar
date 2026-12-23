"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Receipt, Search } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { BILL_STATUS_LABELS } from "@/constants/billing";
import { paymentsOf } from "@/features/billing/lib/payments";
import { cn } from "@/lib/utils";
import { useBills, useBillTotals } from "@/features/billing/hooks/use-bills";
import { BillStatusBadge } from "@/features/billing/components/bill-status-badge";
import { ExtraPayments } from "@/features/payments/components/extra-payments";
import { formatDate, formatMoney } from "@/features/billing/lib/format";
import { istDay } from "@/features/reports/lib/days";
import type { Bill, BillStatus } from "@/types";
import { t } from "@/lib/i18n/owner";

type StatusFilter = "all" | BillStatus;

const STEP = 100;

const STATUS_TABS: StatusFilter[] = [
  "all",
  "draft",
  "finalized",
  "paid",
  "void",
];

/** What the list is asked for. */
function useBillQuery() {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(STEP);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  /** A new question starts at the newest bills again. */
  const ask = (change: () => void) => {
    change();
    setLimit(STEP);
  };
  return { status, setStatus, from, setFrom, to, setTo, typed, setTyped, search, limit, setLimit, ask };
}

type Query = ReturnType<typeof useBillQuery>;

/** Bills already loaded, in this tab only: the public sample. */
export function LocalBillsList({ bills, currency, onOpen }: { bills: Bill[]; currency: string; onOpen: (bill: Bill) => void }) {
  const query = useBillQuery();
  const text = query.search.toLowerCase();
  const found = bills
    .filter((bill) => {
      const day = istDay(bill.createdAt);
      return (
        (query.status === "all" || bill.status === query.status) &&
        (!query.from || day >= query.from) &&
        (!query.to || day <= query.to) &&
        (!text || [bill.billLabel, bill.customerName, bill.customerPhone].some((x) => x?.toLowerCase().includes(text)))
      );
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <BillsView query={query} bills={found.slice(0, query.limit)} more={found.length > query.limit} totals={bills} currency={currency} onOpen={onOpen} />;
}

export function BillsList() {
  const query = useBillQuery();
  const { status, from, to, search, limit } = query;
  const { bills, more, loading, loadingMore, error, restaurantLoading, restaurant } = useBills(
    { status: status === "all" ? undefined : status, from, to, search },
    limit,
  );
  const totals = useBillTotals(restaurant?.id);
  return (
    <div className="space-y-4">
      {restaurant ? <ExtraPayments key={restaurant.id} restaurantId={restaurant.id} currency={restaurant.currency || "₹"} /> : null}
      <BillsView
        query={query}
        bills={bills}
        more={more}
        busy={loading || restaurantLoading}
        loadingMore={loadingMore}
        error={error}
        totals={totals}
        currency={restaurant?.currency || "₹"}
      />
    </div>
  );
}

function BillsView({
  query,
  bills,
  more,
  busy = false,
  loadingMore = false,
  error = null,
  totals,
  currency,
  onOpen,
}: {
  query: Query;
  bills: Bill[];
  more: boolean;
  busy?: boolean;
  loadingMore?: boolean;
  error?: string | null;
  totals: Bill[] | null;
  currency: string;
  /** Opens a bill here instead of on its own page. */
  onOpen?: (bill: Bill) => void;
}) {
  const { status, setStatus, from, setFrom, to, setTo, typed, setTyped, search, limit, setLimit, ask } = query;
  const filtering = status !== "all" || Boolean(from || to || search);

  const summary = useMemo(() => {
    let thisMonth = 0;
    let outstandingSum = 0;
    let outstandingCount = 0;
    let draftCount = 0;
    // Today's collection by payment mode, for closing the cash drawer.
    const today = istDay(new Date());
    const todayByMode = { cash: 0, upi: 0, card: 0, other: 0, credit: 0 };
    let todayTotal = 0;
    for (const bill of totals ?? []) {
      if (bill.status === "paid" && bill.paidAt && istDay(bill.paidAt) === today) {
        for (const { mode, amount } of paymentsOf(bill)) {
          todayByMode[mode] += amount;
          // On khata: nothing came in yet.
          if (mode !== "credit") todayTotal += amount;
        }
      }
      if (bill.status === "draft") draftCount += 1;
      if (bill.status === "finalized") {
        outstandingSum += bill.total;
        outstandingCount += 1;
      }
      if (bill.status === "finalized" || bill.status === "paid") {
        if (istDay(bill.finalizedAt || bill.createdAt).slice(0, 7) === today.slice(0, 7)) thisMonth += bill.total;
      }
    }
    return { thisMonth, outstandingSum, outstandingCount, draftCount, todayByMode, todayTotal };
  }, [totals]);

  const newBillButton = onOpen ? undefined : (
    <Link
      href={ROUTES.billingNew}
      className={cn(
        buttonVariants(),
        "gap-2 bg-primary text-primary-foreground hover:bg-primary-strong",
      )}
    >
      <Plus className="size-4" />
      {t("New bill")}
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Bills")}
        description={t("Create, finalize, and track customer invoices.")}
        action={newBillButton}
      />

      {totals && (totals.length > 0 || bills.length > 0) ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
          {[
            { label: t("Billed this month"), value: formatMoney(currency, summary.thisMonth) },
            {
              label: `${t("Outstanding")} · ${summary.outstandingCount}`,
              value: formatMoney(currency, summary.outstandingSum),
            },
            { label: t("Open drafts"), value: String(summary.draftCount) },
          ].map((tile) => (
            <div
              key={tile.label}
              className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:rounded-2xl sm:p-5"
            >
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:text-xs">
                {tile.label}
              </p>
              <p className="mt-1 truncate font-heading text-xl font-bold text-foreground tabular-nums sm:mt-1.5 sm:text-2xl">
                {tile.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {summary.todayTotal > 0 ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-border bg-foreground px-5 py-3 text-sm text-primary-foreground">
          <span className="font-semibold">
            {t("Collected today")}: {formatMoney(currency, summary.todayTotal)}
          </span>
          {(["cash", "upi", "card", "other"] as const)
            .filter((mode) => summary.todayByMode[mode] > 0)
            .map((mode) => (
              <span key={mode} className="text-primary-foreground/75">
                {t(mode === "upi" ? "UPI" : mode[0].toUpperCase() + mode.slice(1))}{" "}
                <span className="font-semibold text-brand-soft tabular-nums">
                  {formatMoney(currency, summary.todayByMode[mode])}
                </span>
              </span>
            ))}
        </div>
      ) : null}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={typed}
          onChange={(e) => ask(() => setTyped(e.target.value))}
          placeholder={t("Bill number, name or phone")}
          aria-label={t("Find a bill")}
          className="pl-10"
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={status === tab}
              onClick={() => ask(() => setStatus(tab))}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                status === tab
                  ? "bg-primary text-primary-foreground"
                  : "bg-white text-muted-foreground hover:bg-foreground/5",
              )}
            >
              {tab === "all" ? t("All") : t(BILL_STATUS_LABELS[tab])}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="text-xs text-muted-foreground">
            {t("From")}
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => ask(() => setFrom(e.target.value))}
              className="mt-1 h-9"
            />
          </label>
          <label className="text-xs text-muted-foreground">
            {t("To")}
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => ask(() => setTo(e.target.value))}
              className="mt-1 h-9"
            />
          </label>
          {(from || to) && (
            <button
              type="button"
              onClick={() =>
                ask(() => {
                  setFrom("");
                  setTo("");
                })
              }
              className="pb-2 text-xs text-muted-foreground underline underline-offset-2"
            >
              {t("Clear")}
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {/permission|insufficient/i.test(error) ? (
            <>
              <p className="font-medium">{t("Billing isn’t fully switched on yet.")}</p>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                {t("Your account has the Billing module, but access is still propagating. Try signing out and back in. If it persists, the team may need to publish the latest database rules.")}
              </p>
            </>
          ) : (
            error
          )}
        </div>
      ) : null}

      {busy ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error && bills.length === 0 ? null : bills.length === 0 && !filtering ? (
        <EmptyState
          icon={Receipt}
          title={t("No bills yet")}
          description={t("Raise your first invoice — from an existing order or from scratch.")}
          action={newBillButton}
        />
      ) : bills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {t("No bills match these filters.")}
        </div>
      ) : (
        <>
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
          {bills.map((bill) => {
            const look = "flex w-full flex-wrap items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-foreground/[0.03]";
            const row = (
              <>
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {bill.billLabel || t("Draft bill")}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {bill.customerName || bill.tableLabel || t("Walk-in")} · {formatDate(bill.createdAt)} ·{" "}
                    {bill.lineItems.length === 1 ? t("1 item") : t("{n} items", { n: bill.lineItems.length })}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-foreground tabular-nums">
                    {formatMoney(bill.currency, bill.total)}
                  </span>
                  <BillStatusBadge status={bill.status} />
                </div>
              </>
            );
            return (
              <li key={bill.id}>
                {onOpen ? (
                  <button type="button" className={look} onClick={() => onOpen(bill)}>{row}</button>
                ) : (
                  <Link href={ROUTES.bill(bill.id)} className={look}>{row}</Link>
                )}
              </li>
            );
          })}
        </ul>
        {more ? (
          <Button type="button" variant="outline" className="w-full" disabled={loadingMore} onClick={() => setLimit(limit + STEP)}>
            {loadingMore ? t("Loading…") : t("Show older bills")}
          </Button>
        ) : null}
        </>
      )}
    </div>
  );
}
