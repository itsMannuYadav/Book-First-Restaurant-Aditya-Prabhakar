import { t } from "@/lib/i18n/owner";
import { PRESET_LABELS } from "@/constants/modules";
import { cn } from "@/lib/utils";
import type { ModulePreset } from "@/types";

const STYLES: Record<ModulePreset, string> = {
  core: "bg-foreground/5 text-foreground",
  menu_only: "bg-sky-100 text-sky-900",
  billing_only: "bg-amber-100 text-amber-900",
  full: "bg-emerald-100 text-emerald-900",
  custom: "border border-foreground/20 text-muted-foreground",
};

/** Short label for an owner's plan / module preset. */
export function PlanBadge({
  preset,
  className,
}: {
  preset: ModulePreset;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        STYLES[preset],
        className,
      )}
    >
      {t(PRESET_LABELS[preset])}
    </span>
  );
}
