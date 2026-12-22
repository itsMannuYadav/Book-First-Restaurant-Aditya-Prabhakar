import { round2 } from "@/features/billing/lib/bill-calcs";
import type { SalesReport } from "@/features/reports/lib/report";
import type { Restaurant } from "@/types";

export type BranchReport = { branch: Restaurant; report: SalesReport };

/** One total per currency: rupees and dirhams can't be added up. */
export function branchTotals(rows: BranchReport[]): Array<{ currency: string; sales: number }> {
  const sums = new Map<string, number>();
  for (const { branch, report } of rows) sums.set(branch.currency, round2((sums.get(branch.currency) ?? 0) + report.sales));
  return [...sums].map(([currency, sales]) => ({ currency, sales }));
}
