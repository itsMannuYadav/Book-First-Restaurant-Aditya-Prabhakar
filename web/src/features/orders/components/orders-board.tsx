"use client";

import { useEffect, useMemo, useState } from "react";
import { ChefHat, Printer } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { PrinterButton } from "@/features/printing/components/printer-button";
import { printSlip, usePrinterSetup } from "@/features/printing/lib/printer";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { StationsDialog } from "@/features/orders/components/stations-dialog";
import { useKitchen } from "@/features/orders/hooks/use-kitchen";
import { cookingSince, isHeld, linesAt, OTHER_STATION, startHeld, tickets, type Kitchen } from "@/features/orders/lib/kitchen";
import { ownerFetch } from "@/lib/owner/api-client";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import {
  listOwnerOrders,
  subscribeOwnerOrders,
  updateOrderStatus,
} from "@/lib/supabase/orders";
import { useNearby } from "@/features/pos/lib/nearby-work";
import { applyOps, mergeOps, type Op } from "@/features/pos/lib/outbox";
import { forgetSent, queue, useOutbox } from "@/features/pos/lib/sync";
import { isOnline, useOnline } from "@/lib/offline/connection";
import { channelName } from "@/lib/channels/names";
import { getErrorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import type { OrderStatus, OwnerOrderView, Restaurant } from "@/types";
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
/** Which station this screen stands at. */
const STATION_KEY = "df:kitchen-station";

/** "4 min" since the order came in — so nobody waits unnoticed. */
function waitingFor(iso: string, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 60_000));
  if (mins < 1) return t("just now");
  if (mins < 60) return t("{n} min", { n: mins });
  return t("{h} h {m} min", { h: Math.floor(mins / 60), m: mins % 60 });
}

type CookStep = { action: "start" } | { action: "cooked"; itemIds: string[] };
const cooked = (order: OwnerOrderView, itemIds: string[]) => order.items.map((line) => (itemIds.includes(line.id) ? { ...line, done: true as const } : line));

/** The board itself. The dashboard gives it live orders, the public sample its own. */
export function OrdersBoardView({
  restaurant,
  orders,
  error = null,
  kitchen,
  canPrint = true,
  setOrderStatus,
  cookOrder,
  onStationsSaved,
}: {
  restaurant: Restaurant;
  orders: OwnerOrderView[];
  error?: string | null;
  kitchen: Kitchen | null;
  canPrint?: boolean;
  setOrderStatus: (order: OwnerOrderView, status: OrderStatus, note?: string) => Promise<void>;
  cookOrder: (order: OwnerOrderView, step: CookStep) => Promise<void>;
  /** Missing when this person may not set up stations. */
  onStationsSaved?: () => void;
}) {
  const [tab, setTab] = useState<FilterTab>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineFor, setDeclineFor] = useState<string | null>(null);
  const [declineNote, setDeclineNote] = useState("");
  const [autoKot, setAutoKot] = useState(false);
  const { mode: printer } = usePrinterSetup();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chosen, setChosen] = useState("");
  const [settingUp, setSettingUp] = useState(false);
  const stations = kitchen?.stations.length ? [...kitchen.stations, { id: OTHER_STATION, name: t("Everything else") }] : [];
  // A station that was removed falls back to the whole kitchen.
  const station = stations.find((s) => s.id === chosen);
  const mine = (order: OwnerOrderView) => (station && kitchen ? linesAt(kitchen, order, station.id) : order.items);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved preference once
    setAutoKot(window.localStorage.getItem(KOT_AUTO_KEY) === "on");
    setChosen(window.localStorage.getItem(STATION_KEY) ?? "");
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  function printKot(order: OwnerOrderView) {
    if (printer === "window") {
      window.open(`${ROUTES.orderKot(order.id)}?auto=1${station ? `&station=${encodeURIComponent(station.id)}` : ""}`, "_blank", "noopener");
    } else {
      const slips = station ? [{ order: { ...order, items: mine(order) }, station: station.name }] : tickets(kitchen, order, t("Everything else"));
      for (const slip of slips) void printSlip(slip, restaurant);
    }
  }

  function toggleAutoKot() {
    setAutoKot((prev) => {
      window.localStorage.setItem(KOT_AUTO_KEY, prev ? "off" : "on");
      return !prev;
    });
  }

  // At one station, only orders with something for it, and not what it has finished.
  const here = station ? orders.filter((o) => mine(o).some((line) => tab !== "active" || o.status !== "confirmed" || !line.done)) : orders;
  const filtered = here.filter((o) => matchesTab(o, tab));

  const atStation = station ? orders.filter((o) => mine(o).length) : orders;
  const counts = {
    pending: atStation.filter((o) => matchesTab(o, "pending")).length,
    active: atStation.filter((o) => matchesTab(o, "active") && (!station || o.status !== "confirmed" || mine(o).some((line) => !line.done))).length,
    done: atStation.filter((o) => matchesTab(o, "done")).length,
  };

  async function setStatus(
    order: OwnerOrderView,
    status: OrderStatus,
    note?: string,
  ) {
    setBusyId(order.id);
    try {
      await setOrderStatus(order, status, note);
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

  /** Starts what was waiting, or ticks off this station's dishes. */
  async function cook(order: OwnerOrderView, step: CookStep) {
    setBusyId(order.id);
    try {
      await cookOrder(order, step);
      if (step.action === "start") toast.success(t("The kitchen starts now"));
      else if (cooked(order, step.itemIds).every((line) => line.done)) toast.success(`${t("Order")} ${order.shortCode} · ${statusLabel("ready")}`);
      else toast.success(t("Your dishes are ready. Others are still cooking."));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Orders")}
        description={t("Confirm or decline dine-in tickets. Guests see live status on their phone.")}
      />

      {!restaurant.orderingEnabled ? (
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
        {canPrint ? <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground sm:ml-auto">
          <label htmlFor="auto-kot" className="inline-flex cursor-pointer items-center gap-2">
            <Printer className="size-4" aria-hidden />
            {t("Print KOT when I confirm")}
          </label>
          <Switch id="auto-kot" checked={autoKot} onCheckedChange={toggleAutoKot} />
          <PrinterButton restaurant={restaurant} />
          {kitchen && onStationsSaved ? (
            <Button size="sm" variant="outline" onClick={() => setSettingUp(true)}>
              <ChefHat aria-hidden />
              {t("Stations")}
            </Button>
          ) : null}
        </div> : null}
      </div>

      {stations.length ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Kitchen stations")}>
          {[{ id: "", name: t("Whole kitchen") }, ...stations].map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={(station?.id ?? "") === s.id}
              onClick={() => {
                window.localStorage.setItem(STATION_KEY, s.id);
                setChosen(s.id);
              }}
              className={cn(
                "h-10 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                (station?.id ?? "") === s.id ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground",
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {tab === "pending" ? t("No pending orders yet.") : tab === "active" ? t("No active orders yet.") : t("No completed orders yet.")}
        </div>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {filtered.map((order) => {
            const busy = busyId === order.id;
            const held = isHeld(order);
            const lines = mine(order);
            const elsewhere = order.items.length - lines.length;
            const open = !held && (order.status === "pending" || order.status === "confirmed");
            const late = open && nowMs - Date.parse(cookingSince(order)) > 10 * 60_000;
            const finished = !open && !held && order.status !== "ready";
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
                        {t("Waiting {time}", { time: waitingFor(cookingSince(order), nowMs) })}
                      </p>
                    ) : held ? (
                      <p className="mt-0.5 inline-flex rounded-full bg-sky-100 px-2 py-px text-[11px] font-semibold text-sky-950">
                        {t("Cook later: wait for the waiter")}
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
                    {lines.map((item, index) => (
                      <li key={`${order.id}-${index}`} className={cn("flex justify-between gap-3", (held || (item.done && order.status === "confirmed")) && "text-muted-foreground")}>
                        <span className="min-w-0">
                          <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
                          {item.name}
                          {item.detail ? (
                            <span className="text-xs text-muted-foreground"> · {item.detail}</span>
                          ) : null}
                          {item.done && order.status === "confirmed" ? <span className="text-xs font-semibold text-emerald-800"> · {t("Ready")}</span> : null}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {formatMoney(order.currency, item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                    {elsewhere ? (
                      <li className="text-xs text-muted-foreground">{t("and {n} more from other stations", { n: elsewhere })}</li>
                    ) : null}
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
                        onClick={() => void (held ? cook(order, { action: "start" }) : station ? cook(order, { action: "cooked", itemIds: [...new Set(lines.map((line) => line.id))] }) : setStatus(order, "ready"))}
                        className={dark}
                      >
                        {held ? t("Start cooking") : t("Mark ready")}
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
                    {canPrint ? <button
                      type="button"
                      onClick={() => printKot(order)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      <Printer className="size-3.5" aria-hidden />
                      {t("Print KOT")}
                    </button> : null}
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

      {settingUp && kitchen && onStationsSaved ? (
        <StationsDialog
          restaurantId={restaurant.id}
          stations={kitchen.stations}
          onClose={() => setSettingUp(false)}
          onSaved={() => {
            setSettingUp(false);
            onStationsSaved();
          }}
        />
      ) : null}
    </div>
  );
}

export function OrdersBoard() {
  const { restaurant, loading: restaurantLoading } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;
  const { hasModule } = useAuth();
  const { kitchen, reload } = useKitchen(restaurantId);
  const [orders, setOrders] = useState<OwnerOrderView[] | null>(null);
  const nearby = useNearby();
  const online = useOnline();
  const { ops, sent, sending } = useOutbox();
  const shown = useMemo(() => {
    const here = (op: Op) => op.restaurantId === restaurantId;
    return applyOps({ orders: orders ?? [], bills: [], calls: [] }, mergeOps([...sent, ...ops].filter(here), nearby.ops.filter(here))).orders;
  }, [orders, nearby.ops, ops, sent, restaurantId]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    return subscribeOwnerOrders(
      restaurantId,
      (next) => {
        setOrders(next);
        setError(null);
      },
      setError,
    );
  }, [restaurantId]);

  // Without internet, or for an order only a device nearby has, it is saved here and sent later.
  const later = (order: OwnerOrderView) => !isOnline() || nearby.ops.some((op) => op.kind === "order" && op.order.id === order.id);
  const saveStatus = (order: OwnerOrderView, to: OrderStatus) => queue(order.restaurantId, { kind: "status", orderId: order.id, to }).then(() => {});

  // Work just sent stays drawn on top until the list includes it.
  useEffect(() => {
    if (!restaurantId || !sent.length || sending || !online) return;
    let stopped = false;
    const sync = () =>
      listOwnerOrders(restaurantId)
        .then((next) => {
          if (stopped) return;
          setOrders(next);
          forgetSent(sent);
        })
        .catch(() => {});
    void sync();
    const retry = window.setInterval(sync, 15_000);
    return () => {
      stopped = true;
      window.clearInterval(retry);
    };
  }, [restaurantId, sent, sending, online]);

  async function changeStatus(order: OwnerOrderView, status: OrderStatus, note?: string) {
    if (order.source === "staff" && (status === "ready" || status === "completed") && later(order)) return saveStatus(order, status);
    await updateOrderStatus(order, status, note);
  }

  async function cookOrder(order: OwnerOrderView, step: CookStep) {
    if (order.source === "staff" && later(order)) {
      if (step.action === "start") return void (await queue(order.restaurantId, { kind: "start", orderId: order.id }));
      if (!cooked(order, step.itemIds).every((line) => line.done)) throw new Error(t("No internet, so one station can’t tick off its part. Mark the whole order ready when all of it is."));
      return saveStatus(order, "ready");
    }
    await ownerFetch("/api/pos/table", { method: "POST", body: JSON.stringify({ restaurantId: order.restaurantId, orderIds: [order.id], ...step }) });
    let next = startHeld(order, new Date().toISOString());
    if (step.action === "cooked") {
      const items = cooked(order, step.itemIds);
      const all = items.every((line) => line.done);
      // The app is told here, for the whole order at once.
      if (all && order.source === "app") await updateOrderStatus(order, "ready");
      next = { ...order, items, ...(all ? { status: "ready" as const } : {}) };
    }
    setOrders((list) => list?.map((o) => (o.id === order.id ? { ...o, items: next.items, status: next.status, statusHistory: next.statusHistory } : o)) ?? null);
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

  if (!orders && !error) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <OrdersBoardView
      restaurant={restaurant}
      orders={shown}
      // The notice above says it already.
      error={online ? error : null}
      kitchen={kitchen}
      setOrderStatus={changeStatus}
      cookOrder={cookOrder}
      onStationsSaved={hasModule("menu") && hasModule("kitchen") ? reload : undefined}
    />
  );
}
