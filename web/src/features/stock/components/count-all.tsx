"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AmountInput, amountOf, noAmount, type Amount } from "@/features/stock/components/fields";
import { countResult } from "@/features/stock/components/item-dialog";
import type { StockItem } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { moveStock } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";

type Result = { id: string; change: number; text: string };

/**
 * Walk along the shelves and type what is there. The expected amount is not
 * shown: a number to copy would make every count come out right.
 */
export function CountAll({ items, currency, onDone, onChanged }: { items: StockItem[]; currency: string; onDone: () => void; onChanged: () => Promise<void> }) {
  // The list as it was when counting began, so nothing jumps while typing.
  const [list] = useState(() => [...items].sort((a, b) => a.name.localeCompare(b.name)));
  const [typed, setTyped] = useState<Record<string, Amount>>({});
  const [run] = useState(() => crypto.randomUUID());
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);

  const filled = list.filter((item) => typed[item.id]?.text.trim());
  const saved = new Set(results.map((r) => r.id));

  async function save() {
    const bad = filled.find((item) => amountOf(typed[item.id], item.unit) === null);
    if (bad) return void toast.error(t("Check the number for {name}.", { name: bad.name }));
    setBusy(true);
    const done = [...results];
    try {
      for (const item of filled) {
        if (saved.has(item.id)) continue;
        const move = await moveStock(item.id, "counted", amountOf(typed[item.id], item.unit)!, `${run}:${item.id}`);
        done.push({ id: item.id, change: move.change, text: countResult(item, move.change, move.value, currency) });
      }
      setFinished(true);
    } catch (err) {
      toast.error(t("{n} of {total} saved. Tap Save again for the rest.", { n: done.length, total: filled.length }), { description: getErrorMessage(err) });
    } finally {
      setResults(done);
      setBusy(false);
      await onChanged();
    }
  }

  if (finished) {
    const off = results.filter((r) => r.change);
    return (
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">{off.length ? t("Count saved. Look at these:") : t("Count saved. Nothing is missing.")}</h2>
        {off.length ? (
          <ul className="space-y-2">
            {off.sort((a, b) => a.change - b.change).map((r) => (
              <li key={r.id} className={r.change < 0 ? "font-medium text-destructive" : ""}>{r.text}</li>
            ))}
          </ul>
        ) : null}
        <Button size="lg" onClick={onDone}>{t("Done")}</Button>
      </section>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="text-sm text-muted-foreground">{t("Type what is really there. Leave empty what you didn’t count. We show what is missing at the end.")}</p>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {list.map((item) => (
          <li key={item.id} className="grid items-center gap-2 px-4 py-3 sm:grid-cols-2">
            <label htmlFor={`count-${item.id}`} className="font-medium break-words">{item.name}</label>
            {saved.has(item.id) ? (
              <p className="text-sm text-muted-foreground">{t("Saved")}</p>
            ) : (
              <AmountInput id={`count-${item.id}`} unit={item.unit} value={typed[item.id] ?? noAmount} onChange={(amount) => setTyped((now) => ({ ...now, [item.id]: amount }))} />
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={busy || !filled.length}>{busy ? t("Saving…") : t("Save count")}</Button>
        <Button type="button" size="lg" variant="outline" disabled={busy} onClick={onDone}>{t("Cancel")}</Button>
      </div>
    </form>
  );
}
