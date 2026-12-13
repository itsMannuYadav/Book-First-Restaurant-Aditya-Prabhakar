"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { BILL_STATUS_LABELS } from "@/constants/billing";
import { cn } from "@/lib/utils";
import { useBills } from "@/features/billing/hooks/use-bills";
import { BillStatusBadge } from "@/features/billing/components/bill-status-badge";
import { formatDate, formatMoney } from "@/features/billing/lib/format";
import type { BillStatus } from "@/types";
import { t } from "@/lib/i18n/owner";

type StatusFilter = "all" | BillStatus;

const STATUS_TABS: StatusFilter[] = [
  "all",
  "draft",
  "finalized",
  "paid",
  "void",
];

export function BillsList() {
  const { bills, loading, error, restaurantLoading, restaurant } = useBills();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const currency = restaurant?.currency || "₹";

  const summary = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let thisMonth = 0;
    let outstandingSum = 0;
    let outstandingCount = 0;
    let draftCount = 0;
    // Today's collection by payment mode, for closing the cash drawer.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
    const istDay = (iso: string) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
    const todayByMode = { cash: 0, upi: 0, card: 0, other: 0 };
    let todayTotal = 0;
    for (const bill of bills) {
      if (bill.status === "paid" && bill.paidAt && istDay(bill.paidAt) === today) {
        todayByMode[bill.paymentMode ?? "other"] += bill.total;
        todayTotal += bill.total;
      }
      if (bill.status === "draft") draftCount += 1;
      if (bill.status === "finalized") {
        outstandingSum += bill.total;
        outstandingCount += 1;
      }
      if (bill.status === "finalized" || bill.status === "paid") {
        const day = (bill.finalizedAt || bill.createdAt).slice(0, 7);
        if (day === ym) thisMonth += bill.total;
      }
    }
    return { thisMonth, outstandingSum, outstandingCount, draftCount, todayByMode, todayTotal };
  }, [bills]);

  const filtered = useMemo(() => {
    return bills.filter((bill) => {
      if (status !== "all" && bill.status !== status) return false;
      const day = bill.createdAt.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
  }, [bills, status, from, to]);

  const busy = loading || restaurantLoading;

  const newBillButton = (
    <Link
      href={ROUTES.billingNew}
      className={cn(
        buttonVariants(),
        "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
      )}
    >
      <Plus className="size-4" />
      {t("New bill")}
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Billing")}
        title={t("Bills")}
        description={t("Create, finalize, and track customer invoices.")}
        action={newBillButton}
      />

      {!busy && bills.length > 0 ? (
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
              className="min-w-0 rounded-2xl border border-[#14110e]/8 bg-white/70 p-4 shadow-sm sm:rounded-3xl sm:p-5"
            >
              <p className="text-[11px] font-medium tracking-wide text-[#8a8173] uppercase sm:text-xs">
                {tile.label}
              </p>
              <p className="mt-1 truncate font-[family-name:var(--font-serif-display)] text-xl font-bold text-[#14110e] tabular-nums sm:mt-1.5 sm:text-2xl">
                {tile.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {!busy && summary.todayTotal > 0 ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#14110e]/8 bg-[#14110e] px-5 py-3 text-sm text-[#f4efe6]">
          <span className="font-semibold">
            {t("Collected today")}: {formatMoney(currency, summary.todayTotal)}
          </span>
          {(["cash", "upi", "card", "other"] as const)
            .filter((mode) => summary.todayByMode[mode] > 0)
            .map((mode) => (
              <span key={mode} className="text-[#f4efe6]/75">
                {t(mode === "upi" ? "UPI" : mode[0].toUpperCase() + mode.slice(1))}{" "}
                <span className="font-semibold text-[#e6c875] tabular-nums">
                  {formatMoney(currency, summary.todayByMode[mode])}
                </span>
              </span>
            ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatus(tab)}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                status === tab
                  ? "bg-[#14110e] text-[#f4efe6]"
                  : "bg-white text-[#5c554a] hover:bg-[#14110e]/5",
              )}
            >
              {tab === "all" ? t("All") : t(BILL_STATUS_LABELS[tab])}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="text-xs text-[#7a7164]">
            {t("From")}
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 h-9"
            />
          </label>
          <label className="text-xs text-[#7a7164]">
            {t("To")}
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 h-9"
            />
          </label>
          {(from || to) && (
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
              className="pb-2 text-xs text-[#8a8173] underline underline-offset-2"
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
      ) : bills.length === 0 ? (
        <EmptyState
          title={t("No bills yet")}
          description={t("Raise your first invoice — from an existing order or from scratch.")}
          action={newBillButton}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#14110e]/15 px-6 py-12 text-center text-sm text-[#8a8173]">
          {t("No bills match these filters.")}
        </div>
      ) : (
        <ul className="divide-y divide-[#14110e]/8 overflow-hidden rounded-2xl border border-[#14110e]/8 bg-white">
          {filtered.map((bill) => (
            <li key={bill.id}>
              <Link
                href={ROUTES.bill(bill.id)}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-[#14110e]/[0.03]"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#14110e]">
                    {bill.billLabel || "Draft bill"}
                  </p>
                  <p className="mt-0.5 text-sm text-[#7a7164]">
                    {bill.customerName || "Walk-in"} · {formatDate(bill.createdAt)}{" "}
                    · {bill.lineItems.length} item
                    {bill.lineItems.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-[#14110e] tabular-nums">
                    {formatMoney(bill.currency, bill.total)}
                  </span>
                  <BillStatusBadge status={bill.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
