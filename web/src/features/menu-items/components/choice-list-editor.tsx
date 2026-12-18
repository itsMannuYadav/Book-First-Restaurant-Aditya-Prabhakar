"use client";

import { t } from "@/lib/i18n/owner";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { newChoiceId } from "@/lib/menu/choices";
import type { MenuItemChoice } from "@/types";

interface ChoiceListEditorProps {
  label: string;
  hint: string;
  addLabel: string;
  namePlaceholder: string;
  pricePrefix?: string;
  currency: string;
  max: number;
  value: MenuItemChoice[];
  onChange: (next: MenuItemChoice[]) => void;
  /** Rows to create when the list is empty and the owner taps "add". */
  starterRows?: Array<Omit<MenuItemChoice, "id">>;
}

/** Editable list of name + price rows (portions, add-ons). */
export function ChoiceListEditor({
  label,
  hint,
  addLabel,
  namePlaceholder,
  pricePrefix = "",
  currency,
  max,
  value,
  onChange,
  starterRows,
}: ChoiceListEditorProps) {
  function update(id: string, patch: Partial<MenuItemChoice>) {
    onChange(value.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function add() {
    if (value.length === 0 && starterRows?.length) {
      onChange(starterRows.map((row) => ({ ...row, id: newChoiceId() })));
      return;
    }
    onChange([...value, { id: newChoiceId(), name: "", price: 0 }]);
  }

  return (
    <fieldset className="space-y-2 rounded-xl border border-border p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <p className="text-xs text-muted-foreground">{hint}</p>

      {value.map((row, index) => (
        <div key={row.id} className="flex items-center gap-2">
          <Input
            aria-label={t("{list} {n} name", { list: label, n: index + 1 })}
            placeholder={namePlaceholder}
            value={row.name}
            maxLength={40}
            onChange={(e) => update(row.id, { name: e.target.value })}
            className="flex-1"
          />
          <div className="relative w-28 shrink-0">
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
              {pricePrefix}
              {currency}
            </span>
            <Input
              aria-label={t("{list} {n} price", { list: label, n: index + 1 })}
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              placeholder="0"
              value={row.price || ""}
              onChange={(e) => update(row.id, { price: Number(e.target.value) })}
              className={pricePrefix ? "pl-9" : "pl-7"}
            />
          </div>
          <button
            type="button"
            aria-label={t("Remove {name}", { name: row.name || `${label} ${index + 1}` })}
            onClick={() => onChange(value.filter((r) => r.id !== row.id))}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}

      {value.length < max ? (
        <button
          type="button"
          onClick={add}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-foreground transition-colors hover:bg-foreground/5"
        >
          <Plus className="size-4" aria-hidden />
          {addLabel}
        </button>
      ) : null}
    </fieldset>
  );
}
