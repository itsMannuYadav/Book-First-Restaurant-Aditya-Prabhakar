"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_REASON, REASONS } from "@/lib/pos/reasons";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { PosReasonKind } from "@/types";

/** Why money isn't coming in: one tap, or the person's own words. */
export function ReasonField({ kind, value, onChange }: { kind: PosReasonKind; value: string; onChange: (reason: string) => void }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t("Why?")}</Label>
      <div className="flex flex-wrap gap-2">
        {REASONS[kind].map((reason) => (
          <button
            key={reason}
            type="button"
            aria-pressed={value === reason}
            onClick={() => onChange(value === reason ? "" : reason)}
            className={cn(
              "min-h-10 rounded-full border px-3.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              value === reason ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
            )}
          >
            {t(reason)}
          </button>
        ))}
      </div>
      <Input
        id={id}
        autoComplete="off"
        maxLength={MAX_REASON}
        placeholder={t("Or write it here")}
        value={REASONS[kind].includes(value) ? "" : value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
