"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { SplitPayments } from "@/features/billing/components/split-payments";
import { Banknote, CreditCard, Smartphone, Split } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { formatMoney } from "@/features/billing/lib/format";
import { upiPayUrl } from "@/lib/utils/upi";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";
import type { Bill, BillPayment, PaymentMode } from "@/types";

const MODES: Array<{ mode: PaymentMode; label: string; icon: typeof Banknote }> = [
  { mode: "upi", label: "UPI", icon: Smartphone },
  { mode: "cash", label: "Cash", icon: Banknote },
  { mode: "card", label: "Card", icon: CreditCard },
];

/** Show the guest a UPI QR for the exact amount, then record how they paid. */
export function CollectPayment({
  bill,
  upiId,
  busy,
  onPaid,
}: {
  bill: Bill;
  upiId?: string;
  busy: boolean;
  onPaid: (payments: BillPayment[]) => void;
}) {
  const currency = bill.currency || "₹";
  const [splitting, setSplitting] = useState(false);
  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-white p-5 sm:grid-cols-[auto_1fr]">
      {upiId ? (
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-xl border border-border bg-white p-2">
            <QRCodeSVG
              value={upiPayUrl({
                upiId,
                payeeName: bill.restaurantSnapshot.name,
                amount: bill.total,
                note: bill.billLabel,
              })}
              size={148}
              marginSize={1}
            />
          </div>
          <p className="text-xs text-muted-foreground">{t("Scan with any UPI app")}</p>
        </div>
      ) : null}
      <div className="flex flex-col justify-center">
        <p className="text-sm text-muted-foreground">{t("Amount to collect")}</p>
        <p className="font-heading text-3xl font-bold text-foreground">
          {formatMoney(currency, bill.total)}
        </p>
        {!upiId ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Add your UPI ID under")}{" "}
            <Link href={ROUTES.restaurant} className="underline underline-offset-2">
              {t("Restaurant")}
            </Link>{" "}
            {t("to show a pay-by-UPI QR here and on printed bills.")}
          </p>
        ) : null}
        <p className="mt-4 text-sm font-medium text-foreground">{t("Mark paid by")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODES.map(({ mode, label, icon: Icon }) => (
            <button
              key={mode}
              type="button"
              disabled={busy}
              onClick={() => onPaid([{ mode, amount: bill.total }])}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60",
                mode === "upi" && upiId
                  ? "bg-primary text-primary-foreground hover:bg-primary-strong"
                  : "border border-border text-foreground hover:bg-foreground/5",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(label)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={splitting}
            disabled={busy}
            onClick={() => setSplitting(!splitting)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition-colors disabled:opacity-60",
              splitting ? "bg-foreground text-background" : "text-foreground hover:bg-foreground/5",
            )}
          >
            <Split className="size-4" aria-hidden />
            {t("Split")}
          </button>
        </div>
        {splitting ? (
          <div className="mt-4 max-w-md border-t border-border pt-4">
            <SplitPayments
              total={bill.total}
              currency={currency}
              upi={upiId ? { upiId, payeeName: bill.restaurantSnapshot.name, note: bill.billLabel } : undefined}
              busy={busy}
              onPay={onPaid}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
