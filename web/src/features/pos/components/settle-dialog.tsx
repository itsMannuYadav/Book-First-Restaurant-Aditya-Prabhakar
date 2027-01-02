"use client";

import { useMemo, useState } from "react";
import { Banknote, Check, CreditCard, MessageCircle, NotebookText, Printer, ReceiptText, Smartphone, Split } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Receipt } from "@/features/billing/components/receipt";
import { SendBill } from "@/features/billing/components/send-bill";
import { GuestLookup, useGuestCard } from "@/features/customers/components/guest-lookup";
import { phoneKey, rewardReady, rewardText, stampLine, stampsText } from "@/features/customers/lib/customers";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { billWhatsAppUrl } from "@/features/billing/lib/bill-message";
import { paymentsTotal } from "@/features/billing/lib/payments";
import { SplitPayments } from "@/features/billing/components/split-payments";
import type { SplitPart } from "@/features/billing/lib/split-bill";
import { ChargeAccount } from "@/features/khata/components/charge-account";
import type { CreditAccount } from "@/features/khata/lib/khata";
import { ReasonField } from "@/features/pos/components/reason-field";
import { discountPercent, overLimit } from "@/lib/pos/reasons";
import { TipBox } from "@/features/pos/components/tip-box";
import { SplitByItem } from "@/features/pos/components/split-by-item";
import { billLines } from "@/features/pos/lib/outbox";
import { money, type Pos } from "@/features/pos/lib/pos";
import type { Tab } from "@/features/pos/lib/tabs";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { MAX_SPLIT } from "@/lib/pos/schemas";
import { cn } from "@/lib/utils";
import { upiPayUrl } from "@/lib/utils/upi";
import type { Bill, BillPayment, PaymentMode } from "@/types";

const MODES = [
  { mode: "cash", label: "Cash", icon: Banknote },
  { mode: "upi", label: "UPI", icon: Smartphone },
  { mode: "card", label: "Card", icon: CreditCard },
  { mode: "split", label: "Split", icon: Split },
  { mode: "credit", label: "Khata", icon: NotebookText },
] as const;

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong ? "border-t border-border pt-2 text-lg font-bold" : "text-muted-foreground")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * Bill and payment in one place. Opens on a table's unbilled orders, or on a
 * bill that was handed over earlier and is being paid now.
 */
export function SettleDialog({
  pos,
  tab,
  bill: given,
  onClose,
}: {
  pos: Pos;
  tab: Tab;
  /** A bill already printed for this table. */
  bill?: Bill;
  /** `paid` is true once the money is in and the table can be left. */
  onClose: (paid: boolean) => void;
}) {
  /** Made here, but its payment didn’t go through yet. */
  const [made, setMade] = useState<Bill | null>(null);
  const bill = given ?? made ?? undefined;
  const { currency, taxRate, gstin, upiId, name } = pos.restaurant;
  // Fixed when the dialog opens: a round sent meanwhile must not slip onto this bill.
  const [orders] = useState(tab.unbilled);
  const [discountType, setDiscountType] = useState<"amount" | "percent">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [reason, setReason] = useState("");
  const [phone, setPhone] = useState(tab.orders.find((o) => o.customerPhone)?.customerPhone ?? "");
  /** Numbers guests typed on their own phones, which only happens to get the bill. */
  const asked = [...new Set(tab.orders.flatMap((o) => (o.source === "guest" && o.customerPhone ? [o.customerPhone] : [])))];
  const [guestName, setGuestName] = useState("");
  /** The number whose reward is on this bill. */
  const [rewardFor, setRewardFor] = useState("");
  const [mode, setMode] = useState<Exclude<PaymentMode, "other"> | "split">("cash");
  const [cash, setCash] = useState("");
  /** Kept while the dialog is open, so a retry can't bill twice. */
  const [key] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [byItem, setByItem] = useState(false);
  const [lines] = useState(() => billLines(orders));
  const [partKeys] = useState(() => Array.from({ length: MAX_SPLIT }, () => crypto.randomUUID()));
  const [done, setDone] = useState<Bill | null>(null);
  const [card, setCard] = useGuestCard(pos.guests, phone, done?.status === "paid" ? done.id : "");
  const reward = rewardFor && rewardFor === phoneKey(phone) && card && rewardReady(card.stamps, card.loyalty) ? card.loyalty : null;
  const discount = useMemo(
    () => (reward ? { type: reward.kind, value: reward.value, reward: true as const } : { type: discountType, value: Number(discountValue) || 0, reason: reason.trim() || undefined }),
    [reward, discountType, discountValue, reason],
  );

  const totals = useMemo(() => {
    if (bill) return bill;
    const lines = orders.flatMap((o) => o.items).map((i) => ({ name: i.name, quantity: i.quantity, unitPrice: i.price }));
    return computeTotals(
      normalizeLineItems(lines),
      discount,
      gstin ? (taxRate ?? 0) : 0,
      currency,
    );
  }, [bill, orders, discount, gstin, taxRate, currency]);

  const discounted = !bill && !reward && discount.value > 0;
  const limit = pos.discountLimit;
  const tooMuch = discounted && limit !== undefined && overLimit(discountPercent(discount, totals.subtotal), limit);
  /** Says what is missing; true when the bill can be made. */
  function discountOk(): boolean {
    if (tooMuch) toast.error(t("You can give up to {n}% off. Ask a manager or the owner for more.", { n: limit! }));
    else if (discounted && !reason.trim()) toast.error(t("Say why you are giving this discount."));
    else return true;
    return false;
  }

  const change = (Number(cash) || 0) - totals.total;

  const guest = { customerPhone: phone.trim() || undefined, customerName: guestName.trim() || undefined };

  /** Bill first, then the payments: if those fail, the bill is there and waits. */
  async function payInParts(payments: BillPayment[]) {
    if (!discountOk()) return;
    setBusy(true);
    try {
      const target =
        bill ?? (await pos.billOrders({ orderIds: orders.map((o) => o.id), discount, ...guest, key }));
      setMade(target);
      if (paymentsTotal(payments) !== target.total) throw new Error("The total changed. Check the amounts and try again.");
      setDone(await pos.payBill(target, payments));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  /** Bill first, then the account: refused, the bill is there and waits. */
  async function putOnAccount(account: CreditAccount) {
    if (!pos.khata || !discountOk()) return;
    setBusy(true);
    try {
      const target =
        bill ??
        (await pos.billOrders({
          orderIds: orders.map((o) => o.id),
          discount,
          customerName: guest.customerName ?? account.name,
          customerPhone: guest.customerPhone ?? (account.phone || undefined),
          key,
        }));
      setMade(target);
      setDone(await pos.khata.charge(target, account.id));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function makeBills(parts: SplitPart[]) {
    setBusy(true);
    try {
      await pos.splitBills({
        orderIds: orders.map((o) => o.id),
        ...guest,
        key,
        parts: parts.map((part, i) => ({ ...part, key: partKeys[i], lines: part.lines.map((line, n) => ({ ...line, id: `li_${n + 1}` })) })),
      });
      toast.success(t("{n} bills made. Take each payment from the table.", { n: parts.length }));
      onClose(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function finish(paymentMode?: Exclude<PaymentMode, "credit">) {
    if (!discountOk()) return;
    setBusy(true);
    try {
      setDone(
        bill && paymentMode
          ? await pos.payBill(bill, [{ mode: paymentMode, amount: bill.total }])
          : await pos.billOrders({
              orderIds: orders.map((o) => o.id),
              discount,
              ...guest,
              paymentMode,
              key,
            }),
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const paid = done.status === "paid";
    const stamps = paid ? stampLine(card, currency) : "";
    return (
      <Dialog open onOpenChange={(open) => !open && onClose(paid)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
                <Check className="size-4.5" strokeWidth={3} aria-hidden />
              </span>
              {done.paymentMode === "credit" ? t("On khata: {amount}", { amount: money(currency, done.total) }) : paid ? t("Paid {amount}", { amount: money(currency, done.total) }) : t("Bill ready: {amount}", { amount: money(currency, done.total) })}
            </DialogTitle>
            <DialogDescription>
              {paid
                ? t("Bill {number}", { number: done.billLabel })
                : t("Bill {number}. Take the payment from the table when they pay.", { number: done.billLabel })}
            </DialogDescription>
          </DialogHeader>
          {stamps && card?.loyalty ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm" aria-live="polite">
              {rewardReady(card.stamps, card.loyalty)
                ? t("Tell them: {reward} on the next visit", { reward: rewardText(card.loyalty, currency) })
                : stampsText(card.stamps, card.loyalty.visits)}
            </p>
          ) : null}
          {asked.length ? (
            <p className="flex items-center gap-2 rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium">
              <MessageCircle className="size-4 shrink-0 text-primary" aria-hidden />
              {t("{phone} asked for the bill on WhatsApp", { phone: asked.join(", ") })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {pos.printBill ? (
              <Button variant={paid ? "outline" : "default"} className="flex-1" onClick={() => pos.printBill?.(done)}>
                <Printer aria-hidden />
                {t("Print bill")}
              </Button>
            ) : null}
            <a href={billWhatsAppUrl(done, phone, stamps)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
              <MessageCircle aria-hidden />
              {t("Send on WhatsApp")}
            </a>
          </div>
          {/* Not in the demo, and not before the bill has reached the server. */}
          {pos.printBill && !pos.offline && !pos.unsent?.has(done.id) ? <SendBill billId={done.id} phone={phone || done.customerPhone} asked={asked.includes(phone)} /> : null}
          <div className="max-h-72 overflow-y-auto rounded-xl border border-border bg-muted p-3">
            <div className="mx-auto max-w-72 shadow-sm">
              <Receipt bill={done} />
            </div>
          </div>
          {paid && done.paymentMode !== "credit" && pos.saveTip ? <TipBox currency={currency} onSave={(amount, tipMode) => pos.saveTip!(done.id, amount, tipMode)} /> : null}
          <Button size="lg" variant={paid ? "default" : "outline"} onClick={() => onClose(paid)}>
            {t("Done")}
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  if (byItem && !bill) {
    return (
      <Dialog open onOpenChange={(open) => !open && !busy && onClose(false)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Separate bills for {table}", { table: tab.label })}</DialogTitle>
          </DialogHeader>
          <SplitByItem
            lines={lines}
            discount={discount}
            taxRate={gstin ? (taxRate ?? 0) : 0}
            currency={currency}
            busy={busy}
            onBack={() => setByItem(false)}
            onMake={(parts) => void makeBills(parts)}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose(false)}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{bill ? t("Take payment: {table}", { table: tab.label }) : t("Bill for {table}", { table: tab.label })}</DialogTitle>
        </DialogHeader>

        {!bill && !reward ? (
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <div className="space-y-2">
              <Label htmlFor="settle-discount">{t("Discount")}</Label>
              <Input
                id="settle-discount"
                type="number"
                inputMode="decimal"
                min={0}
                placeholder="0"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
            <div className="flex h-11 rounded-xl border border-input p-1" role="group" aria-label={t("Discount in")}>
              {(["percent", "amount"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={discountType === type}
                  aria-label={type === "percent" ? t("Percent") : t("Amount")}
                  onClick={() => setDiscountType(type)}
                  className={cn(
                    "w-11 rounded-lg text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    discountType === type ? "bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  {type === "percent" ? "%" : currency}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {tooMuch ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t("You can give up to {n}% off. Ask a manager or the owner for more.", { n: limit! })}
          </p>
        ) : discounted ? (
          <ReasonField kind="discount" value={reason} onChange={setReason} />
        ) : null}

        <dl className="space-y-1.5">
          <Row label={t("Subtotal")} value={money(currency, totals.subtotal)} />
          {totals.discount.amount > 0 ? <Row label={reward || bill?.reward ? t("Loyalty reward") : t("Discount")} value={`−${money(currency, totals.discount.amount)}`} /> : null}
          {totals.tax.rate > 0 ? <Row label={`GST ${totals.tax.rate}%`} value={money(currency, totals.tax.amount)} /> : null}
          {totals.roundOff !== 0 ? (
            <Row label={t("Round off")} value={`${totals.roundOff > 0 ? "+" : "−"}${money(currency, Math.abs(totals.roundOff))}`} />
          ) : null}
          <Row label={t("Total")} value={money(currency, totals.total)} strong />
        </dl>
        {!bill && !gstin ? (
          <p className="text-xs text-muted-foreground">{t("No GST added. Enter your GSTIN under Restaurant to charge it.")}</p>
        ) : null}

        {!bill ? (
          <div className="space-y-2">
            <Label htmlFor="settle-phone">
              {t("Guest’s phone")} <span className="font-normal text-muted-foreground">{pos.guests ? t("(for WhatsApp and their visits)") : t("(to send the bill on WhatsApp)")}</span>
            </Label>
            <Input id="settle-phone" type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
            {card ? (
              <GuestLookup
                card={card}
                guests={pos.guests}
                currency={currency}
                name={guestName}
                onName={setGuestName}
                using={Boolean(reward)}
                onUse={(using) => setRewardFor(using ? card.phone : "")}
                onChange={setCard}
              />
            ) : null}
          </div>
        ) : null}

        <div>
          <p className="mb-2 font-semibold">{t("How are they paying?")}</p>
          <div className={cn("grid gap-2", pos.khata ? "grid-cols-5" : "grid-cols-4")}>
            {MODES.filter((x) => x.mode !== "credit" || pos.khata).map(({ mode: value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 rounded-xl border-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                  mode === value ? "border-brand bg-brand-tint" : "border-border hover:bg-muted",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {t(label)}
              </button>
            ))}
          </div>
        </div>

        {mode === "upi" && upiId && totals.total > 0 ? (
          <div className="flex flex-col items-center gap-1.5">
            <div className="rounded-xl border border-border bg-white p-2">
              <QRCodeSVG value={upiPayUrl({ upiId, payeeName: name, amount: totals.total, note: tab.label })} size={148} marginSize={1} title={t("Scan with any UPI app")} />
            </div>
            <p className="text-xs text-muted-foreground">{t("Scan with any UPI app")}</p>
          </div>
        ) : null}
        {mode === "upi" && !upiId ? (
          <p className="text-xs text-muted-foreground">{t("Add your UPI ID under Restaurant to show a QR here.")}</p>
        ) : null}
        {mode === "cash" ? (
          <div className="flex items-end gap-3">
            <div className="flex-1 space-y-2">
              <Label htmlFor="settle-given">
                {t("Cash given")} <span className="font-normal text-muted-foreground">{t("(optional)")}</span>
              </Label>
              <Input id="settle-given" type="number" inputMode="decimal" min={0} value={cash} onChange={(e) => setCash(e.target.value)} />
            </div>
            {cash ? (
              <p className={cn("flex-1 pb-2.5 font-semibold", change < 0 && "text-destructive")} aria-live="polite">
                {change < 0 ? t("{amount} short", { amount: money(currency, -change) }) : t("Return {amount}", { amount: money(currency, change) })}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-2">
          {mode === "split" ? (
            <SplitPayments
              key={totals.total}
              total={totals.total}
              currency={currency}
              upi={upiId ? { upiId, payeeName: name, note: bill?.billLabel || tab.label } : undefined}
              busy={busy}
              onPay={(payments) => void payInParts(payments)}
            />
          ) : mode === "credit" ? (
            pos.khata ? (
              <ChargeAccount load={pos.khata.load} total={totals.total} currency={currency} busy={busy} onCharge={(account) => void putOnAccount(account)} />
            ) : (
              <p className="text-sm text-muted-foreground">{t("Khata needs the internet. Take another payment, or make the bill now.")}</p>
            )
          ) : (
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void finish(mode)}>
              {busy ? t("Saving…") : t("Mark {amount} paid", { amount: money(currency, totals.total) })}
            </Button>
          )}
          {!bill ? (
            <Button size="lg" variant="outline" className="w-full" disabled={busy} onClick={() => void finish()}>
              <Printer aria-hidden />
              {t("Make the bill now, pay later")}
            </Button>
          ) : null}
          {!bill && !reward && lines.reduce((sum, line) => sum + line.quantity, 0) > 1 ? (
            <Button size="lg" variant="ghost" className="w-full" disabled={busy} onClick={() => discountOk() && setByItem(true)}>
              <ReceiptText aria-hidden />
              {t("Separate bills by dish")}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
