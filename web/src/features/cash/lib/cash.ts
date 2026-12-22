import { round2 } from "@/features/billing/lib/bill-calcs";
import { csv } from "@/features/reports/lib/report";

export type CashMove = { id: string; kind: "in" | "out"; amount: number; reason: string; by: string; at: string; /** Entered by mistake; "" is the owner. */ undoneBy: string | null };

/** One opening and its closing. People are staff names, "" is the owner. */
export type CashOpen = {
  id: string;
  openedAt: string;
  openedBy: string;
  opening: number;
  in: number;
  out: number;
  note: string;
  moves: CashMove[];
  /** The rest is missing for a cashier, who counts without being told. */
  expected?: number;
  openingExpected?: number | null;
  cashSales?: number;
  cashBills?: number;
  voided?: number;
  voidedBills?: number;
  earlier?: Array<{ counted: number; expected: number; by: string; at: string }>;
};
export type CashCount = CashOpen & {
  closedAt: string;
  closedBy: string;
  counted: number;
  leftIn: number;
  expected: number;
  cashSales: number;
  /** Cash bills that arrived or were voided after the count. */
  changedSince: number;
  pieces: Record<string, number>;
};
export type CashState = { full: boolean; open: CashOpen | null; openingExpected: number | null; days: CashCount[] };

/** Below zero: money is missing. */
export const gap = (count: Pick<CashCount, "counted" | "expected">) => round2(count.counted - count.expected);

/** What India pays with. */
export const PIECES = [500, 200, 100, 50, 20, 10, 5, 2, 1] as const;
export const piecesTotal = (pieces: Record<string, number>) => Object.entries(pieces).reduce((sum, [piece, n]) => sum + Number(piece) * n, 0);

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }).replace(",", "");
const who = (name: string) => name || "Owner";

export function cashCsv(days: CashCount[]): string {
  return csv([
    ["Opened", "Opened by", "Closed", "Counted by", "Opening", "Cash bills", "Put in", "Taken out", "Should be", "Counted", "Difference", "Left in drawer", "Changed after counting", "Put in and taken out", "Note"],
    ...days.map((d) => [
      when(d.openedAt), who(d.openedBy), when(d.closedAt), who(d.closedBy),
      d.opening, d.cashSales, d.in, d.out, d.expected, d.counted, gap(d), d.leftIn, d.changedSince,
      d.moves.filter((m) => m.undoneBy === null).map((m) => `${m.kind === "in" ? "+" : "−"}${m.amount} ${m.reason}`).join("; "), d.note,
    ]),
  ]);
}
