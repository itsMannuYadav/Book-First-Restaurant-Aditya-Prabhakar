import type { PosReasonKind } from "@/types";

export const MAX_REASON = 120;

/** One tap for the usual answers. Saved in English, shown in the reader's language. */
export const REASONS: Record<PosReasonKind, readonly string[]> = {
  cancel: ["Guest changed their mind", "Dish not available", "Entered by mistake", "Took too long"],
  void: ["Wrong items or table", "Billed twice", "Guest didn’t pay", "Entered by mistake"],
  discount: ["Regular guest", "Complaint", "Offer", "Staff or friend"],
  close: ["Guest left", "Staff meal", "Free for the guest", "Entered by mistake"],
};

export const REASON_KIND_LABEL: Record<PosReasonKind, string> = {
  void: "Bill voided",
  discount: "Discount",
  cancel: "Order cancelled",
  close: "Closed without a bill",
};

/** What a discount takes off, in percent of the bill. */
export function discountPercent(discount: { type: "amount" | "percent"; value: number }, subtotal: number): number {
  if (discount.type === "percent") return discount.value;
  return subtotal > 0 ? (discount.value / subtotal) * 100 : 0;
}

/** Paise lost to rounding must not stop a discount that is exactly the limit. */
export const overLimit = (percent: number, limit: number) => percent > limit + 0.01;
