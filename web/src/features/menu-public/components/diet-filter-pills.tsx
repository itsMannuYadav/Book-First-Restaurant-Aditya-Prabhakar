"use client";

import { DIET_FILTERS } from "@/constants/menu-themes";
import type { DietFilter } from "@/types";
import { cn } from "@/lib/utils";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";

const FILTER_KEYS: Record<DietFilter, UiStringKey> = {
  all: "filterAll",
  veg: "filterVeg",
  "non-veg": "filterNonVeg",
  vegan: "filterVegan",
  gf: "filterGf",
  chef: "filterChef",
};

interface DietFilterPillsProps {
  value: DietFilter;
  onChange: (filter: DietFilter) => void;
  t: Translate;
}

export function DietFilterPills({ value, onChange, t }: DietFilterPillsProps) {
  return (
    <div className="mx-auto max-w-[900px] px-5 pt-4">
      <div
        className="flex gap-2 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Dietary filters"
      >
        {DIET_FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            role="tab"
            aria-selected={value === filter.id}
            onClick={() => onChange(filter.id)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-[0.82rem] font-semibold whitespace-nowrap transition-all duration-200",
              value === filter.id
                ? "border-[var(--menu-accent)] bg-[var(--menu-accent-glow)] text-[var(--menu-accent)]"
                : "border-[var(--menu-border-muted)] bg-[var(--menu-card)] text-[var(--menu-muted)] hover:text-[var(--menu-text)]",
            )}
          >
            {t(FILTER_KEYS[filter.id])}
          </button>
        ))}
      </div>
    </div>
  );
}
