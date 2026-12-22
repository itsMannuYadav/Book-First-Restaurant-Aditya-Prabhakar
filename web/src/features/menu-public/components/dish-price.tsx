import type { MenuItem } from "@/types";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { startingPrice } from "@/lib/menu/choices";
import type { Translate } from "@/lib/i18n/ui-strings";

const PRICE_SLOT = "\u0000";

/** "₹180", or "from ₹180" / "₹180 से" when portions differ. Word order follows the language. */
export function DishPrice({ item, currency, t }: { item: MenuItem; currency: string; t: Translate }) {
  const price = formatPrice(currency, startingPrice(item));
  if ((item.variants?.length ?? 0) <= 1) return price;
  const [before = "", after = ""] = t("fromPrice", { price: PRICE_SLOT }).split(PRICE_SLOT);
  const affix = "text-[0.72rem] font-medium text-[var(--menu-muted)]";
  return (
    <>
      {before.trim() ? <span className={`mr-1 ${affix}`}>{before.trim()}</span> : null}
      {price}
      {after.trim() ? <span className={`ml-1 ${affix}`}>{after.trim()}</span> : null}
    </>
  );
}
