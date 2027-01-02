"use client";

import { dishAt, extraOf } from "@/lib/menu/areas";
import { useState } from "react";
import { ArrowLeft, ArrowLeftRight, ChefHat, Clock, DoorOpen, Minus, Plus, Printer, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { cookingSince, isHeld, startHeld } from "@/features/orders/lib/kitchen";
import { ReasonField } from "@/features/pos/components/reason-field";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { minutesSince } from "@/features/pos/components/floor";
import { OrderPad, changeQuantity, type CartLine } from "@/features/pos/components/order-pad";
import { SettleDialog } from "@/features/pos/components/settle-dialog";
import { money, type Pos } from "@/features/pos/lib/pos";
import type { Tab } from "@/features/pos/lib/tabs";
import { APP_CHANNELS, channelName, sameRef, type AppChannel } from "@/lib/channels/names";
import { MAX_GUEST_NOTE_LENGTH } from "@/constants/orders";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { Bill, OrderStatus, OwnerOrderView } from "@/types";

const KOT_AUTO_KEY = "df:kot-auto";

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: "New order",
  confirmed: "Cooking",
  ready: "Food ready",
  completed: "Served",
  declined: "Declined",
  cancelled: "Cancelled",
};

const NEXT_STEP: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  pending: { to: "confirmed", label: "Accept" },
  confirmed: { to: "ready", label: "Mark ready" },
  ready: { to: "completed", label: "Mark served" },
};

/** One round: what was ordered, by whom, and the next thing to do with it. */
function Round({ order, pos, now }: { order: OwnerOrderView; pos: Pos; now: number }) {
  // Sent by the app itself: rejecting it is the app's business too.
  const connected = order.source === "app";
  const app = order.channel ? channelName(order.channel) : "";
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const held = isHeld(order);
  const next = held ? undefined : NEXT_STEP[order.status];
  const canCancel = connected
    ? Boolean(order.channelInfo?.cancelAsked) && order.status !== "completed"
    : (order.status === "confirmed" || order.status === "ready") && !order.billId;

  async function move(status: OrderStatus) {
    setBusy(true);
    try {
      await pos.setOrderStatus(order, status, status === "cancelled" ? reason.trim() : undefined);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
      setCancelling(false);
    }
  }

  async function start() {
    setBusy(true);
    try {
      await pos.startOrder(order);
      if (pos.printKot && window.localStorage.getItem(KOT_AUTO_KEY) === "on") pos.printKot(startHeld(order, new Date().toISOString()));
      toast.success(t("The kitchen starts now"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <p className="min-w-0 truncate text-muted-foreground">
          {connected ? app : order.source === "guest" ? t("Guest’s phone") : order.takenBy || t("Staff")} · {minutesSince(cookingSince(order), now)}
          {pos.unsent?.has(order.id) ? ` · ${t("not sent yet")}` : null}
        </p>
        <p
          className={cn(
            "shrink-0 font-semibold",
            order.status === "pending" ? "text-red-700" : order.status === "ready" ? "text-emerald-800" : "text-foreground",
          )}
        >
          {held ? t("Waiting to start") : t(STATUS_TEXT[order.status])}
        </p>
      </div>
      <ul className="mt-1.5 space-y-1">
        {order.items.map((item, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="font-semibold tabular-nums">{item.quantity}×</span> {item.name}
              {item.done && order.status === "confirmed" ? <span className="text-sm font-medium text-emerald-800"> · {t("Ready")}</span> : null}
              {item.detail ? <span className="text-sm text-muted-foreground"> · {item.detail}</span> : null}
            </span>
            {/* The app has its own prices; ours wouldn’t add up to its amount. */}
            {order.channel ? null : <span className="shrink-0 text-muted-foreground tabular-nums">{money(order.currency, item.price * item.quantity)}</span>}
          </li>
        ))}
      </ul>
      {order.guestNote ? <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-950">{order.guestNote}</p> : null}
      {canCancel && connected ? (
        <p role="alert" className="mt-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-sm font-medium text-red-900">
          {t("The customer asked {app} to cancel this. If you agree, cancel it here.", { app })}
        </p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 empty:hidden">
        {held ? (
          <Button size="sm" disabled={busy} onClick={() => void start()}>
            <ChefHat aria-hidden />
            {t("Start cooking")}
          </Button>
        ) : null}
        {next ? (
          <Button size="sm" variant={order.status === "pending" ? "default" : "outline"} disabled={busy} onClick={() => void move(next.to)}>
            {order.channel && next.to === "completed" ? t("Handed over") : t(next.label)}
          </Button>
        ) : null}
        {order.status === "pending" && !connected ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void move("declined")}>
            {t("Decline")}
          </Button>
        ) : null}
        {pos.printKot && order.status !== "pending" ? (
          <Button size="sm" variant="ghost" onClick={() => pos.printKot?.(order)}>
            <Printer aria-hidden />
            {t("Print KOT")}
          </Button>
        ) : null}
        {canCancel ? (
          <Button size="sm" variant="ghost" className="ml-auto text-destructive" disabled={busy} onClick={() => setCancelling(true)}>
            {t("Cancel order")}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("Cancel this order?")}
        description={order.channel && !connected ? t("Cancel it in the {app} app as well, and tell the kitchen.", { app }) : t("Tell the kitchen too. A cancelled order stays in your records.")}
        confirmLabel={t("Cancel order")}
        cancelLabel={t("Keep it")}
        destructive
        busy={busy}
        confirmDisabled={!connected && !reason.trim()}
        onConfirm={() => move("cancelled")}
      >
        {connected ? null : <ReasonField kind="cancel" value={reason} onChange={setReason} />}
      </ConfirmDialog>
    </li>
  );
}

/** Two or three words side by side, one of them picked. */
function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex rounded-xl bg-muted p-1" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "h-10 flex-1 rounded-lg text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
            value === id ? "bg-card shadow-sm" : "text-muted-foreground",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Stepper({ line, onChange }: { line: CartLine; onChange: (by: number) => void }) {
  const button = "grid size-9 place-items-center rounded-lg border border-input outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 pointer-coarse:size-10";
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button type="button" className={button} onClick={() => onChange(-1)} aria-label={t("One less {dish}", { dish: line.name })}>
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="w-7 text-center font-bold tabular-nums">{line.quantity}</span>
      <button type="button" className={button} onClick={() => onChange(1)} aria-label={t("One more {dish}", { dish: line.name })}>
        <Plus className="size-4" aria-hidden />
      </button>
    </span>
  );
}

const RECENT_MS = 12 * 60 * 60 * 1000;

/** What to know at the counter when the rider comes. No bill: the app makes it. */
function AppOrderInfo({ order }: { order: OwnerOrderView }) {
  const app = channelName(order.channel!);
  const info = order.channelInfo;
  const rows = [
    [t("Order number"), order.channelRef],
    [t("Pickup code"), info?.pickupCode],
    [t("Rider"), [info?.rider?.name, info?.rider?.phone, info?.rider?.state].filter(Boolean).join(" · ")],
    [t("Customer"), info?.address ? [order.customerName, order.customerPhone, info.address].filter(Boolean).join(" · ") : ""],
    [t("Order total"), money(order.currency, order.total)],
  ].filter(([, value]) => value);
  return (
    <section className="space-y-3 border-t border-border p-4" aria-label={order.tableLabel}>
      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{t("{app} makes the bill and pays its GST, so there is no bill to make here.", { app })}</p>
      {order.source === "app" && order.status !== "completed" && !info?.cancelAsked ? (
        <p className="text-sm text-muted-foreground">{t("To reject or cancel it, use the {app} app. It updates here by itself.", { app })}</p>
      ) : null}
    </section>
  );
}

/** `tab` is null for a takeaway, delivery or app order that hasn't been sent yet. */
export function TableView({
  pos,
  tab,
  app,
  freeTables,
  now,
  onBack,
}: {
  pos: Pos;
  tab: Tab | null;
  /** The new order came through Zomato or Swiggy. */
  app: boolean;
  freeTables: Tab[];
  now: number;
  onBack: () => void;
}) {
  const { currency } = pos.restaurant;
  const newCounter = tab === null;
  const area = tab && !tab.counter ? pos.restaurant.tables.find((x) => x.id === tab.id) : undefined;
  const extra = extraOf(area);
  const dishes = extra ? pos.items.map((item) => dishAt(item, extra)) : pos.items;
  const [cart, setCart] = useState<CartLine[]>([]);
  /** Lines the kitchen should wait with, by their key. */
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState("");
  const [type, setType] = useState<"takeaway" | "delivery">("takeaway");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<AppChannel>("zomato");
  const [ref, setRef] = useState("");
  const [appTotal, setAppTotal] = useState("");
  /** On phones the menu and the bill take turns. */
  const [pane, setPane] = useState<"menu" | "tab">(tab?.orders.length ? "tab" : "menu");
  const [sending, setSending] = useState(false);
  /** Kept until the order lands, so a retry can't send it twice. */
  const [orderKey, setOrderKey] = useState(() => crypto.randomUUID());
  const [settling, setSettling] = useState<Bill | "tab" | null>(null);
  /** The tab as it was when the dialog opened: paying empties the live one. */
  const [settlingTab, setSettlingTab] = useState<Tab | null>(null);
  const [moving, setMoving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeReason, setCloseReason] = useState("");
  const [busy, setBusy] = useState(false);

  const laterLines = cart.filter((line) => later.has(line.key));
  const nowLines = cart.filter((line) => !later.has(line.key));
  const canAdd = newCounter || !tab.counter;
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const unbilled = tab?.unbilled ?? [];
  const due = unbilled.reduce((sum, o) => sum + o.total, 0);
  const title = tab?.label ?? (app ? t("Zomato or Swiggy order") : t("New takeaway"));
  const typedTotal = appTotal.trim() ? Number(appTotal) : undefined;
  const appReady = !app || (Boolean(ref.trim()) && (typedTotal === undefined || typedTotal > 0));
  const twin = app && ref.trim()
    ? pos.orders.find((o) => o.channel === channel && o.status !== "cancelled" && now - Date.parse(o.createdAt) < RECENT_MS && sameRef(o.channelRef ?? "", ref))
    : undefined;

  async function send() {
    setSending(true);
    try {
      // Starters and mains are two orders: each gets its own ticket and its own clock.
      const both = laterLines.length > 0 && nowLines.length > 0;
      const place = (lines: CartLine[], key: string, wait: boolean) => pos.placeOrder({
        type: app ? "delivery" : newCounter ? type : "dine_in",
        app: app ? { channel, ref: ref.trim(), total: typedTotal } : undefined,
        tableId: tab?.id,
        items: lines.map(({ id, variantId, addonIds, quantity }) => ({ id, variantId, addonIds, quantity })),
        note: note.trim() || undefined,
        customerName: name.trim() || undefined,
        customerPhone: phone.trim() || undefined,
        key,
        ...(wait ? { later: true } : {}),
      });
      const order = await place(both ? nowLines : cart, orderKey, !both && laterLines.length > 0);
      if (both) {
        // Sent already: if the second one fails, a retry must not send these again.
        setCart(laterLines);
        const secondKey = crypto.randomUUID();
        setOrderKey(secondKey);
        await place(laterLines, secondKey, true);
      }
      setLater(new Set());
      const prints = pos.printKot && window.localStorage.getItem(KOT_AUTO_KEY) === "on";
      // The kitchen's own screen only gets it once this device is back online.
      if (!order.unsent) toast.success(t("Sent to the kitchen"));
      else if (prints) toast.success(t("Saved on this device"));
      else toast.warning(t("Saved on this device. The kitchen screen can’t show it yet: print the ticket or tell them."), { duration: 8_000 });
      // What waits gets its ticket when it starts.
      if (prints && !isHeld(order)) pos.printKot?.(order);
      setCart([]);
      setNote("");
      setOrderKey(crypto.randomUUID());
      if (newCounter) onBack();
      else setPane("tab");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      onBack();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
      setMoving(false);
      setClosing(false);
    }
  }

  function settle(target: Bill | "tab") {
    setSettlingTab(tab);
    setSettling(target);
  }

  const paneButton = (id: "menu" | "tab", label: string) => (
    <button
      type="button"
      aria-pressed={pane === id}
      onClick={() => setPane(id)}
      className={cn(
        "h-10 flex-1 rounded-lg text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        pane === id ? "bg-card shadow-sm" : "text-muted-foreground",
      )}
    >
      {label}
    </button>
  );

  const sendButton = (
    <Button size="lg" className="w-full" disabled={!cart.length || !appReady || sending} onClick={() => void send()}>
      <ChefHat aria-hidden />
      {sending ? t("Sending…") : t("Send to kitchen · {price}", { price: money(currency, (app && typedTotal) || cartTotal) })}
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="outline" size="icon" onClick={onBack} aria-label={t("Back to all tables")}>
          <ArrowLeft aria-hidden />
        </Button>
        <h1 className="min-w-0 flex-1 truncate font-heading text-2xl font-semibold">{title}</h1>
        {tab && !tab.counter && unbilled.length && unbilled.length === tab.orders.length ? (
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => setMoving(true)}>
              <ArrowLeftRight aria-hidden />
              {t("Move")}
            </Button>
            {pos.hasBilling || !pos.billsTables ? (
              <Button variant="ghost" onClick={() => setClosing(true)}>
                <DoorOpen aria-hidden />
                {t("Close")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {canAdd ? (
        <div className="flex rounded-xl bg-muted p-1 lg:hidden" role="group" aria-label={title}>
          {paneButton("menu", t("Menu"))}
          {paneButton("tab", cartCount ? t("Order ({n} new)", { n: cartCount }) : t("Order"))}
        </div>
      ) : null}

      <div className={cn("grid gap-6 lg:items-start", canAdd && "lg:grid-cols-[minmax(0,1fr)_23rem]")}>
        {canAdd ? (
          <div className={cn("min-w-0", pane !== "menu" && "hidden lg:block")}>
            {area?.extra ? <p className="mb-3 text-sm text-muted-foreground">{t("{area} prices, {n}% higher", { area: area.area!, n: area.extra })}</p> : null}
            <OrderPad items={dishes} left={pos.left} categories={pos.categories} currency={currency} cart={cart} onChange={setCart} />
            {cartCount ? (
              <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mt-4 lg:hidden">
                <Button size="lg" className="h-13 w-full justify-between shadow-lg" onClick={() => setPane("tab")}>
                  <span>{cartCount === 1 ? t("1 item") : t("{n} items", { n: cartCount })} · {money(currency, cartTotal)}</span>
                  <span>{t("Check order")}</span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          className={cn(
            "min-w-0 rounded-2xl border border-border bg-card lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto",
            canAdd && pane !== "tab" && "hidden lg:block",
            !canAdd && "max-w-xl",
          )}
        >
          {canAdd ? (
            <section className="space-y-3 p-4" aria-label={t("New items")}>
              {cart.length ? (
                <>
                  <h2 className="font-semibold">{t("New items")}</h2>
                  <ul className="space-y-2.5">
                    {cart.map((line) => (
                      <li key={line.key} className="flex items-center gap-3">
                        <span className="min-w-0 flex-1 leading-snug">
                          <span className="block font-medium break-words">{line.name}</span>
                          <span className="text-sm text-muted-foreground tabular-nums">
                            {line.detail ? `${line.detail} · ` : ""}
                            {money(currency, line.price * line.quantity)}
                          </span>
                          {newCounter || !pos.courses ? null : (
                            <button
                              type="button"
                              aria-pressed={later.has(line.key)}
                              aria-label={t("Serve {dish} later", { dish: line.name })}
                              onClick={() => {
                                const next = new Set(later);
                                if (!next.delete(line.key)) next.add(line.key);
                                setLater(next);
                              }}
                              className={cn(
                                "ml-2 inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 pointer-coarse:h-10",
                                later.has(line.key) ? "border-amber-300 bg-amber-100 text-amber-950" : "border-input text-muted-foreground",
                              )}
                            >
                              <Clock className="size-3.5" aria-hidden />
                              {t("Later")}
                            </button>
                          )}
                        </span>
                        <Stepper line={line} onChange={(by) => setCart(changeQuantity(cart, line.key, by))} />
                      </li>
                    ))}
                  </ul>
                  {laterLines.length ? (
                    <p className="text-sm text-muted-foreground">{t("The kitchen waits with these until you tap “Start cooking”.")}</p>
                  ) : null}
                  <Input
                    value={note}
                    maxLength={MAX_GUEST_NOTE_LENGTH}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t("Note for the kitchen, e.g. less spicy")}
                    aria-label={t("Note for the kitchen")}
                  />
                </>
              ) : (
                <p className="py-3 text-center text-sm text-muted-foreground">
                  {tab?.orders.length ? t("Tap dishes to add another round.") : t("Tap dishes to start the order.")}
                </p>
              )}
              {app ? (
                <div className="space-y-3">
                  <Choice label={t("Which app")} options={APP_CHANNELS.map((x) => [x, channelName(x)] as const)} value={channel} onChange={setChannel} />
                  <div className="grid grid-cols-2 items-end gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="app-ref">{t("Order number")}</Label>
                      <Input id="app-ref" autoComplete="off" maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="app-total">{t("Total in the app")}</Label>
                      <Input
                        id="app-total"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        autoComplete="off"
                        placeholder={cartTotal ? String(cartTotal) : undefined}
                        value={appTotal}
                        onChange={(e) => setAppTotal(e.target.value)}
                      />
                    </div>
                  </div>
                  {twin ? (
                    <p role="alert" className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-950">
                      {t("{order} was already entered {time} ago. Check that it isn’t the same one.", { order: twin.tableLabel, time: minutesSince(twin.createdAt, now) })}
                    </p>
                  ) : null}
                  <p className="text-sm text-muted-foreground">{t("The last 4 digits are enough. Leave the total empty if the app has your menu prices.")}</p>
                </div>
              ) : newCounter ? (
                <div className="space-y-3">
                  <Choice
                    label={t("Order type")}
                    options={[["takeaway", t("Takeaway")], ["delivery", t("Delivery")]] as const}
                    value={type}
                    onChange={setType}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="counter-name">{t("Name")}</Label>
                      <Input id="counter-name" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="counter-phone">{t("Phone")}</Label>
                      <Input id="counter-phone" type="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </div>
                  </div>
                </div>
              ) : null}
              {cart.length ? sendButton : null}
            </section>
          ) : null}

          {tab?.orders.length ? (
            <section className={cn("p-4", canAdd && "border-t border-border")} aria-label={t("Ordered so far")}>
              <h2 className="mb-3 font-semibold">{t("Ordered so far")}</h2>
              <ul className="divide-y divide-border">
                {tab.orders.map((order) => (
                  <Round key={order.id} order={order} pos={pos} now={now} />
                ))}
              </ul>
            </section>
          ) : null}

          {tab?.orders[0]?.channel ? <AppOrderInfo order={tab.orders[0]} /> : null}

          {tab?.unpaidBills.map((bill) => (
            <section key={bill.id} className="space-y-3 border-t border-border bg-sky-50 p-4" aria-label={bill.billLabel}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">
                  {t("Bill {number}", { number: bill.billLabel })}
                  {bill.splitCount ? (
                    <span className="block text-sm font-normal text-muted-foreground">{t("{n} of {total}", { n: bill.splitIndex!, total: bill.splitCount })}</span>
                  ) : null}
                </p>
                <p className="text-lg font-bold tabular-nums">{money(currency, bill.total)}</p>
              </div>
              {bill.splitCount ? (
                <p className="text-sm text-muted-foreground">{bill.lineItems.map((line) => `${line.quantity} × ${line.name}`).join(", ")}</p>
              ) : null}
              <div className="flex gap-2">
                <Button size="lg" className="flex-1" onClick={() => settle(bill)}>
                  {t("Take payment")}
                </Button>
                {pos.printBill ? (
                  <Button size="lg" variant="outline" aria-label={t("Print bill")} onClick={() => pos.printBill?.(bill)}>
                    <Printer aria-hidden />
                  </Button>
                ) : null}
              </div>
            </section>
          ))}

          {tab && unbilled.length ? (
            <div className="sticky bottom-0 space-y-2 rounded-b-2xl border-t border-border bg-card p-4">
              <div className="flex items-baseline justify-between">
                <p className="text-muted-foreground">{t("To pay, before tax")}</p>
                <p className="text-xl font-bold tabular-nums">{money(currency, due)}</p>
              </div>
              {pos.hasBilling ? (
                <Button size="lg" variant={cart.length ? "outline" : "default"} className="w-full" disabled={cart.length > 0} onClick={() => settle("tab")}>
                  <ReceiptText aria-hidden />
                  {t("Bill and payment")}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">{t("Bills and payments come with the Billing add-on. A cashier or the owner can settle this table.")}</p>
              )}
              {cart.length ? <p className="text-center text-xs text-muted-foreground">{t("Send or remove the new items first.")}</p> : null}
              {unbilled.some(isHeld) ? (
                <p className="text-center text-xs text-muted-foreground">{t("This includes dishes the kitchen hasn’t started.")}</p>
              ) : null}
              {tab.waiting.length ? (
                <p className="text-center text-xs text-muted-foreground">{t("The new order isn’t on this bill until you accept it.")}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {settling && settlingTab ? (
        <SettleDialog
          pos={pos}
          tab={settlingTab}
          bill={settling === "tab" ? undefined : settling}
          onClose={(paid) => {
            setSettling(null);
            // The rest of a split still has to pay.
            const others = settlingTab.unpaidBills.some((bill) => settling === "tab" || bill.id !== settling.id);
            if (paid && !others) onBack();
          }}
        />
      ) : null}

      <Dialog open={moving} onOpenChange={setMoving}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Move {table} to", { table: title })}</DialogTitle>
            <DialogDescription>{t("Everything ordered moves along. Pick a table that is in use to join the two.")}</DialogDescription>
          </DialogHeader>
          <ul className="grid grid-cols-3 gap-2">
            {freeTables.map((target) => (
              <li key={target.id}>
                <Button
                  variant="outline"
                  className={cn("h-14 w-full flex-col gap-0 px-2 whitespace-normal", target.orders.length > 0 && "border-brand/60 bg-brand-tint")}
                  disabled={busy}
                  onClick={() =>
                    void run(() => pos.moveTab(unbilled.map((o) => o.id), target.id), t("Moved to {table}", { table: target.label }))
                  }
                >
                  <span className="max-w-full truncate">{target.label}</span>
                  {target.orders.length ? <span className="text-xs font-normal">{t("Join")}</span> : null}
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title={t("Close {table} without a bill?", { table: title })}
        description={t("Use this when guests left or paid another way. It shows in your report as {amount} closed without a bill.", {
          amount: money(currency, due),
        })}
        confirmLabel={t("Close table")}
        destructive
        busy={busy}
        onConfirm={() => run(() => pos.closeTab(unbilled.map((o) => o.id), closeReason.trim()), t("{table} closed", { table: title }))}
        confirmDisabled={!closeReason.trim()}
      >
        <ReasonField kind="close" value={closeReason} onChange={setCloseReason} />
      </ConfirmDialog>
    </div>
  );
}
