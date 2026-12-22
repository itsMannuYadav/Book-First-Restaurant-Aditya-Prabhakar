"use client";

import { Undo2 } from "lucide-react";
import { gap, type CashCount, type CashMove, type CashOpen } from "@/features/cash/lib/cash";
import { money } from "@/features/pos/lib/pos";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

export const personName = (name: string) => name || t("Owner");
export const timeText = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** "₹50 short", "₹20 too much" or "Adds up". */
export function gapText(count: CashCount, currency: string): string {
  const diff = gap(count);
  if (!diff) return t("Adds up");
  return diff < 0 ? t("{amount} short", { amount: money(currency, -diff) }) : t("{amount} too much", { amount: money(currency, diff) });
}
export const gapColor = (count: CashCount) => (gap(count) < 0 ? "text-destructive" : gap(count) > 0 ? "text-amber-700" : "text-emerald-700");

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "border-t border-border pt-2 font-bold")}>
      <dt className={cn("min-w-0", !strong && "text-muted-foreground")}>{label}</dt>
      <dd className={cn("shrink-0 tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

/** How the amount that should be there comes about. */
export function CashSums({ count, currency }: { count: CashOpen | CashCount; currency: string }) {
  const m = (n: number) => money(currency, n);
  const closed = "counted" in count && count.counted !== null ? (count as CashCount) : null;
  return (
    <dl className="space-y-2">
      <Row label={t("Opening cash")} value={m(count.opening)} />
      <Row label={t("Bills paid in cash")} value={`+ ${m(count.cashSales ?? 0)}`} />
      {count.in ? <Row label={t("Put in")} value={`+ ${m(count.in)}`} /> : null}
      {count.out ? <Row label={t("Taken out")} value={`− ${m(count.out)}`} /> : null}
      <Row strong label={closed ? t("Should have been there") : t("Should be there now")} value={m(count.expected ?? 0)} />
      {closed ? (
        <>
          <Row label={t("Counted")} value={m(closed.counted)} />
          <Row strong label={t("Difference")} value={gapText(closed, currency)} tone={gapColor(closed)} />
          <Row label={t("Left in the drawer")} value={m(closed.leftIn)} />
          <Row label={t("Taken out to keep safe")} value={m(closed.counted - closed.leftIn)} />
        </>
      ) : null}
    </dl>
  );
}

/** What an owner should ask about. Empty for a normal day. */
export function CashWarnings({ count, currency }: { count: CashOpen | CashCount; currency: string }) {
  const m = (n: number) => money(currency, n);
  const notes: string[] = [];
  const opening = count.openingExpected == null ? 0 : Math.round((count.opening - count.openingExpected) * 100) / 100;
  if (opening) {
    notes.push(t(opening < 0 ? "Opened with {amount} less than was left last time." : "Opened with {amount} more than was left last time.", { amount: m(Math.abs(opening)) }));
  }
  if (count.voided) notes.push(t("Cash bills voided after they were paid: {n}, worth {amount}", { n: count.voidedBills ?? 0, amount: m(count.voided) }));
  const since = "changedSince" in count ? count.changedSince : 0;
  if (since) {
    notes.push(t(since < 0 ? "After the count, cash bills went down by {amount}. Look at the voided bills." : "After the count, cash bills worth {amount} arrived from a device that had no internet.", { amount: m(Math.abs(since)) }));
  }
  for (const before of count.earlier ?? []) {
    notes.push(t("Counted before: {amount} by {name}, {time}", { amount: m(before.counted), name: personName(before.by), time: timeText(before.at) }));
  }
  if (!notes.length) return null;
  return (
    <ul className="space-y-1 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
      {notes.map((note) => <li key={note}>{note}</li>)}
    </ul>
  );
}

export function MoveList({ moves, currency, onUndo }: { moves: CashMove[]; currency: string; onUndo?: (move: CashMove) => void }) {
  if (!moves.length) return null;
  return (
    <ul className="divide-y divide-border">
      {moves.map((move) => (
        <li key={move.id} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className={cn("block font-medium break-words", move.undoneBy !== null && "line-through opacity-60")}>{move.reason}</span>
            <span className="block text-sm text-muted-foreground">
              {personName(move.by)} · {timeText(move.at)}
              {move.undoneBy !== null ? ` · ${t("Taken back by {name}", { name: personName(move.undoneBy) })}` : ""}
            </span>
          </span>
          <span className={cn("shrink-0 font-semibold tabular-nums", move.undoneBy !== null && "line-through opacity-60")}>
            {move.kind === "in" ? "+" : "−"} {money(currency, move.amount)}
          </span>
          {onUndo && move.undoneBy === null ? (
            <button
              type="button"
              onClick={() => onUndo(move)}
              aria-label={`${t("Take back")}: ${move.reason}`}
              title={t("Take back")}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <Undo2 className="size-4" aria-hidden />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
