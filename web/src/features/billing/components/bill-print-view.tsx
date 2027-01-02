"use client";

import { useEffect, useState } from "react";
import { Receipt } from "@/features/billing/components/receipt";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Download, Printer } from "lucide-react";
import { BILL_STATUS_LABELS, PAPER_KEY } from "@/constants/billing";
import { BillLogo } from "@/features/billing/components/bill-logo";
import { formatDate, formatMoney } from "@/features/billing/lib/format";
import { generateInvoicePdf } from "@/features/billing/lib/generate-invoice-pdf";
import { cn } from "@/lib/utils";
import { upiPayUrl } from "@/lib/utils/upi";
import { buttonVariants } from "@/components/ui/button";
import type { Bill } from "@/types";

const PAPERS = [
  { id: "80", label: "80 mm", page: "80mm auto", margin: "3mm", width: "74mm" },
  { id: "58", label: "58 mm", page: "58mm auto", margin: "2mm", width: "54mm" },
  { id: "a4", label: "A4", page: "A4", margin: "0", width: "210mm" },
] as const;
type Paper = (typeof PAPERS)[number]["id"];

/**
 * A bill on its own page, for the counter's thermal printer (80 or 58 mm) or
 * as an A4 invoice. The choice is remembered on this device. `auto` prints as
 * soon as it opens.
 */
export function BillPrintView({
  bill,
  reviewUrl,
  auto = false,
}: {
  bill: Bill;
  /** Restaurant's Google review link; adds a small QR to the printout. */
  reviewUrl?: string;
  auto?: boolean;
}) {
  const currency = bill.currency || "₹";
  const snap = bill.restaurantSnapshot;
  const half = (bill.tax.rate / 2).toFixed(2);
  const [downloading, setDownloading] = useState(false);
  const [paper, setPaper] = useState<Paper | null>(null);
  const sheet = PAPERS.find((x) => x.id === paper) ?? PAPERS[0];

  useEffect(() => {
    const saved = window.localStorage.getItem(PAPER_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved paper size only exists in the browser
    setPaper(PAPERS.find((x) => x.id === saved)?.id ?? "80");
  }, []);

  const ready = paper !== null;
  useEffect(() => {
    if (!auto || !ready) return;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [auto, ready]);


  async function download() {
    setDownloading(true);
    try {
      await generateInvoicePdf(bill);
    } catch {
      toast.error("Couldn’t build the PDF. Use Print → Save as PDF instead.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f3efe7] px-4 py-8 text-[#14110e] print:bg-white print:p-0">
      <style>{`@media print { @page { size: ${sheet.page}; margin: ${sheet.margin}; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap justify-end gap-2 print:hidden">
        <div className="mr-auto flex rounded-lg border border-[#14110e]/20 bg-white p-0.5" role="group" aria-label="Paper size">
          {PAPERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={sheet.id === option.id}
              onClick={() => {
                setPaper(option.id);
                window.localStorage.setItem(PAPER_KEY, option.id);
              }}
              className={cn(
                "h-8 rounded-md px-3 text-sm font-semibold pointer-coarse:h-10",
                sheet.id === option.id ? "bg-[#14110e] text-[#f4efe6]" : "text-[#5c554a]",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void download()}
          disabled={downloading}
          className={cn(
            buttonVariants({ size: "sm" }),
            "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
          )}
        >
          <Download className="size-4" />
          {downloading ? "Building…" : "Download PDF"}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className={cn(buttonVariants({ size: "sm", variant: "outline" }), "gap-2")}
        >
          <Printer className="size-4" />
          Print
        </button>
      </div>
      {sheet.id !== "a4" ? (
        <div className="mx-auto bg-white shadow-sm print:w-full! print:shadow-none" style={{ width: sheet.width }}>
          <Receipt bill={bill} reviewUrl={reviewUrl} />
        </div>
      ) : null}
      <div hidden={sheet.id !== "a4"} className="mx-auto w-full max-w-[210mm] rounded-xl bg-white p-8 shadow-sm print:rounded-none print:p-[14mm] print:shadow-none">
        {/* letterhead */}
        <div className="flex items-start justify-between gap-6 border-b-2 border-[#14110e] pb-5">
          <div className="flex items-start gap-4">
            <BillLogo name={snap.name} logoUrl={snap.logoUrl} size="lg" />
            <div>
              <h1 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold">
                {snap.name || "Restaurant"}
              </h1>
              {snap.address ? (
                <p className="mt-1 max-w-xs text-sm text-[#5c554a]">
                  {snap.address}
                </p>
              ) : null}
              {snap.phone ? (
                <p className="text-sm text-[#5c554a]">{snap.phone}</p>
              ) : null}
              {snap.gstin ? (
                <p className="text-xs text-[#5c554a]">GSTIN: {snap.gstin}</p>
              ) : null}
              {snap.fssai ? (
                <p className="text-xs text-[#5c554a]">FSSAI No: {snap.fssai}</p>
              ) : null}
            </div>
          </div>
          <div className="text-right">
            <p className="font-[family-name:var(--font-serif-display)] text-xl font-bold uppercase tracking-wide">
              {bill.tax.rate > 0 ? "Tax Invoice" : "Bill"}
            </p>
            <p className="mt-1 text-sm font-medium">{bill.billLabel || "Draft"}</p>
            <p className="text-sm text-[#5c554a]">
              {formatDate(bill.finalizedAt || bill.createdAt)}
            </p>
            {bill.status !== "finalized" ? (
              <p className="mt-1 text-xs font-semibold uppercase text-[#8a8173]">
                {BILL_STATUS_LABELS[bill.status]}
              </p>
            ) : null}
          </div>
        </div>

        {/* bill to */}
        <div className="py-5 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#8a8173]">
            Billed to
          </p>
          <p className="mt-1 font-medium">
            {bill.customerName || "Walk-in customer"}
          </p>
          {bill.customerPhone ? <p>{bill.customerPhone}</p> : null}
          {bill.customerGstin ? (
            <p className="text-xs text-[#5c554a]">GSTIN: {bill.customerGstin}</p>
          ) : null}
        </div>

        {/* line items */}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-[#14110e]/25 text-left">
              <th className="py-2 font-semibold">Item</th>
              <th className="py-2 text-right font-semibold">Qty</th>
              <th className="py-2 text-right font-semibold">Unit</th>
              <th className="py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lineItems.map((item) => (
              <tr key={item.id} className="border-b border-[#14110e]/10">
                <td className="py-2">{item.name}</td>
                <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                <td className="py-2 text-right tabular-nums">
                  {formatMoney(currency, item.unitPrice)}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {formatMoney(currency, item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* totals */}
        <div className="mt-5 flex justify-end">
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#5c554a]">Subtotal</dt>
              <dd className="tabular-nums">
                {formatMoney(currency, bill.subtotal)}
              </dd>
            </div>
            {bill.discount.amount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-[#5c554a]">
                  Discount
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
              <dt className="text-[#5c554a]">CGST @ {half}%</dt>
              <dd className="tabular-nums">
                {formatMoney(currency, bill.tax.cgstAmount)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#5c554a]">SGST @ {half}%</dt>
              <dd className="tabular-nums">
                {formatMoney(currency, bill.tax.sgstAmount)}
              </dd>
            </div>
              </>
            ) : null}
            {bill.roundOff !== 0 ? (
              <div className="flex justify-between">
                <dt className="text-[#5c554a]">Round off</dt>
                <dd className="tabular-nums">{bill.roundOff > 0 ? "+" : "−"}{formatMoney(currency, Math.abs(bill.roundOff))}</dd>
              </div>
            ) : null}
            <div className="mt-1 flex justify-between rounded-lg bg-[#14110e] px-3 py-2 text-base font-bold text-[#f4efe6]">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatMoney(currency, bill.total)}</dd>
            </div>
          </dl>
        </div>

        {bill.notes ? (
          <p className="mt-6 border-t border-[#14110e]/10 pt-4 text-sm text-[#5c554a]">
            {bill.notes}
          </p>
        ) : null}

        {bill.status === "finalized" && bill.restaurantSnapshot.upiId ? (
          <div className="mt-8 flex items-center justify-center gap-4 break-inside-avoid">
            <QRCodeSVG
              value={upiPayUrl({
                upiId: bill.restaurantSnapshot.upiId,
                payeeName: bill.restaurantSnapshot.name,
                amount: bill.total,
                note: bill.billLabel,
              })}
              size={96}
              marginSize={1}
              level="M"
              title="Pay by UPI"
            />
            <div className="text-left">
              <p className="text-sm font-semibold">
                Pay {formatMoney(currency, bill.total)} by UPI
              </p>
              <p className="mt-0.5 text-xs text-[#5c554a]">
                Scan with GPay, PhonePe or Paytm · {bill.restaurantSnapshot.upiId}
              </p>
            </div>
          </div>
        ) : null}

        {reviewUrl ? (
          <div className="mt-10 flex items-center justify-center gap-4 break-inside-avoid">
            <QRCodeSVG
              value={reviewUrl}
              size={84}
              marginSize={1}
              level="M"
              title="Google review link"
            />
            <div className="text-left">
              <p className="text-sm font-semibold">Thank you for your visit.</p>
              <p className="mt-0.5 text-xs text-[#5c554a]">
                Scan to review us on Google.
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-10 text-center text-xs text-[#8a8173]">
            Thank you for your visit.
          </p>
        )}
      </div>
    </div>
  );
}
