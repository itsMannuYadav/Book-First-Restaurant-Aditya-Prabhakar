"use client";

import { BillChecks } from "@/features/billing/components/bill-checks";
import { useState } from "react";
import Link from "next/link";
import { Download, ArrowLeft, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ReasonField } from "@/features/pos/components/reason-field";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { BILL_STATUS_TRANSITIONS } from "@/constants/billing";
import { cn } from "@/lib/utils";
import { ownerFetch, OwnerApiError } from "@/lib/owner/api-client";
import { generateInvoicePdf } from "@/features/billing/lib/generate-invoice-pdf";
import { BillStatusBadge } from "@/features/billing/components/bill-status-badge";
import { SendBill } from "@/features/billing/components/send-bill";
import { BillLogo } from "@/features/billing/components/bill-logo";
import { formatDateTime, formatMoney } from "@/features/billing/lib/format";
import { billWhatsAppUrl } from "@/features/billing/lib/bill-message";
import { paidWith, paymentsOf } from "@/features/billing/lib/payments";
import { money } from "@/features/pos/lib/pos";
import type { Bill, BillPayment, PaymentMode } from "@/types";
import { CollectPayment } from "@/features/billing/components/collect-payment";
import { printSlip, usePrinterSetup } from "@/features/printing/lib/printer";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { t } from "@/lib/i18n/owner";

const PAYMENT_LABELS: Record<PaymentMode, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  other: "Other",
  credit: "Khata",
};

export function BillDetail({
  bill,
  onChange,
}: {
  bill: Bill;
  onChange: (next: Bill) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { restaurant } = useOwnerRestaurant(bill.restaurantId);
  const { mode } = usePrinterSetup();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const [downloading, setDownloading] = useState(false);
  const currency = bill.currency || "₹";
  const canPay = BILL_STATUS_TRANSITIONS[bill.status].includes("paid");
  const canVoid = BILL_STATUS_TRANSITIONS[bill.status].includes("void");

  async function downloadPdf() {
    setDownloading(true);
    try {
      await generateInvoicePdf(bill);
    } catch {
      toast.error(t("Couldn’t build the PDF. Open the print view and use Save as PDF."));
    } finally {
      setDownloading(false);
    }
  }

  async function setStatus(status: "paid" | "void", payments?: BillPayment[]) {
    setBusy(true);
    try {
      const { bill: next } = await ownerFetch<{ bill: Bill }>(
        `/api/billing/bills/${bill.id}/status`,
        { method: "POST", body: JSON.stringify({ status, ...(payments ? paidWith(payments) : { reason: reason.trim() }) }) },
      );
      onChange(next);
      toast.success(status === "paid" ? t("Marked paid") : t("Bill voided"));
    } catch (err) {
      toast.error(err instanceof OwnerApiError ? t(err.message) : t("Update failed"));
    } finally {
      setBusy(false);
    }
  }

  const snap = bill.restaurantSnapshot;

  return (
    <div className="space-y-6">
      <PageHeader
        title={bill.billLabel || "Bill"}
        description={`${t("Created")} ${formatDateTime(bill.createdAt)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void downloadPdf()}
              className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
            >
              <Download className="size-4" />
              {downloading ? t("Building…") : t("Download PDF")}
            </button>
            {bill.status !== "draft" ? (
              <a
                href={billWhatsAppUrl(bill)}
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
              >
                <MessageCircle className="size-4" aria-hidden />
                {t("Send on WhatsApp")}
              </a>
            ) : null}
            <Link
              href={ROUTES.billPrint(bill.id)}
              target="_blank"
              className={cn(buttonVariants(), "gap-2")}
              onClick={(e) => {
                if (mode === "window" || !restaurant) return;
                e.preventDefault();
                void printSlip({ bill }, restaurant);
              }}
            >
              <Printer className="size-4" aria-hidden />
              {t("Print bill")}
            </Link>
            {canVoid ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setVoiding(true)}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "border-destructive/30 text-destructive",
                )}
              >
                {t("Void")}
              </button>
            ) : null}
          </div>
        }
      />

      {bill.checks ? (
        <div role="note" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
          <p className="font-semibold text-amber-950">{t("Billed without internet")}</p>
          <BillChecks bill={bill} />
        </div>
      ) : null}

      <ConfirmDialog
        open={voiding}
        onOpenChange={setVoiding}
        title={t("Void this bill?")}
        description={
          bill.splitKey && bill.status === "finalized"
            ? t("This is one of {n} bills for a table. If none of them is paid, all are voided and the orders go back to the table. Otherwise only this one is.", { n: bill.splitCount! })
            : t("This can’t be undone.")
        }
        confirmLabel={t("Void")}
        destructive
        onConfirm={() => {
          setVoiding(false);
          void setStatus("void");
        }}
        confirmDisabled={!reason.trim()}
      >
        <ReasonField kind="void" value={reason} onChange={setReason} />
      </ConfirmDialog>

      <div className="flex items-center gap-3">
        <BillStatusBadge status={bill.status} />
        {bill.splitCount ? (
          <span className="text-xs text-muted-foreground">{t("Bill {n} of {total} for this table", { n: bill.splitIndex!, total: bill.splitCount })}</span>
        ) : null}
        {bill.finalizedAt ? (
          <span className="text-xs text-muted-foreground">
            {t("Finalized")} {formatDateTime(bill.finalizedAt)}
          </span>
        ) : null}
        {bill.paidAt ? (
          <span className="text-xs text-muted-foreground">
            {t("Paid")} {formatDateTime(bill.paidAt)}
            {bill.payments
              ? ` · ${paymentsOf(bill).map((p) => `${t(PAYMENT_LABELS[p.mode])} ${money(currency, p.amount)}`).join(" + ")}`
              : bill.paymentMode ? ` · ${t(PAYMENT_LABELS[bill.paymentMode])}` : ""}
          </span>
        ) : null}
      </div>

      {bill.status === "finalized" || bill.status === "paid" ? <SendBill billId={bill.id} phone={bill.customerPhone} /> : null}

      {canPay ? (
        <CollectPayment
          bill={bill}
          upiId={bill.restaurantSnapshot.upiId || restaurant?.upiId}
          busy={busy}
          onPaid={(payments) => void setStatus("paid", payments)}
        />
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        <div className="flex items-start gap-4 border-b border-border p-5">
          <BillLogo name={snap.name} logoUrl={snap.logoUrl} />
          <div className="min-w-0">
            <p className="font-heading text-xl font-bold text-foreground">
              {snap.name}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {[snap.address, snap.phone].filter(Boolean).join(" · ") || "—"}
            </p>
            {snap.gstin ? (
              <p className="text-xs text-muted-foreground">GSTIN: {snap.gstin}</p>
            ) : null}
            {snap.fssai ? (
              <p className="text-xs text-muted-foreground">FSSAI No: {snap.fssai}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("Billed to")}
            </p>
            <p className="mt-1 text-sm text-foreground">
              {bill.customerName || bill.tableLabel || "Walk-in"}
            </p>
            {bill.customerPhone ? (
              <p className="text-sm text-muted-foreground">{bill.customerPhone}</p>
            ) : null}
            {bill.customerGstin ? (
              <p className="text-xs text-muted-foreground">GSTIN: {bill.customerGstin}</p>
            ) : null}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("Invoice")}
            </p>
            <p className="mt-1 text-sm text-foreground">{bill.billLabel || "—"}</p>
            <p className="text-sm text-muted-foreground">
              {formatDateTime(bill.finalizedAt || bill.createdAt)}
            </p>
          </div>
        </div>

        <table className="w-full border-t border-border text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-5 py-2 font-medium">{t("Item")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("Qty")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("Unit")}</th>
              <th className="px-5 py-2 text-right font-medium">{t("Amount")}</th>
            </tr>
          </thead>
          <tbody>
            {bill.lineItems.map((item) => (
              <tr key={item.id} className="border-t border-border">
                <td className="px-5 py-2 text-foreground">{item.name}</td>
                <td className="px-2 py-2 text-right tabular-nums">{item.quantity}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {formatMoney(currency, item.unitPrice)}
                </td>
                <td className="px-5 py-2 text-right tabular-nums">
                  {formatMoney(currency, item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="space-y-1.5 border-t border-border p-5 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t("Subtotal")}</dt>
            <dd className="tabular-nums">{formatMoney(currency, bill.subtotal)}</dd>
          </div>
          {bill.discount.amount > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">
                {bill.reward ? "Loyalty reward" : "Discount"}
                {bill.discount.type === "percent"
                  ? ` (${bill.discount.value}%)`
                  : ""}
              </dt>
              <dd className="tabular-nums">
                −{formatMoney(currency, bill.discount.amount)}
              </dd>
            </div>
          ) : null}
          {bill.tax.rate > 0 ? (
            <>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              CGST @ {(bill.tax.rate / 2).toFixed(2)}%
            </dt>
            <dd className="tabular-nums">
              {formatMoney(currency, bill.tax.cgstAmount)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              SGST @ {(bill.tax.rate / 2).toFixed(2)}%
            </dt>
            <dd className="tabular-nums">
              {formatMoney(currency, bill.tax.sgstAmount)}
            </dd>
          </div>
            </>
          ) : null}
          {bill.roundOff !== 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t("Round off")}</dt>
              <dd className="tabular-nums">{bill.roundOff > 0 ? "+" : "−"}{formatMoney(currency, Math.abs(bill.roundOff))}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
            <dt>{t("Total")}</dt>
            <dd className="tabular-nums">{formatMoney(currency, bill.total)}</dd>
          </div>
        </dl>

        {bill.notes ? (
          <p className="border-t border-border p-5 text-sm text-muted-foreground">
            {bill.notes}
          </p>
        ) : null}
      </div>

      <Link
        href={ROUTES.billing}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t("Back to bills")}
      </Link>
    </div>
  );
}
