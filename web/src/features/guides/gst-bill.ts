import { computeTotals, normalizeLineItems, round2 } from "@/features/billing/lib/bill-calcs";

export type GstChoice = "5" | "18" | "composition" | "none";

/** The same sums as a real My Menu bill, for the public calculator. */
export function gstBill({
  rows,
  choice,
  included,
  discountPercent,
}: {
  rows: Array<{ name: string; quantity: string; price: string }>;
  choice: GstChoice;
  /** The prices typed in already have GST inside them. */
  included: boolean;
  discountPercent: string;
}) {
  const rate = choice === "5" || choice === "18" ? Number(choice) : 0;
  const lines = normalizeLineItems(
    rows.map((row, i) => ({ name: row.name.trim() || `Item ${i + 1}`, quantity: Number(row.quantity), unitPrice: Number(row.price) })),
  ).map((line) => (included ? { ...line, amount: round2((line.amount * 100) / (100 + rate)) } : line));
  return { lines, totals: computeTotals(lines, { type: "percent", value: Number(discountPercent) || 0 }, rate, "₹") };
}
