"use client";

import { useEffect, useRef, useState } from "react";
import { GUEST_ORDER_POLL_MS } from "@/constants/orders";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import {
  clearOrderTicket,
  isOpenGuestOrder,
  loadOrderTicket,
} from "@/lib/orders/guest-ticket";
import { SheetClose } from "@/features/menu-public/components/sheet-close";
import { useExit } from "@/features/menu-public/hooks/use-exit";
import { TableBill } from "@/features/menu-public/components/table-bill";
import { useTableBill } from "@/features/menu-public/hooks/use-table-bill";
import { runningBill } from "@/lib/orders/table-bill";
import type { GuestOrderView, GuestTableBill, OrderStatus } from "@/types";
import { DEMO_TIMELINE } from "@/features/menu-public/lib/demo-order";
import { OrderJourney } from "@/features/menu-public/components/order-journey";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { BillOnWhatsApp } from "@/features/menu-public/components/bill-on-whatsapp";
import { MealFeedback } from "@/features/menu-public/components/meal-feedback";
import { ReviewPrompt } from "@/features/menu-public/components/review-prompt";
import { upiPayUrl } from "@/lib/utils/upi";
import {
  orderStatusCopy,
  type LocalizeOrderLine,
} from "@/features/menu-public/lib/order-copy";
import type { Translate } from "@/lib/i18n/ui-strings";

interface OrderStatusPanelProps {
  restaurantId: string;
  restaurantName: string;
  orderId: string;
  accessToken: string;
  /** Closed panels keep checking, so status sounds still play. */
  open: boolean;
  /** Sample menu: play this order out here instead of asking the server. */
  demoOrder?: GuestOrderView | null;
  /** Sample menu: the number typed for the bill. */
  demoPhone?: string;
  /** The order moved on (not called for the status it was opened with). */
  onStatus?: (status: OrderStatus) => void;
  onDismiss: () => void;
  onCleared?: () => void;
  /** Guest's menu language. */
  t: Translate;
  /** Shows dish names in the guest's language. */
  localizeLine?: LocalizeOrderLine;
  /** Google review invitation, shown once the order is completed. */
  review?: { url: string; restaurantName: string };
  /** Restaurant UPI ID: shows a pay button once the food is served. */
  upi?: { upiId: string; restaurantName: string };
}

/** Errors are stored as kinds so they follow a language switch. */
type PanelError = "load" | "network";

/** Poll interval after the food is ready, until staff mark it completed. */
const READY_POLL_MS = 15_000;
/** Longest wait between tries when the order can't be loaded. */
const MAX_RETRY_MS = 60_000;

const STATUS_SOUND: Partial<Record<OrderStatus, () => void>> = {
  confirmed: menuSounds.cooking,
  ready: menuSounds.ready,
  completed: menuSounds.enjoy,
  declined: menuSounds.sorry,
  cancelled: menuSounds.sorry,
};

export function OrderStatusPanel({
  restaurantId,
  restaurantName,
  orderId,
  accessToken,
  open,
  demoOrder,
  demoPhone,
  onStatus,
  onDismiss,
  onCleared,
  t,
  localizeLine,
  review,
  upi,
}: OrderStatusPanelProps) {
  const [order, setOrder] = useState<GuestOrderView | null>(demoOrder ?? null);
  const [error, setError] = useState<PanelError | null>(null);
  const [loading, setLoading] = useState(!demoOrder);
  const isDemo = Boolean(demoOrder);
  const [showBill, setShowBill] = useState(false);
  const [paidCount, setPaidCount] = useState(0);
  const { leaving, close } = useExit(onDismiss);

  // Each step of the trip has its own sound.
  const onStatusRef = useRef(onStatus);
  useEffect(() => {
    onStatusRef.current = onStatus;
  });
  const lastStatus = useRef<OrderStatus | null>(null);
  const status = order?.status;
  useEffect(() => {
    if (!status || status === lastStatus.current) return;
    const first = lastStatus.current === null;
    lastStatus.current = status;
    if (first) return;
    STATUS_SOUND[status]?.();
    onStatusRef.current?.(status);
  }, [status]);

  useEffect(() => {
    if (!isDemo) return;
    const timers = DEMO_TIMELINE.map(({ after, status: next }) =>
      window.setTimeout(() => setOrder((prev) => (prev ? { ...prev, status: next } : prev)), after),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [isDemo]);

  useEffect(() => {
    if (isDemo) return;
    let failures = 0;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function fetchOnce() {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(accessToken)}`,
        );
        const data = (await res.json()) as {
          order?: GuestOrderView;
          message?: string;
        };
        if (!res.ok || !data.order) {
          if (!cancelled) {
            setError("load");
            setLoading(false);
          }
          return null;
        }
        if (!cancelled) {
          setOrder(data.order);
          setError(null);
          setLoading(false);
        }
        return data.order;
      } catch {
        if (!cancelled) {
          setError("network");
          setLoading(false);
        }
        return null;
      }
    }

    async function loop() {
      const latest = await fetchOnce();
      if (cancelled) return;
      // Keep checking through "ready" so the guest sees it complete
      // (and the review invitation) without reopening the panel.
      const shouldPoll =
        !latest ||
        latest.status === "pending" ||
        latest.status === "confirmed" ||
        latest.status === "ready";
      if (shouldPoll) {
        // Guests are eating once it's ready: check far less often.
        const delay =
          latest?.status === "ready"
            ? READY_POLL_MS
            : latest
              ? GUEST_ORDER_POLL_MS
              : Math.min(GUEST_ORDER_POLL_MS * 2 ** failures, MAX_RETRY_MS);
        failures = latest ? 0 : failures + 1;
        timer = setTimeout(() => {
          void loop();
        }, delay);
      }
    }

    void loop();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, accessToken, isDemo]);

  const accepted = status === "confirmed" || status === "ready" || status === "completed";
  const live = useTableBill({ orderId, accessToken, on: !isDemo && accepted && open, watching: showBill, version: `${status}:${paidCount}` });
  const tableBill: GuestTableBill | null = isDemo && order && accepted
    ? { tableId: "", tableLabel: order.tableLabel, currency: order.currency, waiting: false, bills: [runningBill([order], 5, order.currency)] }
    : live;
  const billOpen = showBill && tableBill !== null;
  /** Whether they said how it was; undefined where guests aren't asked. */
  const rated = order?.feedback ?? (isDemo && status === "completed" ? "open" : undefined);
  /** The same for every guest, whatever they answer. */
  const afterMeal = (
    <>
      {rated ? <MealFeedback sent={rated === "sent"} onSend={sendFeedback} t={t} /> : null}
      {review ? <ReviewPrompt restaurantId={restaurantId} restaurantName={review.restaurantName} reviewUrl={review.url} asked={Boolean(rated)} t={t} /> : null}
    </>
  );

  const askPhone = <BillOnWhatsApp orderId={orderId} accessToken={accessToken} isDemo={isDemo} given={demoPhone} t={t} />;

  const copy = order ? orderStatusCopy(order.status, t) : null;
  const errorText =
    error === "network" ? t("statusRetrying") : error ? t("statusLoadFailed") : null;

  async function sendFeedback(rating: number, note: string) {
    if (!isDemo) {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: accessToken, rating, note }),
      });
      if (!res.ok) throw new Error();
    }
    setOrder((now) => now && { ...now, feedback: "sent" });
  }

  function handleClear() {
    clearOrderTicket(restaurantId);
    onCleared?.();
    onDismiss();
  }

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-[90] flex items-end justify-center p-4 sm:items-center ${leaving ? "mm-leaving" : ""}`}
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        aria-label={t("close")}
        data-touch="close"
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-status-title"
        className="mm-sheet-up relative z-[91] flex max-h-[min(85vh,680px)] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] border border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--menu-border-muted)] px-[22px] py-[18px]">
          <h3
            id="order-status-title"
            className="menu-heading text-lg font-bold"
          >
            {billOpen ? t("tableBill") : t("yourOrder")}
          </h3>
          <SheetClose onClick={close} label={t("close")} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-[22px] py-5">
          {loading && !order ? (
            <p className="text-center text-[var(--menu-muted)]">{t("loading")}</p>
          ) : error && !order ? (
            <p className="text-center text-[var(--menu-muted)]">{errorText}</p>
          ) : billOpen && tableBill ? (
            <>
              <TableBill bill={tableBill} restaurantId={restaurantId} isDemo={isDemo} upi={upi} pay={{ orderId, accessToken, restaurantName, onPaid: () => setPaidCount((n) => n + 1) }} t={t} localizeLine={localizeLine} />
              {tableBill.bills.length > 0 && tableBill.bills.every((b) => b.paid) ? afterMeal : askPhone}
            </>
          ) : order && copy ? (
            <>
              <OrderJourney status={order.status} t={t} />

              <div className="mt-5 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[var(--menu-muted)]">{t("orderCode")}</p>
                  <p className="menu-heading text-3xl font-bold tracking-wider">{order.shortCode}</p>
                </div>
                <p className="pb-1 text-sm font-semibold">{order.tableLabel}</p>
              </div>

              <div aria-live="polite" className="mt-4 rounded-2xl border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] px-4 py-4 text-center">
                <p className="text-base font-semibold text-[var(--menu-text)]">
                  {copy.title}
                </p>
                <p className="mt-1 text-sm text-[var(--menu-muted)]">
                  {copy.body}
                </p>
                {order.status === "declined" && order.ownerNote ? (
                  <p className="mt-2 text-sm text-[var(--menu-accent)]">
                    {order.ownerNote}
                  </p>
                ) : null}
              </div>

              {isDemo ? (
                <p className="mt-3 text-center text-xs text-[var(--menu-muted)]">{t("demoOrderNote")}</p>
              ) : null}

              {tableBill?.bills.length ? (
                <button
                  type="button"
                  onClick={() => setShowBill(true)}
                  className="mt-4 flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-[var(--menu-border)] bg-[var(--menu-pill)] px-4 text-sm font-bold"
                >
                  {t("tableBill")}
                  <span className="tabular-nums text-[var(--menu-accent)]">
                    {formatPrice(tableBill.currency, tableBill.bills.reduce((sum, b) => sum + b.total, 0))}
                  </span>
                </button>
              ) : null}

              {order.status !== "declined" && order.status !== "cancelled" ? askPhone : null}

              {/* Where tables are billed, paying happens on the bill, with GST and everyone's food. */}
              {!tableBill && upi && (order.status === "ready" || order.status === "completed") ? (
                <a
                  href={upiPayUrl({
                    upiId: upi.upiId,
                    payeeName: upi.restaurantName,
                    amount: order.total,
                    note: `Order ${order.shortCode}`,
                  })}
                  className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--menu-accent)] text-sm font-bold text-[var(--menu-page)]"
                >
                  {t("payByUpi", { amount: `${order.currency}${order.total.toLocaleString("en-IN")}` })}
                </a>
              ) : null}

              {order.status === "completed" ? afterMeal : null}

              <ul className="mt-5 space-y-2">
                {order.items.map((item, index) => {
                  const { name, detail } = localizeLine
                    ? localizeLine(item)
                    : { name: item.name, detail: item.detail };
                  return (
                  <li
                    key={`${item.id}-${index}`}
                    className="flex justify-between gap-3 border-b border-dashed border-[var(--menu-border-muted)] py-2 text-sm"
                  >
                    <span>
                      {name} × {item.quantity}
                      {detail ? (
                        <span className="block text-xs text-[var(--menu-muted)]">
                          {detail}
                        </span>
                      ) : null}
                    </span>
                    <span>
                      {formatPrice(order.currency, item.price * item.quantity)}
                    </span>
                  </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-right text-base font-bold text-[var(--menu-accent)]">
                {t("total")}: {formatPrice(order.currency, order.total)}
              </p>
              {errorText ? (
                <p className="mt-3 text-center text-xs text-[var(--menu-muted)]">
                  {errorText}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="flex gap-3 border-t border-[var(--menu-border-muted)] px-[22px] py-4">
          {billOpen ? (
            <button
              type="button"
              onClick={() => setShowBill(false)}
              className="flex-1 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 py-2.5 text-sm font-semibold"
            >
              {t("back")}
            </button>
          ) : !isOpenGuestOrder(order) && order ? (
            <button
              type="button"
              onClick={handleClear}
              className="flex-1 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 py-2.5 text-sm font-semibold"
            >
              {t("done")}
            </button>
          ) : (
            <button
              type="button"
              onClick={close}
              className="flex-1 rounded-full bg-[image:var(--menu-pill-active)] px-3.5 py-2.5 text-sm font-semibold text-[var(--menu-pill-active-text)]"
            >
              {t("keepBrowsing")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Restore an open ticket from localStorage if present. */
export function readStoredTicket(restaurantId: string | undefined): {
  orderId: string;
  accessToken: string;
} | null {
  if (!restaurantId) return null;
  const stored = loadOrderTicket(restaurantId);
  if (!stored) return null;
  return {
    orderId: stored.orderId,
    accessToken: stored.accessToken,
  };
}
