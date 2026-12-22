"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { PrinterButton } from "@/features/printing/components/printer-button";
import { printSlip, usePrinterSetup } from "@/features/printing/lib/printer";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import {
  subscribeOwnerOrders,
  updateOrderStatus,
} from "@/lib/supabase/orders";
import { channelName } from "@/lib/channels/names";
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
  const { mode: printer } = usePrinterSetup();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved preference once
    setAutoKot(window.localStorage.getItem(KOT_AUTO_KEY) === "on");
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  function printKot(order: OwnerOrderView) {
    if (printer === "window") window.open(`${ROUTES.orderKot(order.id)}?auto=1`, "_blank", "noopener");
    else if (restaurant) void printSlip({ order }, restaurant);
  }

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
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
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
      <div className="rounded-2xl border border-border px-4 py-3 text-sm text-muted-foreground">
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
        title={t("Orders")}
        description={t("Confirm or decline dine-in tickets. Guests see live status on their phone.")}
      />

      {!restaurant?.orderingEnabled ? (
        <div className="rounded-2xl border border-border bg-foreground/[0.03] px-4 py-3 text-sm text-muted-foreground">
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
                ? "bg-primary text-primary-foreground"
                : "bg-white text-muted-foreground hover:bg-foreground/5",
            )}
          >
            {label}
            <span className="ml-2 tabular-nums opacity-70">{count}</span>
          </button>
        ))}
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground sm:ml-auto">
          <label htmlFor="auto-kot" className="inline-flex cursor-pointer items-center gap-2">
            <Printer className="size-4" aria-hidden />
            {t("Print KOT when I confirm")}
          </label>
          <Switch id="auto-kot" checked={autoKot} onCheckedChange={toggleAutoKot} />
          <PrinterButton restaurant={restaurant} />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {tab === "pending" ? t("No pending orders yet.") : tab === "active" ? t("No active orders yet.") : t("No completed orders yet.")}
        </div>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {filtered.map((order) => {
            const busy = busyId === order.id;
            const open = order.status === "pending" || order.status === "confirmed";
            const late = open && nowMs - Date.parse(order.createdAt) > 10 * 60_000;
            const finished = !open && order.status !== "ready";
            const dark = cn(
              buttonVariants({ size: "sm" }),
              "bg-primary text-primary-foreground hover:bg-primary-strong",
            );
            return (
              <li
                key={order.id}
                className={cn(
                  "rounded-2xl border bg-card px-4 py-3 shadow-sm",
                  late ? "border-red-300" : "border-border",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-heading text-xl font-bold tracking-tight text-foreground">
                        {order.shortCode}
                      </span>
                      <span className="text-sm font-medium text-foreground">{order.tableLabel}</span>
                      <span className="text-xs text-muted-foreground">{formatTime(order.createdAt)}</span>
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
                    <p className="text-sm font-semibold tabular-nums text-foreground">
                      {formatMoney(order.currency, order.total)}
                    </p>
                    <span className="mt-0.5 inline-flex rounded-full bg-foreground/5 px-2 py-px text-[11px] font-semibold text-foreground">
                      {statusLabel(order.status)}
                    </span>
                  </div>
                </div>

                {finished ? (
                  <p className="mt-1.5 truncate text-xs text-muted-foreground">
                    {order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ")}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-0.5 border-t border-dashed border-border pt-2 text-sm text-foreground">
                    {order.items.map((item, index) => (
                      <li key={`${order.id}-${index}`} className="flex justify-between gap-3">
                        <span className="min-w-0">
                          <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
                          {item.name}
                          {item.detail ? (
                            <span className="text-xs text-muted-foreground"> · {item.detail}</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {formatMoney(order.currency, item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {order.guestNote ? (
                  <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs text-muted-foreground">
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
                            // A new page must open inside the tap, or pop-up blockers stop it.
                            if (autoKot && printer === "window") printKot(order);
                            void setStatus(order, "confirmed").then((ok) => {
                              if (ok && autoKot && printer !== "window") printKot(order);
                            });
                          }}
                          className={dark}
                        >
                          {t("Confirm")}
                        </button>
                        {order.source !== "app" ? <button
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
                        </button> : (
                          <span className="text-xs text-muted-foreground">
                            {t("To reject or cancel it, use the {app} app. It updates here by itself.", { app: channelName(order.channel ?? "") })}
                          </span>
                        )}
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
                      onClick={() => printKot(order)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      <Printer className="size-3.5" aria-hidden />
                      {t("Print KOT")}
                    </button>
                    {order.guestLocation ? (
                      <span className="ml-auto text-[11px] text-muted-foreground">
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
