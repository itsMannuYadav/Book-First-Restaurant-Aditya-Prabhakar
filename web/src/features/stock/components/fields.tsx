"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SMALL_UNIT, unitName, type Unit } from "@/features/stock/lib/stock";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

/** null = empty or not a number. */
export function toNumber(text: string): number | null {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(n) && n >= 0 ? n : null;
}

const tidy = (n: number) => String(Math.round(n * 10_000) / 10_000);

export type Amount = { text: string; small: boolean };
export const noAmount: Amount = { text: "", small: false };

/** In the thing's own unit; null = nothing usable typed. */
export function amountOf(amount: Amount, unit: Unit): number | null {
  const n = toNumber(amount.text);
  return n === null ? null : amount.small && SMALL_UNIT[unit] ? n / 1000 : n;
}

export function toAmount(quantity: number, unit: Unit): Amount {
  const small = Boolean(SMALL_UNIT[unit]) && quantity > 0 && quantity < 1;
  return { text: tidy(small ? quantity * 1000 : quantity), small };
}

/** A number with its unit; kg and litres can be typed in g and ml. */
export function AmountInput({
  id, unit, value, onChange, label, className, autoFocus,
}: {
  id: string;
  unit: Unit;
  value: Amount;
  onChange: (value: Amount) => void;
  /** Read out when there is no visible label. */
  label?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const small = SMALL_UNIT[unit];
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={label}
        value={value.text}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        className="min-w-0 flex-1 tabular-nums"
      />
      {small ? (
        <div className="flex shrink-0 rounded-xl bg-muted p-1" role="group" aria-label={t("Unit")}>
          {[false, true].map((isSmall) => (
            <button
              key={String(isSmall)}
              type="button"
              aria-pressed={value.small === isSmall}
              onClick={() => onChange({ ...value, small: isSmall })}
              className={cn(
                "h-9 min-w-10 rounded-lg px-2.5 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                value.small === isSmall ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              {isSmall ? small : unitName(unit)}
            </button>
          ))}
        </div>
      ) : (
        <span className="shrink-0 text-sm text-muted-foreground">{unitName(unit)}</span>
      )}
    </div>
  );
}

export function Field({ id, label, hint, children }: { id?: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label htmlFor={id} className="mb-1.5">{label}</Label>
      {children}
      {hint ? <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** The same key until something is typed differently, so a retry counts once. */
export function useTapKey() {
  const [state, setState] = useState(() => ({ of: "", key: crypto.randomUUID() }));
  return (of: string) => {
    if (state.of === of) return state.key;
    const key = crypto.randomUUID();
    setState({ of, key });
    return key;
  };
}
