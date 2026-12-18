import { t } from "@/lib/i18n/owner";
import { BILL_STATUS_LABELS } from "@/constants/billing";
import { cn } from "@/lib/utils";
import type { BillStatus } from "@/types";

const STYLES: Record<BillStatus, string> = {
  draft: "bg-foreground/5 text-foreground",
  finalized: "bg-blue-100 text-blue-900",
  paid: "bg-emerald-100 text-emerald-900",
  void: "bg-destructive/10 text-destructive",
};

export function BillStatusBadge({
  status,
  className,
}: {
  status: BillStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
        STYLES[status],
        className,
      )}
    >
      {t(BILL_STATUS_LABELS[status])}
    </span>
  );
}
