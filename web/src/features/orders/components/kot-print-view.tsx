"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getOwnerOrder } from "@/lib/firebase/orders";
import { getFirebaseErrorMessage } from "@/lib/firebase/errors";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";
import type { OwnerOrderView } from "@/types";

function kotTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Kitchen Order Ticket sized for 58/80mm thermal printers: big table and
 * quantities, no prices. `?auto=1` prints as soon as it loads.
 */
export function KotPrintView({ orderId }: { orderId: string }) {
  const { restaurant } = useOwnerRestaurant();
  const params = useSearchParams();
  const auto = params.get("auto") === "1";
  const [order, setOrder] = useState<OwnerOrderView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getOwnerOrder(orderId)
      .then((next) => {
        if (!alive) return;
        if (next) setOrder(next);
        else setError(t("Order not found."));
      })
      .catch((err) => alive && setError(getFirebaseErrorMessage(err)));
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

  const itemCount = order.items.reduce((n, item) => n + item.quantity, 0);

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

      <article className="mx-auto w-full max-w-[80mm] bg-white p-3 font-mono text-[13px] leading-snug text-black shadow-sm print:max-w-none print:shadow-none">
        <header className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-[11px] tracking-widest uppercase">{t("Kitchen order ticket")}</p>
          {restaurant?.name ? <p className="font-bold">{restaurant.name}</p> : null}
        </header>
        <div className="flex items-end justify-between border-b border-dashed border-black py-2">
          <div>
            <p className="text-[11px] uppercase">{t("Table")}</p>
            <p className="text-2xl leading-none font-bold">{order.tableLabel || "—"}</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">#{order.shortCode}</p>
            <p className="text-[11px]">{kotTime(order.createdAt)}</p>
          </div>
        </div>
        <ul className="divide-y divide-dashed divide-black/40 py-1">
          {order.items.map((item, index) => (
            <li key={`${item.id}-${index}`} className="flex gap-2 py-1.5">
              <span className="w-8 shrink-0 text-lg font-bold">{item.quantity}×</span>
              <span>
                <span className="font-bold">{item.name}</span>
                {item.detail ? <span className="block text-[12px]">{item.detail}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        {order.guestNote ? (
          <p className="mt-1 border border-black p-2 text-[12px] font-bold">
            {t("Note:")} {order.guestNote}
          </p>
        ) : null}
        <footer className="mt-2 border-t border-dashed border-black pt-2 text-center text-[11px]">
          {itemCount === 1 ? t("1 item") : t("{n} items", { n: itemCount })}
        </footer>
      </article>
    </div>
  );
}
