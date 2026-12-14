"use client";

import { LayoutList, Rows3 } from "lucide-react";
import type { MenuViewId } from "@/types";
import type { Translate } from "@/lib/i18n/ui-strings";
import { cn } from "@/lib/utils";

interface MenuViewToggleProps {
  value: MenuViewId;
  onChange: (view: MenuViewId) => void;
  t: Translate;
}

/** Switch between the full menu (cards, photos) and the one-page list. */
export function MenuViewToggle({ value, onChange, t }: MenuViewToggleProps) {
  const options: Array<{ id: MenuViewId; label: string; Icon: typeof Rows3 }> = [
    { id: "full", label: t("viewFull"), Icon: Rows3 },
    { id: "compact", label: t("viewCompact"), Icon: LayoutList },
  ];

  return (
    <div className="mx-auto flex max-w-[900px] justify-center px-5 pt-5">
      <div
        role="group"
        aria-label={t("viewLabel")}
        className="inline-flex rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] p-1"
      >
        {options.map(({ id, label, Icon }) => {
          const active = value === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(id)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-[0.85rem] font-semibold whitespace-nowrap transition-all duration-200 pointer-coarse:min-h-10",
                active
                  ? "bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)] shadow-md"
                  : "text-[var(--menu-muted)] hover:text-[var(--menu-text)]",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
