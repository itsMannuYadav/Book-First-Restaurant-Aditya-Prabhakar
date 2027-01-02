import { QRCodeSVG } from "qrcode.react";
import { paymentsOf } from "@/features/billing/lib/payments";
import { money } from "@/features/pos/lib/pos";
import { upiPayUrl } from "@/lib/utils/upi";
import type { Bill } from "@/types";

export const billTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(
    new Date(iso),
  );

export const PAID_BY = { cash: "cash", upi: "UPI", card: "card", other: "other", credit: "credit (to be paid)" } as const;

/** The slip a guest gets: sized by its parent for 58 or 80 mm thermal paper. Black only. */
export function Receipt({ bill, reviewUrl }: { bill: Bill; reviewUrl?: string }) {
  const snap = bill.restaurantSnapshot;
  const m = (n: number) => money(bill.currency, n);
  const row = (label: string, value: string) => (
    <div className="flex justify-between gap-2">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
  return (
    <article className="w-full bg-white p-3 font-mono text-[12px] leading-snug text-black print:p-0">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-base font-bold">{snap.name || "Restaurant"}</p>
        {snap.address ? <p>{snap.address}</p> : null}
        {snap.phone ? <p>Ph: {snap.phone}</p> : null}
        {snap.gstin ? <p>GSTIN: {snap.gstin}</p> : null}
        {snap.fssai ? <p>FSSAI No: {snap.fssai}</p> : null}
      </header>
      <div className="border-b border-dashed border-black py-2">
        <p className="text-center font-bold">{bill.tax.rate > 0 ? "TAX INVOICE" : "BILL"}</p>
        {row(bill.billLabel || "Draft", bill.tableLabel ?? "")}
        <p>{billTime(bill.finalizedAt || bill.createdAt)}</p>
        {bill.splitCount ? <p>Bill {bill.splitIndex} of {bill.splitCount} for this table</p> : null}
        {bill.customerName ? <p>{bill.customerName}</p> : null}
        {bill.customerPhone ? <p>{bill.customerPhone}</p> : null}
        {bill.customerGstin ? <p>GSTIN: {bill.customerGstin}</p> : null}
      </div>
      <ul className="space-y-1 border-b border-dashed border-black py-2">
        {bill.lineItems.map((line) => (
          <li key={line.id}>
            <p className="break-words">{line.name}</p>
            {row(`${line.quantity} × ${m(line.unitPrice)}`, m(line.amount))}
          </li>
        ))}
      </ul>
      <div className="py-2">
        {bill.total !== bill.subtotal ? row("Subtotal", m(bill.subtotal)) : null}
        {bill.discount.amount > 0
          ? row(`${bill.reward ? "Loyalty reward" : "Discount"}${bill.discount.type === "percent" ? ` ${bill.discount.value}%` : ""}`, `-${m(bill.discount.amount)}`)
          : null}
        {bill.tax.rate > 0 ? (
          <>
            {row(`CGST ${bill.tax.rate / 2}%`, m(bill.tax.cgstAmount))}
            {row(`SGST ${bill.tax.rate / 2}%`, m(bill.tax.sgstAmount))}
          </>
        ) : null}
        {bill.roundOff !== 0 ? row("Round off", `${bill.roundOff > 0 ? "+" : "-"}${m(Math.abs(bill.roundOff))}`) : null}
        <div className="mt-1 flex justify-between border-y border-black py-1 text-base font-bold">
          <span>TOTAL</span>
          <span className="tabular-nums">{m(bill.total)}</span>
        </div>
        {bill.status !== "paid" ? null : bill.payments ? (
          <div className="pt-1">
            {paymentsOf(bill).map((p) => <div key={p.mode}>{row(`Paid by ${PAID_BY[p.mode]}`, m(p.amount))}</div>)}
          </div>
        ) : (
          <p className="pt-1">Paid by {PAID_BY[bill.paymentMode ?? "other"]}</p>
        )}
        {bill.status === "void" ? <p className="pt-1 font-bold">VOID</p> : null}
      </div>
      {bill.status === "finalized" && snap.upiId ? (
        <div className="flex flex-col items-center gap-1 pb-2 break-inside-avoid">
          <QRCodeSVG
            value={upiPayUrl({ upiId: snap.upiId, payeeName: snap.name, amount: bill.total, note: bill.billLabel })}
            size={128}
            marginSize={1}
            title="Pay by UPI"
          />
          <p>Scan to pay {m(bill.total)}</p>
        </div>
      ) : null}
      {bill.notes ? <p className="pb-2">{bill.notes}</p> : null}
      <footer className="border-t border-dashed border-black pt-2 text-center">
        <p>Thank you, visit again!</p>
        {reviewUrl ? (
          <div className="mt-2 flex flex-col items-center gap-1 break-inside-avoid">
            <QRCodeSVG value={reviewUrl} size={84} marginSize={1} title="Google review link" />
            <p>Review us on Google</p>
          </div>
        ) : null}
      </footer>
    </article>
  );
}
