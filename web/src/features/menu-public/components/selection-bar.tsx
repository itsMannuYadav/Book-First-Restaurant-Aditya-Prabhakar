"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SheetClose } from "@/features/menu-public/components/sheet-close";
import { useExit } from "@/features/menu-public/hooks/use-exit";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";
import {
  DEFAULT_ORDER_GEO_RADIUS_METERS,
  MAX_GUEST_NOTE_LENGTH,
} from "@/constants/orders";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import type { SelectionLine } from "@/features/menu-public/hooks/use-public-menu";
import { OrderStatusPanel, readStoredTicket } from "@/features/menu-public/components/order-status-panel";
import {
  gpsErrorKey,
  orderErrorKey,
  orderStatusCopy,
  type LocalizeOrderLine,
} from "@/features/menu-public/lib/order-copy";
import { haversineDistanceMeters } from "@/lib/geo/distance";
import { requestOrderGpsFix } from "@/lib/geo/request-gps";
import {
  loadOrderTicket,
  newIdempotencyKey,
  saveOrderTicket,
} from "@/lib/orders/guest-ticket";
import { loadGuestPhone, saveGuestPhone } from "@/lib/orders/guest-phone";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import type { GuestOrderView, OrderStatus, PublicMenuTable, RestaurantPublicProfile } from "@/types";
import { createDemoOrder, DEMO_RESTAURANT_ID } from "@/features/menu-public/lib/demo-order";
import { extraOf } from "@/lib/menu/areas";
import { describeChoices } from "@/lib/menu/choices";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { AppSelect } from "@/components/ui/app-select";

type Step = "selection" | "checkout" | "submitting";

interface SelectionBarProps {
  restaurant: RestaurantPublicProfile;
  count: number;
  total: number;
  currency: string;
  lines: SelectionLine[];
  isOpen: boolean;
  /** Where the guest sits: prices can depend on it. */
  tableId: string;
  onTableChange: (id: string) => void;
  onOpenChange: (open: boolean) => void;
  /** The order went through: empty the basket quietly. */
  onOrdered: () => void;
  onClear: () => void;
  /** Line key from SelectionLine.key */
  onIncrement: (key: string) => void;
  onDecrement: (key: string) => void;
  t: Translate;
  /** Shows ordered dish names in the guest's language. */
  localizeLine?: LocalizeOrderLine;
}

/**
 * Checkout errors are kept as string keys (plus values), not text, so they
 * re-render in the new language if the guest switches mid-checkout.
 */
type FormError = { key: UiStringKey; vars?: Record<string, string | number> };

export function SelectionBar({
  restaurant,
  count,
  total,
  currency,
  lines,
  isOpen,
  tableId,
  onTableChange,
  onOpenChange,
  onOrdered,
  onClear,
  onIncrement,
  onDecrement,
  t,
  localizeLine,
}: SelectionBarProps) {
  const barVisible = count > 0 && !isOpen;
  const [checkoutStep, setCheckoutStep] = useState<Step>("selection");
  const step: Step = isOpen ? checkoutStep : "selection";
  const [guestNote, setGuestNote] = useState("");
  /** What they typed now; null shows the number remembered on this phone. */
  const [typedPhone, setTypedPhone] = useState<string | null>(null);
  const [demoPhone, setDemoPhone] = useState("");
  const [makesBills, setMakesBills] = useState(restaurant.id === DEMO_RESTAURANT_ID);
  const [honeypot, setHoneypot] = useState("");
  const [formError, setFormError] = useState<FormError | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  // The form can be taller than the screen: never leave the reason out of sight.
  useEffect(() => {
    if (formError) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [formError]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [ticket, setTicket] = useState<{
    orderId: string;
    accessToken: string;
  } | null>(null);
  // Read after the first draw: the server doesn't know this phone's order.
  useEffect(() => {
    const saved = readStoredTicket(restaurant.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see above
    if (saved) setTicket((now) => now ?? saved);
  }, [restaurant.id]);
  const { leaving, close } = useExit(() => onOpenChange(false));
  const isDemo = restaurant.id === DEMO_RESTAURANT_ID;
  const [demoOrder, setDemoOrder] = useState<GuestOrderView | null>(null);
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);

  const billPhone = typedPhone ?? (isOpen && !isDemo ? loadGuestPhone() : "");
  // Asked while they look over their dishes, so the form doesn't jump later.
  useEffect(() => {
    if (!isOpen || isDemo || makesBills || !restaurant.id) return;
    let gone = false;
    fetch(`/api/orders?restaurantId=${encodeURIComponent(restaurant.id)}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ bills: boolean }>) : null))
      .then((data) => !gone && data?.bills && setMakesBills(true))
      // Optional: without an answer it isn't asked.
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [isOpen, isDemo, makesBills, restaurant.id]);

  const requireGuestGps = restaurant.requireGuestGps !== false;

  const orderingReady = useMemo(() => {
    return Boolean(
      restaurant.id &&
        restaurant.status === "published" &&
        restaurant.orderingEnabled &&
        (restaurant.tables?.length ?? 0) > 0 &&
        (!requireGuestGps || restaurant.location),
    );
  }, [restaurant, requireGuestGps]);

  const tables: PublicMenuTable[] = restaurant.tables ?? [];
  const chosen = tables.find((table) => table.id === tableId);
  const area = extraOf(chosen) ? chosen?.area : undefined;

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, close]);

  function finishOrder() {
    menuSounds.sent();
    setOrderStatus(null);
    onOrdered();
    onOpenChange(false);
    setStatusOpen(true);
    setCheckoutStep("selection");
    setGuestNote("");
    setTypedPhone(null);
    setHoneypot("");
  }

  async function submitOrder() {
    setFormError(null);

    if (!restaurant.id || !orderingReady) {
      setFormError({ key: "errNotSetUp" });
      return;
    }
    if (requireGuestGps && !restaurant.location) {
      setFormError({ key: "errNotSetUp" });
      return;
    }
    if (!tableId) {
      setFormError({ key: "errChooseTable" });
      return;
    }
    if (lines.length === 0) {
      setFormError({ key: "errNoItems" });
      return;
    }
    const phone = makesBills ? billPhone.trim() : "";
    if (phone && !normalizeWhatsApp(phone)) {
      setFormError({ key: "billWaCheck" });
      return;
    }

    if (isDemo) {
      setDemoPhone(phone);
      setDemoOrder(
        createDemoOrder({
          tableLabel: tables.find((table) => table.id === tableId)?.label ?? "",
          currency,
          total,
          items: lines.map((line) => ({
            id: line.item.id,
            name: line.item.name,
            price: line.unitPrice,
            quantity: line.quantity,
            variantId: line.variant?.id,
            addonIds: line.addons.map((a) => a.id),
            detail: describeChoices(line.variant, line.addons),
          })),
        }),
      );
      // A new id each time restarts the sample timeline.
      setTicket({ orderId: `demo-${Date.now()}`, accessToken: "demo" });
      finishOrder();
      return;
    }

    // Soft guard: if this device already has an open ticket, show it instead.
    if (restaurant.id) {
      const existing = loadOrderTicket(restaurant.id);
      if (existing) {
        try {
          const check = await fetch(
            `/api/orders/${encodeURIComponent(existing.orderId)}?token=${encodeURIComponent(existing.accessToken)}`,
          );
          if (check.ok) {
            const payload = (await check.json()) as {
              order?: { status?: string };
            };
            const status = payload.order?.status;
            if (
              status === "pending" ||
              status === "confirmed" ||
              status === "ready"
            ) {
              setTicket({
                orderId: existing.orderId,
                accessToken: existing.accessToken,
              });
              setStatusOpen(true);
              onOpenChange(false);
              setCheckoutStep("selection");
              return;
            }
          }
        } catch {
          // Fall through and attempt a new order.
        }
      }
    }

    setCheckoutStep("submitting");

    let lat: number | undefined;
    let lng: number | undefined;
    let accuracyMeters: number | undefined;

    if (requireGuestGps) {
      const gps = await requestOrderGpsFix();
      if (!gps.ok) {
        setFormError({ key: gpsErrorKey(gps.code) });
        setCheckoutStep("checkout");
        return;
      }

      if (!restaurant.location) {
        setFormError({ key: "errNotSetUp" });
        setCheckoutStep("checkout");
        return;
      }

      const distance = haversineDistanceMeters(
        { lat: gps.lat, lng: gps.lng },
        restaurant.location,
      );
      const radius =
        restaurant.orderGeoRadiusMeters ?? DEFAULT_ORDER_GEO_RADIUS_METERS;
      if (distance > radius) {
        setFormError({ key: "errTooFar", vars: { m: Math.round(distance) } });
        setCheckoutStep("checkout");
        return;
      }

      lat = gps.lat;
      lng = gps.lng;
      accuracyMeters = gps.accuracyMeters;
    }

    const idempotencyKey = newIdempotencyKey();

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          tableId,
          items: lines.map((line) => ({
            id: line.item.id,
            quantity: line.quantity,
            ...(line.variant ? { variantId: line.variant.id } : {}),
            ...(line.addons.length
              ? { addonIds: line.addons.map((a) => a.id) }
              : {}),
          })),
          guestNote: guestNote.trim() || undefined,
          billPhone: phone || undefined,
          ...(typeof lat === "number" &&
          typeof lng === "number" &&
          typeof accuracyMeters === "number"
            ? { lat, lng, accuracyMeters }
            : {}),
          idempotencyKey,
          website: honeypot || undefined,
        }),
      });

      const data = (await res.json()) as {
        orderId?: string;
        accessToken?: string;
        shortCode?: string;
        message?: string;
        code?: string;
        meta?: { orderId?: string; distanceMeters?: number; name?: string; left?: number };
      };

      if (res.status === 409 && data.code === "IDEMPOTENCY_REPLAY") {
        setFormError({ key: "errAlreadySent" });
        setCheckoutStep("checkout");
        if (ticket) setStatusOpen(true);
        return;
      }

      if (!res.ok || !data.orderId || !data.accessToken) {
        setFormError(
          data.meta?.name
            ? { key: "errOnlyLeft", vars: { dish: data.meta.name, n: data.meta.left ?? 0 } }
            : { key: orderErrorKey(data.code) },
        );
        setCheckoutStep("checkout");
        return;
      }

      if (makesBills) saveGuestPhone(phone);
      saveOrderTicket(restaurant.id, {
        orderId: data.orderId,
        accessToken: data.accessToken,
        shortCode: data.shortCode ?? "",
      });
      setTicket({
        orderId: data.orderId,
        accessToken: data.accessToken,
      });
      finishOrder();
    } catch {
      setFormError({ key: "errNetwork" });
      setCheckoutStep("checkout");
    }
  }

  return (
    <>
      {ticket && restaurant.id && !statusOpen ? (
        <button
          type="button"
          data-touch="open"
          onClick={() => setStatusOpen(true)}
          className="fixed bottom-[5.5rem] left-1/2 z-40 -translate-x-1/2 rounded-full border border-[var(--menu-border)] bg-[var(--menu-surface)] px-4 py-2 text-xs font-semibold text-[var(--menu-text)] shadow-md"
        >
          {t("viewYourOrder")}
          {orderStatus ? (
            <span className="ml-1.5 text-[var(--menu-accent)]">{orderStatusCopy(orderStatus, t).title}</span>
          ) : null}
        </button>
      ) : null}

      <div
        className={`fixed bottom-5 left-1/2 z-40 flex w-[calc(100%-40px)] max-w-[600px] items-center justify-between rounded-full bg-[image:var(--menu-pill-active)] px-[22px] py-3.5 text-[var(--menu-pill-active-text)] shadow-[0_12px_35px_rgba(0,0,0,0.45)] transition-transform duration-350 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] ${
          barVisible
            ? "-translate-x-1/2 translate-y-0"
            : "pointer-events-none -translate-x-1/2 translate-y-[140%]"
        }`}
        aria-live="polite"
        aria-hidden={!barVisible}
      >
        <div className="flex flex-col">
          <span className="text-[0.82rem] font-medium opacity-90">
            {count === 1 ? t("itemSelected") : t("itemsSelected", { n: count })}
          </span>
          <span key={count} className="mm-pop origin-left text-[1.15rem] font-bold">
            {t("total")}: {formatPrice(currency, total)}
          </span>
        </div>
        <button
          type="button"
          data-touch="open"
          onClick={() => onOpenChange(true)}
          className="rounded-full bg-[var(--menu-surface)] px-[18px] py-2 text-[0.85rem] font-bold text-[var(--menu-text)] shadow-md"
        >
          {t("viewSelection")}
        </button>
      </div>

      {isOpen ? (
        <div
          className={`fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center ${leaving ? "mm-leaving" : ""}`}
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
            aria-labelledby="selection-dialog-title"
            className="mm-sheet-up relative z-[81] flex max-h-[min(80vh,640px)] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] border border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--menu-border-muted)] px-[22px] py-[18px]">
              <h3
                id="selection-dialog-title"
                className="menu-heading text-lg font-bold"
              >
                {step === "checkout" || step === "submitting"
                  ? t("checkoutTitle")
                  : t("yourItems")}
              </h3>
              <SheetClose onClick={close} label={t("close")} />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-[22px] py-5">
              {step === "selection" ? (
                lines.length === 0 ? (
                  <p className="text-center text-[var(--menu-muted)]">
                    {t("noItemsSelected")}
                  </p>
                ) : (
                  <>
                    {lines.map(({ key, item, quantity, detail, unitPrice }) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 border-b border-dashed border-[var(--menu-border-muted)] py-2.5"
                      >
                        <div className="min-w-0">
                          <strong className="text-[var(--menu-text)]">
                            {item.name}
                          </strong>
                          {detail ? (
                            <p className="text-xs text-[var(--menu-muted)]">
                              {detail}
                            </p>
                          ) : null}
                          <div className="mt-1 flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={t("removeOne", { name: item.name })}
                              onClick={() => onDecrement(key)}
                              className="flex size-9 items-center justify-center rounded-full border border-[var(--menu-border)] text-base transition-transform active:scale-90"
                            >
                              −
                            </button>
                            <span key={quantity} className="mm-pop min-w-6 text-center text-sm font-semibold tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={t("addOne", { name: item.name })}
                              onClick={() => onIncrement(key)}
                              className="flex size-9 items-center justify-center rounded-full border border-[var(--menu-border)] text-base transition-transform active:scale-90"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="shrink-0 font-medium text-[var(--menu-text)]">
                          {formatPrice(currency, unitPrice * quantity)}
                        </div>
                      </div>
                    ))}
                    <div className="mt-4 text-right text-[1.1rem] font-bold text-[var(--menu-accent)]">
                      {t("total")}: {formatPrice(currency, total)}
                    </div>
                  </>
                )
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--menu-muted)]">
                    {requireGuestGps
                      ? t("checkoutIntroGps")
                      : t("checkoutIntro")}
                  </p>

                  <div className="space-y-2">
                    <label
                      htmlFor="table-select"
                      className="text-sm font-semibold"
                    >
                      {t("tableLabel")}
                    </label>
                    <AppSelect
                      tone="menu"
                      id="table-select"
                      value={tableId}
                      disabled={step === "submitting"}
                      onValueChange={onTableChange}
                      placeholder={t("tableSelect")}
                      options={tables.map((table) => ({
                        value: table.id,
                        label: table.label,
                      }))}
                    />
                    <p className="flex justify-between gap-3 pt-1 font-semibold" aria-live="polite">
                      <span>
                        {t("total")}
                        {area ? <span className="block text-sm font-normal text-[var(--menu-muted)]">{t("areaPrices", { area })}</span> : null}
                      </span>
                      <span className="tabular-nums">{formatPrice(currency, total)}</span>
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="guest-note"
                      className="text-sm font-semibold"
                    >
                      {t("noteLabel")}
                    </label>
                    <textarea
                      id="guest-note"
                      value={guestNote}
                      maxLength={MAX_GUEST_NOTE_LENGTH}
                      disabled={step === "submitting"}
                      onChange={(e) => setGuestNote(e.target.value)}
                      placeholder={t("notePlaceholder")}
                      className="min-h-20 w-full rounded-xl border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3 py-2 text-sm text-[var(--menu-text)]"
                    />
                  </div>

                  {makesBills ? (
                    <div className="space-y-2">
                      <label htmlFor="bill-phone" className="text-sm font-semibold">
                        {t("billWaOptional")}
                      </label>
                      <input
                        id="bill-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={20}
                        value={billPhone}
                        disabled={step === "submitting"}
                        onChange={(e) => {
                          setTypedPhone(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="98765 43210"
                        aria-describedby="bill-phone-note"
                        className="h-11 w-full rounded-xl border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3 text-base text-[var(--menu-text)]"
                      />
                      <p id="bill-phone-note" className="text-xs text-[var(--menu-muted)]">{t("billWaOrderNote")}</p>
                    </div>
                  ) : null}

                  {/* Honeypot for bots — visually hidden */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
                  >
                    <label htmlFor="website">Website</label>
                    <input
                      id="website"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  {formError ? (
                    <p ref={errorRef} role="alert" className="rounded-xl border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3 py-2 text-sm text-[var(--menu-accent)]">
                      {t(formError.key, formError.vars)}
                    </p>
                  ) : null}

                  {step === "submitting" ? (
                    <p className="text-center text-sm text-[var(--menu-muted)]">
                      {requireGuestGps
                        ? t("sendingGps")
                        : t("sendingPlain")}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="flex gap-3 border-t border-[var(--menu-border-muted)] bg-[var(--menu-surface)] px-[22px] py-4">
              {step === "selection" ? (
                <>
                  <button
                    type="button"
                    onClick={onClear}
                    className="flex-1 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 py-2.5 text-sm font-semibold text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)]"
                  >
                    {t("clearSelection")}
                  </button>
                  {orderingReady ? (
                    <button
                      type="button"
                      disabled={lines.length === 0}
                      onClick={() => {
                        setFormError(null);
                        setCheckoutStep("checkout");
                      }}
                      className="flex-[2] rounded-full bg-[image:var(--menu-pill-active)] px-3.5 py-2.5 text-sm font-semibold text-[var(--menu-pill-active-text)] shadow-md disabled:opacity-50"
                    >
                      {t("placeOrder")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title={t("errNotSetUp")}
                      className="flex-[2] rounded-full bg-[image:var(--menu-pill-active)] px-3.5 py-2.5 text-sm font-semibold text-[var(--menu-pill-active-text)] opacity-50 shadow-md"
                    >
                      {t("orderingUnavailable")}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={step === "submitting"}
                    onClick={() => setCheckoutStep("selection")}
                    className="flex-1 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {t("back")}
                  </button>
                  <button
                    type="button"
                    disabled={step === "submitting"}
                    onClick={() => void submitOrder()}
                    className="flex-[2] rounded-full bg-[image:var(--menu-pill-active)] px-3.5 py-2.5 text-sm font-semibold text-[var(--menu-pill-active-text)] shadow-md disabled:opacity-60"
                  >
                    {step === "submitting" ? t("sending") : t("confirmOrder")}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Stays mounted while closed, so the guest still hears the food coming. */}
      {ticket && restaurant.id ? (
        <OrderStatusPanel
          key={ticket.orderId}
          open={statusOpen}
          demoOrder={isDemo ? demoOrder : null}
          demoPhone={demoPhone}
          onStatus={(status) => {
            setOrderStatus(status);
            if (status === "ready" && !isOpen) setStatusOpen(true);
          }}
          restaurantId={restaurant.id}
          restaurantName={restaurant.name}
          orderId={ticket.orderId}
          accessToken={ticket.accessToken}
          onDismiss={() => setStatusOpen(false)}
          onCleared={() => {
            setTicket(null);
            setOrderStatus(null);
          }}
          t={t}
          localizeLine={localizeLine}
          review={
            restaurant.googleReviewUrl
              ? { url: restaurant.googleReviewUrl, restaurantName: restaurant.name }
              : undefined
          }
          upi={
            restaurant.upiId
              ? { upiId: restaurant.upiId, restaurantName: restaurant.name }
              : undefined
          }
        />
      ) : null}
    </>
  );
}
