import { isHeld } from "@/features/orders/lib/kitchen";
import { t } from "@/lib/i18n/owner";
import type { OwnerOrderView } from "@/types";

export function kotTime(iso: string): string {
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

/** The kitchen's ticket: big table and quantities, no prices. */
export function KotSlip({ order, restaurantName, station }: { order: OwnerOrderView; restaurantName?: string; station?: string }) {
  const itemCount = order.items.reduce((n, item) => n + item.quantity, 0);
  return (
    <article className="w-full bg-white p-3 font-mono text-[13px] leading-snug text-black print:p-0">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-[11px] tracking-widest uppercase">{t("Kitchen order ticket")}</p>
        {station ? <p className="text-xl leading-tight font-bold">{station}</p> : restaurantName ? <p className="font-bold">{restaurantName}</p> : null}
      </header>
      {isHeld(order) ? <p className="mt-2 border border-black p-2 text-center font-bold">{t("Wait: cook this later")}</p> : null}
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
  );
}
