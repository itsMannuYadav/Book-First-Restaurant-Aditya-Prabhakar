"use client";

import { Plus } from "lucide-react";
import type { MenuCategory, MenuItem } from "@/types";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { DietIcon } from "@/features/menu-public/components/diet-icon";
import { hasChoices, startingPrice } from "@/lib/menu/choices";
import type { Translate } from "@/lib/i18n/ui-strings";
import { cn } from "@/lib/utils";

interface CompactMenuProps {
  categories: MenuCategory[];
  currency: string;
  canOrder: boolean;
  quantityByItem: Record<string, number>;
  onAdd: (itemId: string) => void;
  onChoose: (item: MenuItem) => void;
  /** Opens the dish in the full menu (photo, description, video). */
  onShow: (item: MenuItem) => void;
  t: Translate;
}

/**
 * The one-page menu: every dish as a single line — name, diet mark, price —
 * grouped by category. Two columns on wider screens and on paper.
 */
export function CompactMenu({
  categories,
  currency,
  canOrder,
  quantityByItem,
  onAdd,
  onChoose,
  onShow,
  t,
}: CompactMenuProps) {
  return (
    <div className="compact-menu gap-x-10 md:columns-2 print:columns-2">
      {categories.map((category) => (
        <section
          key={category.id}
          id={category.id}
          aria-labelledby={`${category.id}-title`}
          className="mb-7 scroll-mt-[140px]"
        >
          <h2
            id={`${category.id}-title`}
            className="menu-heading mb-1 break-after-avoid border-b border-[var(--menu-border)] pb-1.5 text-[1.25rem] font-bold tracking-tight text-[var(--menu-accent)]"
          >
            {category.icon ? (
              <span className="mr-1.5" aria-hidden>
                {category.icon}
              </span>
            ) : null}
            {category.name}
          </h2>

          <ul>
            {category.items.map((item) => (
              <CompactRow
                key={item.id}
                item={item}
                currency={currency}
                canOrder={canOrder}
                quantity={quantityByItem[item.id] ?? 0}
                onAdd={onAdd}
                onChoose={onChoose}
                onShow={onShow}
                t={t}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CompactRow({
  item,
  currency,
  canOrder,
  quantity,
  onAdd,
  onChoose,
  onShow,
  t,
}: {
  item: MenuItem;
  currency: string;
  canOrder: boolean;
  quantity: number;
  onAdd: (itemId: string) => void;
  onChoose: (item: MenuItem) => void;
  onShow: (item: MenuItem) => void;
  t: Translate;
}) {
  const variants = item.variants ?? [];
  const multi = variants.length > 1;
  const withChoices = hasChoices(item);
  const isVeg = item.tags?.includes("veg");
  const isNonVeg = item.tags?.includes("non-veg");

  const price = multi
    ? variants.map((v) => formatPrice(currency, v.price)).join(" / ")
    : formatPrice(currency, startingPrice(item));

  return (
    <li className="flex break-inside-avoid items-start gap-2 border-b border-dashed border-[var(--menu-border-muted)] py-2 last:border-b-0">
      <span className="mt-[0.3rem] flex w-3.5 shrink-0 justify-center">
        {isVeg ? <DietIcon type="veg" /> : isNonVeg ? <DietIcon type="non-veg" /> : null}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <button
            type="button"
            onClick={() => onShow(item)}
            aria-label={t("showDish", { name: item.name })}
            className="min-w-0 text-left text-[0.95rem] leading-snug font-semibold text-[var(--menu-text)] underline-offset-4 hover:underline print:pointer-events-none"
          >
            {item.name}
            {item.badge ? (
              <span className="ml-1.5 inline-block translate-y-[-1px] rounded border border-[var(--menu-badge-border)] bg-[var(--menu-badge-bg)] px-1 text-[0.58rem] font-bold tracking-wide text-[var(--menu-badge-text)] uppercase">
                {item.badge}
              </span>
            ) : null}
          </button>
          <span
            className="mb-[0.3rem] min-w-4 flex-1 self-end border-b border-dotted border-[var(--menu-muted)]/50"
            aria-hidden
          />
          <span className="menu-heading shrink-0 text-[0.95rem] font-bold whitespace-nowrap text-[var(--menu-accent)]">
            {price}
          </span>
        </div>
        {multi ? (
          <p className="mt-0.5 text-[0.74rem] text-[var(--menu-muted)]">
            {variants.map((v) => v.name).join(" / ")}
          </p>
        ) : null}
      </div>

      {canOrder ? (
        <button
          type="button"
          data-touch="open"
          onClick={() => (withChoices ? onChoose(item) : onAdd(item.id))}
          aria-haspopup={withChoices ? "dialog" : undefined}
          aria-label={
            quantity > 0
              ? `${t("addDish", { name: item.name })} (${quantity})`
              : t("addDish", { name: item.name })
          }
          className={cn(
            "-my-0.5 grid size-8 shrink-0 place-items-center rounded-full border text-[0.8rem] font-bold transition-all duration-200 pointer-coarse:size-9 print:hidden",
            quantity > 0
              ? "border-transparent bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)]"
              : "border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] hover:border-transparent hover:bg-[image:var(--menu-pill-active)] hover:text-[var(--menu-pill-active-text)]",
          )}
        >
          {quantity > 0 ? quantity : <Plus className="size-4" aria-hidden />}
        </button>
      ) : null}
    </li>
  );
}
