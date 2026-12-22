import { BILL_CHECKS } from "@/constants/billing";
import { t } from "@/lib/i18n/owner";
import type { Bill } from "@/types";

/** What an owner should look at on a bill that was saved without internet. */
export function BillChecks({ bill }: { bill: Bill }) {
  if (!bill.checks) return null;
  return (
    <ul className="space-y-0.5 text-sm text-muted-foreground">
      {bill.checks.map((check) => (
        <li key={check}>
          {t(BILL_CHECKS[check])}
          {check === "number_differs" && bill.printedLabel ? ` (${bill.printedLabel})` : null}
        </li>
      ))}
    </ul>
  );
}
