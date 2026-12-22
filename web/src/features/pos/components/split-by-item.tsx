"use client";

import { useState } from "react";
import { ArrowLeft, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computeTotals, normalizeLineItems } from "@/features/billing/lib/bill-calcs";
import { splitBill, type SplitLine, type SplitPart } from "@/features/billing/lib/split-bill";
import { money } from "@/features/pos/lib/pos";
import { MAX_SPLIT } from "@/lib/pos/schemas";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { BillDraftInput } from "@/types";

/** Who had what: pick a bill, tap its dishes, and the rest stays in the pool until it is placed. */
export function SplitByItem({
  lines,
  discount,
  taxRate,
  currency,
  busy,
  onBack,
  onMake,
}: {
  lines: SplitLine[];
  discount: BillDraftInput["discount"];
  taxRate: number;
  currency: string;
  busy: boolean;
  onBack: () => void;
  onMake: (parts: SplitPart[]) => void;
}) {
  /** counts[line][bill] */
  const [counts, setCounts] = useState<number[][]>(() => lines.map(() => [0, 0]));
  const [active, setActive] = useState(0);
  const bills = counts[0]?.length ?? 0;

  const left = counts.map((row, i) => lines[i].quantity - row.reduce((a, b) => a + b, 0));
  const unplaced = left.reduce((a, b) => a + b, 0);
  const totals = Array.from({ length: bills }, (_, n) => lines.reduce((sum, line, i) => sum + counts[i][n] * line.unitPrice, 0));
  const parts = unplaced ? [] : splitBill(lines, counts, discount);
  const due = parts.map((part) => computeTotals(normalizeLineItems(part.lines), part.discount, taxRate, currency).total);

  const put = (line: number, by: number) =>
    setCounts((all) => all.map((row, i) => (i === line ? row.map((q, n) => (n === active ? q + by : q)) : row)));
  const putRest = () => setCounts((all) => all.map((row, i) => row.map((q, n) => (n === active ? q + left[i] : q))));

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} disabled={busy} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("Back to one bill")}
      </button>

      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Bills")}>
        {totals.map((amount, n) => (
          <button
            key={n}
            type="button"
            aria-pressed={active === n}
            onClick={() => setActive(n)}
            className={cn(
              "h-14 min-w-24 rounded-xl border-2 px-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
              active === n ? "border-brand bg-brand-tint" : "border-border hover:bg-muted",
            )}
          >
            <span className="block text-sm font-semibold">{t("Bill {number}", { number: n + 1 })}</span>
            <span className="block text-sm text-muted-foreground tabular-nums">{money(currency, amount)}</span>
          </button>
        ))}
        <Button
          variant="outline"
          className="h-14"
          disabled={bills >= MAX_SPLIT}
          onClick={() => {
            setCounts((all) => all.map((row) => [...row, 0]));
            setActive(bills);
          }}
        >
          <Plus aria-hidden />
          {t("Add bill")}
        </Button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("Tap what goes on bill {number}.", { number: active + 1 })}</p>
        {unplaced ? (
          <Button variant="ghost" onClick={putRest}>
            {t("Put the rest here")}
          </Button>
        ) : null}
      </div>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {lines.map((line, i) => (
          <li key={`${line.name}\n${line.unitPrice}`} className="flex items-center gap-2 p-2 pl-3">
            <button type="button" disabled={!left[i]} onClick={() => put(i, 1)} className="min-w-0 flex-1 py-1 text-left leading-snug outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <span className="block font-medium break-words">{line.name}</span>
              <span className={cn("text-sm tabular-nums", left[i] ? "font-medium text-primary-strong" : "text-muted-foreground")}>
                {money(currency, line.unitPrice)} · {left[i] ? t("{n} of {total} left", { n: left[i], total: line.quantity }) : t("All placed")}
              </span>
            </button>
            <Button variant="outline" size="icon" aria-label={t("Take {name} off this bill", { name: line.name })} disabled={!counts[i][active]} onClick={() => put(i, -1)}>
              <Minus aria-hidden />
            </Button>
            <span className="w-6 text-center font-bold tabular-nums">{counts[i][active]}</span>
            <Button variant="outline" size="icon" aria-label={t("Put {name} on this bill", { name: line.name })} disabled={!left[i]} onClick={() => put(i, 1)}>
              <Plus aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("Sharing one dish? Use one bill and split the payment instead.")}</p>

      {parts.length > 1 ? (
        <p className="text-sm font-medium tabular-nums" aria-live="polite">
          {t("To pay, with tax: {amounts}", { amounts: due.map((amount) => money(currency, amount)).join(" + ") })}
        </p>
      ) : null}
      <Button size="lg" className="w-full" disabled={busy || parts.length < 2} onClick={() => onMake(parts)}>
        {busy ? t("Saving…") : parts.length > 1 ? t("Make {n} bills", { n: parts.length }) : unplaced ? t("Place every dish first") : t("Use at least two bills")}
      </Button>
    </div>
  );
}
