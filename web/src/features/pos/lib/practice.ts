import type { Tab } from "@/features/pos/lib/tabs";
import type { Bill } from "@/types";

export const PRACTISED_KEY = "df:practised";
export const PRACTICE_STEPS = 4;

/** 1 pick a table, 2 order, 3 make the bill, 4 take the money, 5 finished. */
export function practiceStep({ open, tabs, bills }: { open: string | null; tabs: Tab[]; bills: Bill[] }): 1 | 2 | 3 | 4 | 5 {
  if (bills.some((bill) => bill.status === "paid")) return 5;
  if (bills.length) return 4;
  if (tabs.some((tab) => tab.orders.length)) return 3;
  return open ? 2 : 1;
}
