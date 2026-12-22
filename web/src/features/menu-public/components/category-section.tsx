"use client";

import type { MenuCategory, MenuItem } from "@/types";
import { MenuItemCard } from "@/features/menu-public/components/menu-item-card";
import type { Translate } from "@/lib/i18n/ui-strings";

interface CategorySectionProps {
  category: MenuCategory;
  currency: string;
  canOrder: boolean;
  quantityByItem: Record<string, number>;
  onAdd: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  onChoose: (item: MenuItem) => void;
  onWatch: (item: MenuItem) => void;
  t: Translate;
}

export function CategorySection({
  category,
  currency,
  canOrder,
  quantityByItem,
  onAdd,
  onRemove,
  onChoose,
  onWatch,
  t,
}: CategorySectionProps) {
  return (
    <section
      id={category.id}
      className="mb-10 scroll-mt-[140px]"
      aria-labelledby={`${category.id}-title`}
    >
      <div className="mb-1.5 flex items-center gap-2.5 border-b border-[var(--menu-border)] pb-2">
        {category.icon ? (
          <span className="text-2xl" aria-hidden>
            {category.icon}
          </span>
        ) : null}
        <h2
          id={`${category.id}-title`}
          className="menu-heading text-[1.6rem] font-bold tracking-tight text-[var(--menu-text)]"
        >
          {category.name}
        </h2>
      </div>

      {category.description ? (
        <p className="mb-[18px] text-[0.88rem] text-[var(--menu-muted)]">
          {category.description}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {category.items.map((item) => (
          <MenuItemCard
            key={item.id}
            item={item}
            currency={currency}
            canOrder={canOrder}
            quantity={quantityByItem[item.id] ?? 0}
            onAdd={onAdd}
            onRemove={onRemove}
            onChoose={onChoose}
            onWatch={onWatch}
            t={t}
          />
        ))}
      </div>
    </section>
  );
}
