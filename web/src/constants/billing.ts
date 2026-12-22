import type { BillCheck, BillStatus } from "@/types";

export const BILL_STATUSES: BillStatus[] = ["draft", "finalized", "paid", "void"];

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  draft: "Draft",
  finalized: "Finalized",
  paid: "Paid",
  void: "Void",
};

/** Owner-facing status transitions handled server-side (Admin SDK). */
export const BILL_STATUS_TRANSITIONS: Record<BillStatus, BillStatus[]> = {
  draft: ["finalized"],
  finalized: ["paid", "void"],
  paid: ["void"],
  void: [],
};

/** Fallback combined GST rate (percent) when the restaurant has none set. */
export const DEFAULT_TAX_RATE = 5;

/** Now, shifted to IST (UTC+5:30) so the FY boundary and invoice date match Indian books. */
export function istNow(): Date {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000);
}

/**
 * Indian financial year key for `istNow()`: Apr–Mar. Reads the UTC fields, which
 * hold Indian time there, so a browser in any time zone gets the same answer. 2025-09-10 -> "2526".
 * Used for the invoice label and to reset the per-restaurant sequence yearly.
 */
export function financialYearKey(date: Date): string {
  const year = date.getUTCFullYear();
  const startYear = date.getUTCMonth() >= 3 ? year : year - 1;
  return `${String(startYear).slice(-2)}${String(startYear + 1).slice(-2)}`;
}

/** e.g. (7, 2025-09-10) -> "INV-2526-0007". */
export function formatBillNumber(seq: number, date: Date): string {
  return `INV-${financialYearKey(date)}-${String(seq).padStart(4, "0")}`;
}

/** What to look at on a bill that was saved without internet, in the owner's words. */
export const BILL_CHECKS: Record<BillCheck, string> = {
  billed_twice: "This table was also billed or closed on another device. Check which bill was paid.",
  paid_twice: "Payment was also recorded on another device. Check the money came in once.",
  order_missing: "One of its orders isn’t in your records.",
  items_differ: "Its items don’t match the orders sent to the kitchen.",
  total_differs: "The total on paper may differ slightly from this one.",
  gst_differs: "Your GST setting changed before this bill was sent.",
  price_differs: "A dish’s price or availability changed before this bill was sent. The price on paper was kept.",
  number_differs: "The printed bill carries another number.",
  number_used_twice: "Another bill already had this number, so letters were added to it.",
  discount_high: "The discount is over the cashier’s limit.",
};

/** The counter printer's paper, remembered on this device. */
export const PAPER_KEY = "df:bill-paper";
