import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types";

const LOOK: Record<OrderStatus, [label: string, className: string]> = {
  pending: ["Pending", "bg-amber-100 text-amber-900"],
  confirmed: ["Confirmed", "bg-blue-100 text-blue-900"],
  ready: ["Ready", "bg-emerald-100 text-emerald-900"],
  completed: ["Completed", "bg-foreground/5 text-foreground"],
  declined: ["Declined", "bg-red-100 text-red-900"],
  cancelled: ["Cancelled", "bg-red-100 text-red-900"],
};

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  const [label, look] = LOOK[status];
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", look)}>{t(label)}</span>;
}
