import { lineAmount, round2 } from "@/features/billing/lib/bill-calcs";
import type { BillDraftInput } from "@/types";

export type SplitLine = BillDraftInput["lineItems"][number];
export type SplitPart = { lines: SplitLine[]; discount: BillDraftInput["discount"] };

/**
 * One bill per guest. `counts[i][n]` is how many of line `i` go on bill `n`.
 * Bills with nothing on them are left out. A percent discount applies to each;
 * a fixed amount is shared by what each bill comes to, and still adds up.
 */
export function splitBill(lines: SplitLine[], counts: number[][], discount: BillDraftInput["discount"]): SplitPart[] {
  const bills = Math.max(0, ...counts.map((row) => row.length));
  const parts = Array.from({ length: bills }, (_, n) =>
    lines.flatMap((line, i) => (counts[i]?.[n] ? [{ ...line, quantity: counts[i][n] }] : [])),
  ).filter((part) => part.length);
  if (discount.type === "percent") return parts.map((part) => ({ lines: part, discount }));

  const subtotals = parts.map((part) => round2(part.reduce((sum, l) => sum + lineAmount(l.quantity, l.unitPrice), 0)));
  const subtotal = round2(subtotals.reduce((a, b) => a + b, 0));
  const value = Math.min(discount.value, subtotal);
  let left = value;
  return parts.map((part, n) => {
    const share = n === parts.length - 1 ? left : Math.min(left, subtotal ? round2((value * subtotals[n]) / subtotal) : 0);
    left = round2(left - share);
    return { lines: part, discount: { type: "amount", value: share } };
  });
}
