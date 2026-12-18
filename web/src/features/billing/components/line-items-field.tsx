"use client";

import { Trash2, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { lineAmount } from "@/features/billing/lib/bill-calcs";
import { formatMoney } from "@/features/billing/lib/format";
import { t } from "@/lib/i18n/owner";

export type EditorLine = {
  key: string;
  name: string;
  quantity: string;
  unitPrice: string;
};

export function newLine(partial?: Partial<EditorLine>): EditorLine {
  return {
    key: `l_${Math.random().toString(36).slice(2, 9)}`,
    name: "",
    quantity: "1",
    unitPrice: "",
    ...partial,
  };
}

export function LineItemsField({
  currency,
  value,
  onChange,
}: {
  currency: string;
  value: EditorLine[];
  onChange: (next: EditorLine[]) => void;
}) {
  function update(key: string, patch: Partial<EditorLine>) {
    onChange(value.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }
  function remove(key: string) {
    onChange(value.filter((line) => line.key !== key));
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "hidden grid-cols-[1fr_5rem_7rem_6rem_2rem] gap-2 px-1 text-xs font-medium text-muted-foreground",
          value.length > 0 && "sm:grid",
        )}
      >
        <span>{t("Item")}</span>
        <span className="text-right">{t("Qty")}</span>
        <span className="text-right">{t("Unit price")}</span>
        <span className="text-right">{t("Amount")}</span>
        <span />
      </div>

      {value.map((line) => {
        const amount = lineAmount(Number(line.quantity), Number(line.unitPrice));
        return (
          <div
            key={line.key}
            className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-white p-3 sm:grid-cols-[1fr_5rem_7rem_6rem_2rem] sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
          >
            <Input
              className="col-span-2 sm:col-span-1"
              placeholder={t("Item name")}
              value={line.name}
              onChange={(e) => update(line.key, { name: e.target.value })}
            />
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="1"
              className="text-right"
              placeholder={t("Qty")}
              value={line.quantity}
              onChange={(e) => update(line.key, { quantity: e.target.value })}
            />
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              className="text-right"
              placeholder="0.00"
              value={line.unitPrice}
              onChange={(e) => update(line.key, { unitPrice: e.target.value })}
            />
            <span className="self-center text-right text-sm font-medium text-foreground tabular-nums">
              {formatMoney(currency, amount)}
            </span>
            <button
              type="button"
              onClick={() => remove(line.key)}
              aria-label={t("Remove line")}
              className="justify-self-end rounded-lg p-1.5 text-muted-foreground pointer-coarse:p-3 transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => onChange([...value, newLine()])}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "gap-2 border-border",
        )}
      >
        <Plus className="size-4" />
        {t("Add line")}
      </button>
    </div>
  );
}
