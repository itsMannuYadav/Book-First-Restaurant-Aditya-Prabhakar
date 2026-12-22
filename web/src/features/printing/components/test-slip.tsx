import { money } from "@/features/pos/lib/pos";
import { t } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

export function TestSlip({ restaurant }: { restaurant: Restaurant }) {
  return (
    <article className="w-full bg-white font-mono text-[13px] leading-snug text-black">
      <p className="text-center text-base font-bold">{restaurant.name}</p>
      <p className="border-b border-dashed border-black pb-2 text-center">{t("Test print")}</p>
      <p className="py-2">2× Paneer Tikka · पनीर टिक्का</p>
      <p className="flex justify-between border-b border-dashed border-black pb-2 text-base font-bold">
        <span>TOTAL</span>
        <span>{money(restaurant.currency, 1234.5)}</span>
      </p>
      <p className="pt-2 text-center">{t("If you can read this, the printer is ready.")}</p>
    </article>
  );
}
