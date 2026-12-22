"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { KotSlip } from "@/features/orders/components/kot-slip";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getOwnerOrder } from "@/lib/supabase/orders";
import { getErrorMessage } from "@/lib/supabase/errors";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";
import type { OwnerOrderView } from "@/types";

/**
 * Kitchen Order Ticket sized for 58/80mm thermal printers: big table and
 * quantities, no prices. `?auto=1` prints as soon as it loads.
 */
export function KotPrintView({ orderId }: { orderId: string }) {
  const params = useSearchParams();
  const auto = params.get("auto") === "1";
  const [order, setOrder] = useState<OwnerOrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { restaurant } = useOwnerRestaurant(order?.restaurantId);

  useEffect(() => {
    let alive = true;
    getOwnerOrder(orderId)
      .then((next) => {
        if (!alive) return;
        if (next) setOrder(next);
        else setError(t("Order not found."));
      })
      .catch((err) => alive && setError(getErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [orderId]);

  useEffect(() => {
    if (!auto || !order) return;
    const id = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(id);
  }, [auto, order]);

  if (error) return <div className="p-8 text-sm text-destructive">{error}</div>;
  if (!order) return <div className="p-8 text-sm text-[#8a8173]">{t("Loading ticket…")}</div>;

  return (
    <div className="min-h-screen bg-[#f3efe7] px-4 py-8 print:bg-white print:p-0">
      <style>{`@media print { @page { size: 80mm auto; margin: 3mm; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[80mm] justify-between gap-2 print:hidden">
        <Link href={ROUTES.orders} className={cn(buttonVariants({ size: "sm", variant: "outline" }))}>
          {t("Back to orders")}
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className={cn(buttonVariants({ size: "sm" }), "gap-2 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]")}
        >
          <Printer className="size-4" />
          {t("Print KOT")}
        </button>
      </div>

      <div className="mx-auto w-full max-w-[80mm] shadow-sm print:max-w-none print:shadow-none">
        <KotSlip order={order} restaurantName={restaurant?.name} />
      </div>
    </div>
  );
}
