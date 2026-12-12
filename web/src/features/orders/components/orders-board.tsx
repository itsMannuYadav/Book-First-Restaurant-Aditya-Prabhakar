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
} from "@/lib/firebase/orders";
import { getFirebaseErrorMessage } from "@/lib/firebase/errors";
import { cn } from "@/lib/utils";
import type { OrderStatus, OwnerOrderView } from "@/types";
import { t } from "@/lib/i18n/owner";
import { tRich } from "@/lib/i18n/owner-rich";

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

function extractHttpsUrl(text: string): string | null {
  const match = text.match(/https:\/\/[^\s]+/);
  return match?.[0] ?? null;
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
      toast.error(getFirebaseErrorMessage(err));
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
          {/index/i.test(error) ? (
            <div className="mt-2 space-y-2 text-xs leading-relaxed opacity-90">
              <p>
                {tRich("Firebase needs a one-time composite index for orders. Create it, wait until status is <b>Enabled</b>, then refresh.")}
              </p>
              {extractHttpsUrl(error) ? (
                <a
                  href={extractHttpsUrl(error)!}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    buttonVariants({ size: "sm" }),
                    "inline-flex bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                  )}
                >
                  {t("Create Firestore index")}
                </a>
              ) : null}
            </div>
          ) : /permission/i.test(error) ? (
            <p className="mt-2 text-xs leading-relaxed opacity-90">
              Deploy <code>web/firestore.rules</code> in Firebase Console →
              Firestore → Rules → Publish, then refresh.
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
        <ul className="space-y-4">
          {filtered.map((order) => {
            const busy = busyId === order.id;
            return (
              <li
                key={order.id}
                className="rounded-3xl border border-[#14110e]/8 bg-white/80 p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]">
                      {order.shortCode}
                    </p>
                    <p className="mt-1 text-sm text-[#5c554a]">
                      {order.tableLabel} · {formatTime(order.createdAt)}
                    </p>
                    {order.status === "pending" || order.status === "confirmed" ? (
                      <p
                        className={cn(
                          "mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold",
                          nowMs - Date.parse(order.createdAt) > 10 * 60_000
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {t("Waiting {time}", { time: waitingFor(order.createdAt, nowMs) })}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <span className="inline-flex rounded-full bg-[#14110e]/5 px-2.5 py-1 text-xs font-semibold text-[#14110e]">
                      {statusLabel(order.status)}
                    </span>
                    <p className="mt-2 text-sm font-semibold text-[#14110e]">
                      {formatMoney(order.currency, order.total)}
                    </p>
                  </div>
                </div>

                <ul className="mt-4 space-y-1 border-t border-dashed border-[#14110e]/10 pt-3 text-sm text-[#5c554a]">
                  {order.items.map((item, index) => (
                    <li key={`${order.id}-${index}`} className="flex justify-between gap-3">
                      <span>
                        {item.name} × {item.quantity}
                        {item.detail ? (
                          <span className="block text-xs font-medium text-[#14110e]">
                            {item.detail}
                          </span>
                        ) : null}
                      </span>
                      <span className="tabular-nums">
                        {formatMoney(order.currency, item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.guestNote ? (
                  <p className="mt-3 text-sm text-[#7a7164]">
                    {t("Guest note:")} {order.guestNote}
                  </p>
                ) : null}

                {order.guestLocation ? (
                  <p className="mt-2 text-xs text-[#8a8173]">
                    {t("Distance ~{d}m · GPS ±{a}m", { d: order.guestLocation.distanceMeters, a: Math.round(order.guestLocation.accuracyMeters) })}
                  </p>
                ) : null}

                {order.ownerNote && order.status === "declined" ? (
                  <p className="mt-2 text-sm text-destructive">
                    {t("Decline reason:")} {order.ownerNote}
                  </p>
                ) : null}

                {order.status === "pending" ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        // Open the ticket inside the tap so pop-up blockers allow it.
                        if (autoKot) openKot(order.id, true);
                        void setStatus(order, "confirmed");
                      }}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                      )}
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
                  </div>
                ) : null}

                {order.status === "pending" || order.status === "confirmed" || order.status === "ready" ? (
                  <button
                    type="button"
                    onClick={() => openKot(order.id, true)}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#5c554a] underline-offset-4 hover:text-[#14110e] hover:underline"
                  >
                    <Printer className="size-4" aria-hidden />
                    {t("Print KOT")}
                  </button>
                ) : null}

                {declineFor === order.id ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder={t("Optional reason for the guest")}
                      value={declineNote}
                      onChange={(e) => setDeclineNote(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void setStatus(order, "declined", declineNote)
                      }
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "bg-destructive text-white hover:bg-destructive/90",
                      )}
                    >
                      {t("Confirm decline")}
                    </button>
                  </div>
                ) : null}

                {order.status === "confirmed" ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(order, "ready")}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                      )}
                    >
                      {t("Mark ready")}
                    </button>
                  </div>
                ) : null}

                {order.status === "ready" ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(order, "completed")}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
                      )}
                    >
                      {t("Complete")}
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
