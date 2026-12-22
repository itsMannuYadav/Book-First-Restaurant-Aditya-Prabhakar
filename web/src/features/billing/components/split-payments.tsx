"use client";

import { useState } from "react";
import { Minus, Plus, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_PAYMENTS, balanceRows, paymentsTotal, type PaymentRow } from "@/features/billing/lib/payments";
import { round2 } from "@/features/billing/lib/bill-calcs";
import { money } from "@/features/pos/lib/pos";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import { upiPayUrl } from "@/lib/utils/upi";
import type { BillPayment } from "@/types";

const MODES = [
  { mode: "cash", label: "Cash" },
  { mode: "upi", label: "UPI" },
  { mode: "card", label: "Card" },
] as const;

/**
 * One bill paid in parts: equal shares to start with. Type one amount and the
 * others share the rest. Remount it (key) when the total changes.
 */
export function SplitPayments({
  total,
  currency,
  upi,
  busy,
  onPay,
}: {
  total: number;
  currency: string;
  /** Missing when the restaurant has no UPI ID. */
  upi?: { upiId: string; payeeName: string; note: string };
  busy: boolean;
  onPay: (payments: BillPayment[]) => void;
}) {
  const [rows, setRows] = useState<PaymentRow[]>(() => balanceRows([{ mode: "cash", amount: "" }, { mode: "upi", amount: "" }], total));
  const [qr, setQr] = useState<number | null>(null);

  const change = (index: number, next: Partial<PaymentRow>) =>
    setRows((list) => balanceRows(list.map((row, i) => (i === index ? { ...row, ...next } : row)), total));
  /** A new number of people starts again from equal shares. */
  const people = (n: number) => {
    setQr(null);
    setRows((list) =>
      balanceRows(Array.from({ length: n }, (_, i) => ({ mode: list[i]?.mode ?? "upi", amount: "" })), total),
    );
  };

  const payments = rows.map((row) => ({ mode: row.mode, amount: round2(Number(row.amount) || 0) }));
  const left = round2(total - paymentsTotal(payments));
  const ready = left === 0 && payments.every((p) => p.amount > 0);
  const shown = qr === null ? null : payments[qr];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">{t("Number of payments")}</p>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label={t("One payment fewer")} disabled={rows.length <= 2} onClick={() => people(rows.length - 1)}>
            <Minus aria-hidden />
          </Button>
          <span className="w-9 text-center text-lg font-bold tabular-nums" aria-live="polite">{rows.length}</span>
          <Button variant="outline" size="icon" aria-label={t("One payment more")} disabled={rows.length >= MAX_PAYMENTS} onClick={() => people(rows.length + 1)}>
            <Plus aria-hidden />
          </Button>
        </div>
      </div>

      <ul className="space-y-2">
        {rows.map((row, i) => (
          <li key={i} className="flex items-center gap-2">
            <div className="flex h-11 min-w-0 flex-1 rounded-xl border border-input p-1" role="group" aria-label={t("How payment {n} was made", { n: i + 1 })}>
              {MODES.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={row.mode === mode}
                  onClick={() => {
                    if (qr === i) setQr(null);
                    change(i, { mode });
                  }}
                  className={cn(
                    "min-w-0 flex-1 truncate rounded-lg px-1 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    row.mode === mode ? "bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              className="w-24 text-right tabular-nums"
              aria-label={t("Amount of payment {n}", { n: i + 1 })}
              value={row.amount}
              onChange={(e) => change(i, { amount: e.target.value, fixed: e.target.value !== "" })}
            />
            {upi ? (
              <Button
                variant="outline"
                size="icon"
                className={cn(row.mode !== "upi" && "invisible")}
                aria-label={t("Show the UPI code for payment {n}", { n: i + 1 })}
                aria-pressed={qr === i}
                disabled={payments[i].amount <= 0}
                onClick={() => setQr(qr === i ? null : i)}
              >
                <QrCode aria-hidden />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {upi && shown && shown.amount > 0 ? (
        <div className="flex flex-col items-center gap-1.5">
          <div className="rounded-xl border border-border bg-white p-2">
            <QRCodeSVG value={upiPayUrl({ upiId: upi.upiId, payeeName: upi.payeeName, amount: shown.amount, note: upi.note })} size={148} marginSize={1} title={t("Scan with any UPI app")} />
          </div>
          <p className="font-semibold tabular-nums">{money(currency, shown.amount)}</p>
        </div>
      ) : null}

      <p className={cn("text-sm font-medium", left === 0 ? "sr-only" : "text-destructive")} aria-live="polite">
        {left > 0
          ? t("{amount} still to add", { amount: money(currency, left) })
          : left < 0
            ? t("{amount} too much", { amount: money(currency, -left) })
            : t("Adds up to {amount}", { amount: money(currency, total) })}
      </p>
      <Button size="lg" className="w-full" disabled={busy || !ready} onClick={() => onPay(payments)}>
        {busy ? t("Saving…") : t("Mark {amount} paid", { amount: money(currency, total) })}
      </Button>
    </div>
  );
}
