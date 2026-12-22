import type { BillDraftInput, BillLineItem, BillTotals } from "@/types";

/**
 * To the nearest paisa, halves up. toPrecision first, so 10.075 (stored as
 * 10.07499…) becomes 10.08, matching bill_totals() in the database.
 */
export function round2(n: number): number {
  // `+ 0` turns -0 into 0.
  return Math.round(Number((n * 100).toPrecision(14))) / 100 + 0;
}

export function lineAmount(quantity: number, unitPrice: number): number {
  const q = Number.isFinite(quantity) ? quantity : 0;
  const p = Number.isFinite(unitPrice) ? unitPrice : 0;
  return round2(Math.max(q, 0) * Math.max(p, 0));
}

export function normalizeLineItems(
  raw: BillDraftInput["lineItems"],
): BillLineItem[] {
  return raw
    .map((item, index) => {
      const quantity = Math.max(Number(item.quantity) || 0, 0);
      const unitPrice = Math.max(Number(item.unitPrice) || 0, 0);
      return {
        id: `li_${index + 1}`,
        name: item.name.trim(),
        quantity,
        unitPrice,
        amount: lineAmount(quantity, unitPrice),
      };
    })
    .filter((item) => item.name.length > 0 && item.quantity > 0);
}

/**
 * Discount applies pre-tax; GST is split into equal CGST + SGST halves. Rupee
 * bills are rounded to the whole rupee, with the difference shown as round-off.
 */
export function computeTotals(
  lineItems: BillLineItem[],
  discount: BillDraftInput["discount"],
  taxRate: number,
  currency: string,
): BillTotals {
  const subtotal = round2(
    lineItems.reduce((sum, item) => sum + item.amount, 0),
  );

  const rawValue = Math.max(Number(discount.value) || 0, 0);
  const discountAmount =
    discount.type === "percent"
      ? round2(subtotal * Math.min(rawValue, 100) / 100)
      : round2(Math.min(rawValue, subtotal));

  const taxable = round2(Math.max(subtotal - discountAmount, 0));
  const rate = Math.min(Math.max(Number(taxRate) || 0, 0), 100);
  const taxAmount = round2(taxable * rate / 100);
  const cgstAmount = round2(taxAmount / 2);
  const sgstAmount = round2(taxAmount - cgstAmount);
  const exact = round2(taxable + taxAmount);
  const total = currency === "₹" ? Math.round(exact) : exact;

  return {
    subtotal,
    discount: { type: discount.type, value: rawValue, amount: discountAmount },
    tax: { rate, mode: "cgst_sgst", cgstAmount, sgstAmount, amount: taxAmount },
    roundOff: round2(total - exact),
    total,
  };
}
