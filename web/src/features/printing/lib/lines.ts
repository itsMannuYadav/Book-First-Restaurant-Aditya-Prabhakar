import { kotTime } from "@/features/orders/components/kot-slip";
import { isHeld } from "@/features/orders/lib/kitchen";
import { paymentsOf } from "@/features/billing/lib/payments";
import { PAID_BY, billTime } from "@/features/billing/components/receipt";
import { gap, type CashCount } from "@/features/cash/lib/cash";
import { money } from "@/features/pos/lib/pos";
import { modesOf, MODE_LABEL, type SalesReport } from "@/features/reports/lib/report";
import { channelName } from "@/lib/channels/names";
import { t } from "@/lib/i18n/owner";
import { upiPayUrl } from "@/lib/utils/upi";
import type { Bill, OwnerOrderView, Restaurant } from "@/types";

export type ReportSlipData = { report: SalesReport; days: string };
export type Slip = { bill: Bill } | { order: OwnerOrderView; /** Only this station's dishes. */ station?: string } | ({ kind: "report" } & ReportSlipData) | { kind: "cash"; count: CashCount } | { kind: "test" };

type Size = "small" | "normal" | "big" | "huge";
/** One row of a slip, as the thermal printer gets it. The on-screen slips are Receipt, KotSlip and ReportSlip. */
export type Line =
  | { text: string; align?: "center"; size?: Size; bold?: boolean; boxed?: boolean }
  | { left: string; right: string; size?: Size; bold?: boolean }
  /** A big count in front, with the text beside it. */
  | { count: string; text: string; detail?: string }
  | { rule: "dashed" | "solid" }
  | { qr: string; share: number };

const DASHED: Line = { rule: "dashed" };
const center = (text: string, more: { size?: Size; bold?: boolean } = {}): Line => ({ text, align: "center", ...more });
/** Leaves out rows whose value is missing. */
const rows = (...lines: Array<Line | false | null | undefined | "">): Line[] => lines.filter((x): x is Line => Boolean(x));

export function billLines(bill: Bill, reviewUrl?: string): Line[] {
  const snap = bill.restaurantSnapshot;
  const m = (n: number) => money(bill.currency, n);
  const taxed = bill.tax.rate > 0;
  return rows(
    center(snap.name || "Restaurant", { size: "big", bold: true }),
    snap.address && center(snap.address),
    snap.phone && center(`Ph: ${snap.phone}`),
    snap.gstin && center(`GSTIN: ${snap.gstin}`),
    snap.fssai && center(`FSSAI No: ${snap.fssai}`),
    DASHED,
    center(taxed ? "TAX INVOICE" : "BILL", { bold: true }),
    { left: bill.billLabel || "Draft", right: bill.tableLabel ?? "" },
    { text: billTime(bill.finalizedAt || bill.createdAt) },
    Boolean(bill.splitCount) && { text: `Bill ${bill.splitIndex} of ${bill.splitCount} for this table` },
    bill.customerName && { text: bill.customerName },
    bill.customerPhone && { text: bill.customerPhone },
    bill.customerGstin && { text: `GSTIN: ${bill.customerGstin}` },
    DASHED,
    ...bill.lineItems.flatMap((line): Line[] => [
      { text: line.name },
      { left: `${line.quantity} × ${m(line.unitPrice)}`, right: m(line.amount) },
    ]),
    DASHED,
    bill.total !== bill.subtotal && { left: "Subtotal", right: m(bill.subtotal) },
    bill.discount.amount > 0 && {
      left: `${bill.reward ? "Loyalty reward" : "Discount"}${bill.discount.type === "percent" ? ` ${bill.discount.value}%` : ""}`,
      right: `-${m(bill.discount.amount)}`,
    },
    taxed && { left: `CGST ${bill.tax.rate / 2}%`, right: m(bill.tax.cgstAmount) },
    taxed && { left: `SGST ${bill.tax.rate / 2}%`, right: m(bill.tax.sgstAmount) },
    bill.roundOff !== 0 && { left: "Round off", right: `${bill.roundOff > 0 ? "+" : "-"}${m(Math.abs(bill.roundOff))}` },
    { rule: "solid" },
    { left: "TOTAL", right: m(bill.total), size: "big", bold: true },
    { rule: "solid" },
    ...(bill.status !== "paid"
      ? []
      : bill.payments
        ? paymentsOf(bill).map((p): Line => ({ left: `Paid by ${PAID_BY[p.mode]}`, right: m(p.amount) }))
        : [{ text: `Paid by ${PAID_BY[bill.paymentMode ?? "other"]}` }]),
    bill.status === "void" && { text: "VOID", bold: true },
    ...(bill.status === "finalized" && snap.upiId
      ? [
          { qr: upiPayUrl({ upiId: snap.upiId, payeeName: snap.name, amount: bill.total, note: bill.billLabel }), share: 0.55 },
          center(`Scan to pay ${m(bill.total)}`),
        ]
      : []),
    bill.notes && { text: bill.notes },
    DASHED,
    center("Thank you, visit again!"),
    ...(reviewUrl ? [{ qr: reviewUrl, share: 0.4 }, center("Review us on Google")] : []),
  );
}

export function kotLines(order: OwnerOrderView, restaurantName?: string, station?: string): Line[] {
  const count = order.items.reduce((n, item) => n + item.quantity, 0);
  return rows(
    center(t("Kitchen order ticket"), { size: "small" }),
    station ? center(station, { size: "big", bold: true }) : restaurantName && center(restaurantName, { bold: true }),
    isHeld(order) && { text: t("Wait: cook this later"), bold: true, boxed: true },
    DASHED,
    { left: t("Table"), right: kotTime(order.createdAt), size: "small" },
    { left: order.tableLabel || "—", right: `#${order.shortCode}`, size: "huge", bold: true },
    DASHED,
    ...order.items.map((item): Line => ({ count: `${item.quantity}×`, text: item.name, detail: item.detail })),
    order.guestNote && { text: `${t("Note:")} ${order.guestNote}`, bold: true, boxed: true },
    DASHED,
    center(count === 1 ? t("1 item") : t("{n} items", { n: count }), { size: "small" }),
  );
}

export function reportLines({ report, days }: ReportSlipData, restaurant: Pick<Restaurant, "name" | "currency">): Line[] {
  const m = (n: number) => money(restaurant.currency, n);
  return rows(
    center(restaurant.name, { size: "big", bold: true }),
    center("DAY-END REPORT"),
    center(days),
    DASHED,
    { left: "SALES", right: m(report.sales), bold: true },
    { left: "Bills", right: String(report.bills) },
    { left: "Average bill", right: m(report.average) },
    DASHED,
    ...modesOf(report).map((mode): Line => ({ left: MODE_LABEL[mode], right: m(report.byMode[mode]) })),
    report.paidBack > 0 && { left: "Old khata paid back", right: m(report.paidBack) },
    DASHED,
    ...(report.apps.length
      ? [
          { text: "APP ORDERS, NOT IN SALES", bold: true },
          ...report.apps.map((app): Line => ({ left: `${channelName(app.channel)} (${app.count})`, right: m(app.amount) })),
          DASHED,
        ]
      : []),
    { left: "Discounts", right: m(report.discounts) },
    { left: "CGST", right: m(report.cgst) },
    { left: "SGST", right: m(report.sgst) },
    DASHED,
    { left: `Unpaid bills (${report.unpaid.count})`, right: m(report.unpaid.amount) },
    { left: `Voided (${report.voided.count})`, right: m(report.voided.amount) },
    { left: `Cancelled (${report.cancelled.count})`, right: m(report.cancelled.amount) },
    { left: `Closed, no bill (${report.unbilled.count})`, right: m(report.unbilled.amount) },
    DASHED,
    { text: "TOP DISHES", bold: true },
    ...report.dishes.slice(0, 10).map((d): Line => ({ left: `${d.quantity} × ${d.name}`, right: m(d.amount) })),
    { text: " ", size: "huge" },
    { text: "Signature: ________________" },
  );
}

const cashTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** In English like the day-end slip, to sign and keep with the money. */
export function cashLines(count: CashCount, restaurant: Pick<Restaurant, "name" | "currency">): Line[] {
  const m = (n: number) => money(restaurant.currency, n);
  const diff = gap(count);
  const moves = count.moves.filter((move) => move.undoneBy === null);
  const pieces = Object.entries(count.pieces).sort(([a], [b]) => Number(b) - Number(a));
  return rows(
    center(restaurant.name, { size: "big", bold: true }),
    center("CASH COUNT"),
    { left: "Opened", right: cashTime(count.openedAt) },
    { left: "Closed", right: cashTime(count.closedAt) },
    { left: "Counted by", right: count.closedBy || "Owner" },
    DASHED,
    { left: "Opening cash", right: m(count.opening) },
    { left: "Cash bills", right: `+ ${m(count.cashSales)}` },
    ...moves.map((move): Line => ({ left: move.reason, right: `${move.kind === "in" ? "+" : "-"} ${m(move.amount)}` })),
    { left: "Should be", right: m(count.expected), bold: true },
    DASHED,
    ...pieces.map(([piece, n]): Line => ({ left: `${restaurant.currency}${piece} x ${n}`, right: m(Number(piece) * n) })),
    { left: "COUNTED", right: m(count.counted), bold: true },
    { left: diff < 0 ? "SHORT" : diff > 0 ? "TOO MUCH" : "ADDS UP", right: m(Math.abs(diff)), size: "big", bold: true },
    DASHED,
    { left: "Left in drawer", right: m(count.leftIn) },
    { left: "Taken to keep safe", right: m(count.counted - count.leftIn) },
    count.note && { text: `Note: ${count.note}` },
    { text: " ", size: "huge" },
    { text: "Signature: ________________" },
  );
}

export function testLines(restaurant: Pick<Restaurant, "name" | "currency">): Line[] {
  return [
    center(restaurant.name, { size: "big", bold: true }),
    center(t("Test print")),
    DASHED,
    { count: "2×", text: "Paneer Tikka · पनीर टिक्का" },
    { left: "TOTAL", right: money(restaurant.currency, 1234.5), size: "big", bold: true },
    DASHED,
    center(t("If you can read this, the printer is ready.")),
  ];
}

export function slipLines(slip: Slip, restaurant: Restaurant): Line[] {
  if ("bill" in slip) return billLines(slip.bill, restaurant.googleReviewUrl);
  if ("order" in slip) return kotLines(slip.order, restaurant.name, slip.station);
  if (slip.kind === "cash") return cashLines(slip.count, restaurant);
  return slip.kind === "report" ? reportLines(slip, restaurant) : testLines(restaurant);
}
