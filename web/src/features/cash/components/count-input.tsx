"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { PIECES, piecesTotal } from "@/features/cash/lib/cash";
import { money } from "@/features/pos/lib/pos";
import { Field } from "@/features/stock/components/fields";
import { t } from "@/lib/i18n/owner";

export type Counted = { text: string; pieces: Record<string, number> };
export const NOTHING: Counted = { text: "", pieces: {} };

/** One total, or note by note for whoever wants the adding up done. */
export function CountInput({ id, label, currency, value, onChange }: {
  id: string;
  label: string;
  currency: string;
  value: Counted;
  onChange: (value: Counted) => void;
}) {
  const [byPiece, setByPiece] = useState(false);

  function setPiece(piece: number, text: string) {
    const n = Math.min(Number(text.replace(/\D/g, "")) || 0, 99_999);
    const pieces: Record<string, number> = { ...value.pieces, [piece]: n };
    if (!n) delete pieces[piece];
    onChange({ pieces, text: Object.keys(pieces).length ? String(piecesTotal(pieces)) : "" });
  }

  return (
    <div className="space-y-3">
      <Field id={id} label={label}>
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder={currency}
          value={value.text}
          // A typed total no longer belongs to the notes below it.
          onChange={(e) => onChange({ text: e.target.value, pieces: {} })}
          className="h-14 text-2xl font-bold tabular-nums md:text-2xl"
        />
      </Field>
      <button
        type="button"
        aria-expanded={byPiece}
        onClick={() => setByPiece(!byPiece)}
        className="min-h-10 text-sm font-semibold text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        {byPiece ? t("Hide notes and coins") : t("Count notes and coins")}
      </button>
      {byPiece ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {PIECES.map((piece) => (
            <li key={piece} className="flex items-center gap-2 text-sm tabular-nums">
              <label htmlFor={`${id}-${piece}`} className="w-14 shrink-0 text-right font-semibold">{currency}{piece} ×</label>
              <Input
                id={`${id}-${piece}`}
                inputMode="numeric"
                autoComplete="off"
                value={value.pieces[piece] ?? ""}
                onChange={(e) => setPiece(piece, e.target.value)}
                className="w-20"
              />
              <span className="text-muted-foreground">{value.pieces[piece] ? money(currency, piece * value.pieces[piece]) : ""}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
