"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import {
  subscribeOwnerOrders,
  updateOrderStatus,
} from "@/lib/supabase/orders";
import { getErrorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import type { OrderStatus, OwnerOrderView } from "@/types";
import { t } from "@/lib/i18n/owner";

type FilterTab = "pending" | "active" | "done";

function formatMoney(currency: string, amount: number): string {
  return `${currency}${amount.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatTime(iso: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusLabel(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return t("Pending");
    case "confirmed":
      return t("Confirmed");
    case "declined":
      return t("Declined");
    case "ready":
      return t("Ready");
    case "completed":
      return t("Completed");
    case "cancelled":
      return t("Cancelled");
    default:
      return status;
  }
}

function matchesTab(order: OwnerOrderView, tab: FilterTab): boolean {
  if (tab === "pending") return order.status === "pending";
  if (tab === "active")
    return order.status === "confirmed" || order.status === "ready";
  return (
    order.status === "completed" ||
    order.status === "declined" ||
    order.status === "cancelled"
  );
}

const KOT_AUTO_KEY = "df:kot-auto";

/** "4 min" since the order came in — so nobody waits unnoticed. */
function waitingFor(iso: string, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 60_000));
  if (mins < 1) return t("just now");
  if (mins < 60) return t("{n} min", { n: mins });
  return t("{h} h {m} min", { h: Math.floor(mins / 60), m: mins % 60 });
}

function openKot(orderId: string, auto: boolean) {
  window.open(`${ROUTES.orderKot(orderId)}${auto ? "?auto=1" : ""}`, "_blank", "noopener");
}

export function OrdersBoard() {
  const { restaurant, loading: restaurantLoading } = useOwnerRestaurant();
  const [orders, setOrders] = useState<OwnerOrderView[]>([]);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<FilterTab>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineFor, setDeclineFor] = useState<string | null>(null);
  const [declineNote, setDeclineNote] = useState("");
  const [autoKot, setAutoKot] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved preference once
    setAutoKot(window.localStorage.getItem(KOT_AUTO_KEY) === "on");
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  function toggleAutoKot() {
    setAutoKot((prev) => {
      window.localStorage.setItem(KOT_AUTO_KEY, prev ? "off" : "on");
      return !prev;
    });
  }

  useEffect(() => {
    if (!restaurant?.id) return;

    const unsub = subscribeOwnerOrders(
      restaurant.id,
      (next) => {
        setOrders(next);
        setSubscriptionLoading(false);
        setError(null);
      },
      (message) => {
        setError(message);
        setSubscriptionLoading(false);
      },
    );
    return () => unsub();
  }, [restaurant?.id]);

  const filtered = useMemo(
    () => orders.filter((o) => matchesTab(o, tab)),
    [orders, tab],
  );

  const counts = useMemo(
    () => ({
      pending: orders.filter((o) => o.status === "pending").length,
      active: orders.filter(
        (o) => o.status === "confirmed" || o.status === "ready",
      ).length,
      done: orders.filter(
        (o) =>
          o.status === "completed" ||
          o.status === "declined" ||
          o.status === "cancelled",
      ).length,
    }),
    [orders],
  );

  async function setStatus(
    order: OwnerOrderView,
    status: OrderStatus,
    note?: string,
  ) {
    setBusyId(order.id);
    try {
      await updateOrderStatus(order, status, note);
      toast.success(`${t("Order")} ${order.shortCode} · ${statusLabel(status)}`);
      setDeclineFor(null);
      setDeclineNote("");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (restaurantLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="rounded-2xl border border-[#14110e]/10 px-4 py-3 text-sm text-[#5c554a]">
        {t("Create your restaurant profile first, then orders will appear here.")}
      </div>
    );
  }

  if (subscriptionLoading && !error) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Kitchen")}
        title={t("Orders")}
        description={t("Confirm or decline dine-in tickets. Guests see live status on their phone.")}
      />

      {!restaurant?.orderingEnabled ? (
        <div className="rounded-2xl border border-[#14110e]/10 bg-[#14110e]/[0.03] px-4 py-3 text-sm text-[#5c554a]">
          {t("Dine-in ordering is off. Set your venue pin, add tables, and enable ordering under Restaurant.")}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p className="font-medium break-words">{error}</p>
          {/permission/i.test(error) ? (
            <p className="mt-2 text-xs leading-relaxed opacity-90">
              Make sure the latest <code>web/supabase/migrations</code> SQL has
              been run in Supabase (SQL Editor), then refresh.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["pending", t("Pending"), counts.pending],
            ["active", t("Active"), counts.active],
            ["done", t("Done"), counts.done],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium transition-colors",
              tab === id
                ? "bg-[#14110e] text-[#f4efe6]"
                : "bg-white text-[#5c554a] hover:bg-[#14110e]/5",
            )}
          >
            {label}
            <span className="ml-2 tabular-nums opacity-70">{count}</span>
          </button>
        ))}
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-sm text-[#5c554a]">
          <input type="checkbox" checked={autoKot} onChange={toggleAutoKot} className="accent-[#14110e]" />
          <Printer className="size-4" aria-hidden />
          {t("Print KOT when I confirm")}
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#14110e]/15 px-6 py-12 text-center text-sm text-[#8a8173]">
          {tab === "pending" ? t("No pending orders yet.") : tab === "active" ? t("No active orders yet.") : t("No completed orders yet.")}
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {filtered.map((order) => {
            const busy = busyId === order.id;
            const open = order.status === "pending" || order.status === "confirmed";
            const late = open && nowMs - Date.parse(order.createdAt) > 10 * 60_000;
            const finished = !open && order.status !== "ready";
            const dark = cn(
              buttonVariants({ size: "sm" }),
              "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
            );
            return (
              <li
                key={order.id}
                className={cn(
                  "rounded-2xl border bg-white/80 px-4 py-3 shadow-sm",
                  late ? "border-red-300" : "border-[#14110e]/8",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-[family-name:var(--font-serif-display)] text-xl font-bold tracking-tight text-[#14110e]">
                        {order.shortCode}
                      </span>
                      <span className="text-sm font-medium text-[#14110e]">{order.tableLabel}</span>
                      <span className="text-xs text-[#7a7164]">{formatTime(order.createdAt)}</span>
                    </p>
                    {open ? (
                      <p
                        className={cn(
                          "mt-0.5 inline-flex rounded-full px-2 py-px text-[11px] font-semibold",
                          late ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {t("Waiting {time}", { time: waitingFor(order.createdAt, nowMs) })}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-[#14110e]">
                      {formatMoney(order.currency, order.total)}
                    </p>
                    <span className="mt-0.5 inline-flex rounded-full bg-[#14110e]/5 px-2 py-px text-[11px] font-semibold text-[#14110e]">
                      {statusLabel(order.status)}
                    </span>
                  </div>
                </div>

                {finished ? (
                  <p className="mt-1.5 truncate text-xs text-[#7a7164]">
                    {order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ")}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-0.5 border-t border-dashed border-[#14110e]/10 pt-2 text-sm text-[#14110e]">
                    {order.items.map((item, index) => (
                      <li key={`${order.id}-${index}`} className="flex justify-between gap-3">
                        <span className="min-w-0">
                          <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
                          {item.name}
                          {item.detail ? (
                            <span className="text-xs text-[#7a7164]"> · {item.detail}</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-[#7a7164]">
                          {formatMoney(order.currency, item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {order.guestNote ? (
                  <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs text-[#5c554a]">
                    {t("Guest note:")} {order.guestNote}
                  </p>
                ) : null}

                {order.ownerNote && order.status === "declined" ? (
                  <p className="mt-1.5 text-xs text-destructive">
                    {t("Decline reason:")} {order.ownerNote}
                  </p>
                ) : null}

                {!finished ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {order.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            // Open the ticket inside the tap so pop-up blockers allow it.
                            if (autoKot) openKot(order.id, true);
                            void setStatus(order, "confirmed");
                          }}
                          className={dark}
                        >
                          {t("Confirm")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeclineFor(order.id);
                            setDeclineNote("");
                          }}
                          className={cn(
                            buttonVariants({ size: "sm", variant: "outline" }),
                            "border-destructive/30 text-destructive",
                          )}
                        >
                          {t("Decline")}
                        </button>
                      </>
                    ) : null}
                    {order.status === "confirmed" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(order, "ready")}
                        className={dark}
                      >
                        {t("Mark ready")}
                      </button>
                    ) : null}
                    {order.status === "ready" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(order, "completed")}
                        className={dark}
                      >
                        {t("Complete")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openKot(order.id, true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#5c554a] underline-offset-4 hover:text-[#14110e] hover:underline"
                    >
                      <Printer className="size-3.5" aria-hidden />
                      {t("Print KOT")}
                    </button>
                    {order.guestLocation ? (
                      <span className="ml-auto text-[11px] text-[#8a8173]">
                        {t("Distance ~{d}m · GPS ±{a}m", {
                          d: order.guestLocation.distanceMeters,
                          a: Math.round(order.guestLocation.accuracyMeters),
                        })}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {declineFor === order.id ? (
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder={t("Optional reason for the guest")}
                      value={declineNote}
                      onChange={(e) => setDeclineNote(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(order, "declined", declineNote)}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "bg-destructive text-white hover:bg-destructive/90",
                      )}
                    >
                      {t("Confirm decline")}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
