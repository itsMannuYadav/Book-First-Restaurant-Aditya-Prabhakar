"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Minus, X } from "lucide-react";
import { BRAND } from "@/constants/brand";
import { COMPARISON, type ComparisonValue } from "@/features/marketing/content";
import { useOnScreen, useReducedMotion } from "@/features/marketing/hooks/use-stage";
import { cn } from "@/lib/utils";

const ROW_MS = 2400;
const DEAL_MS = 220;
const ROWS = COMPARISON.rows;
const OURS = COMPARISON.columns.length - 1;

function Mark({ value, ours, lively }: { value: ComparisonValue; ours: boolean; lively: boolean }) {
  if (value === true) {
    return (
      <span
        className={cn(
          "mx-auto grid size-7 place-items-center rounded-full",
          ours ? "bg-[#e6c875] text-[#14110e]" : "bg-white/10 text-[#d9d0c0]",
          lively && "mm-tick",
        )}
      >
        <Check className="size-4" strokeWidth={3.5} aria-hidden />
        <span className="sr-only">Yes</span>
      </span>
    );
  }
  const Icon = value === "partial" ? Minus : X;
  return (
    <span className={cn("mx-auto grid size-7 place-items-center", value === "partial" ? "text-[#d6a04a]" : "text-[#e0704f]")}>
      <Icon className={cn("size-5", lively && "mm-tick")} strokeWidth={2.5} aria-hidden />
      <span className="sr-only">{value === "partial" ? "Partly" : "No"}</span>
    </span>
  );
}

/**
 * The table deals itself row by row, keeps score, then keeps walking down the
 * rows explaining each one. Tapping a row stops there.
 */
export function ComparisonTable() {
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(ref, 0.25);
  const reduced = useReducedMotion();
  /** Rows dealt so far; all of them until it is first seen (and without motion). */
  const [dealt, setDealt] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState(false);

  const moving = onScreen && !reduced;
  const dealing = dealt === null || dealt < ROWS.length;

  useEffect(() => {
    if (!moving) return;
    if (dealing) {
      const timer = window.setTimeout(() => setDealt((n) => (n ?? 0) + 1), DEAL_MS);
      return () => window.clearTimeout(timer);
    }
    if (picked) return;
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % ROWS.length), ROW_MS);
    return () => window.clearTimeout(timer);
  }, [moving, dealing, dealt, picked, active]);

  const visible = !moving && dealt === null ? ROWS.length : (dealt ?? 0);
  const score = (col: number) => ROWS.slice(0, visible).filter((r) => r.values[col] === true).length;

  return (
    <div ref={ref} className="mt-10 overflow-hidden rounded-3xl border border-white/[0.1] bg-white/[0.03]">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">Printed menu versus PDF menu versus {BRAND.name}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[37%] sm:w-[40%]">
              <span className="sr-only">Feature</span>
            </th>
            {COMPARISON.columns.map((col, i) => (
              <th
                key={col}
                scope="col"
                className={cn(
                  "px-1 pt-4 pb-3 text-center align-bottom text-[13px] leading-tight font-semibold sm:text-sm",
                  i === OURS ? "bg-[#e6c875]/[0.14] text-[#e6c875]" : "text-[#d9d0c0]",
                )}
              >
                {col}
                <span
                  key={score(i)}
                  className={cn("mm-pop mt-1 block tabular-nums", i === OURS ? "text-3xl font-bold" : "text-xl")}
                >
                  {score(i)}
                  <span className="text-xs font-normal opacity-80">/{ROWS.length}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row, r) => {
            const on = r === active && !dealing;
            return (
              <tr
                key={row.label}
                onClick={() => {
                  setPicked(true);
                  setActive(r);
                }}
                className={cn(
                  "cursor-pointer border-t border-white/[0.06] transition-[background-color,opacity,transform] duration-300",
                  on ? "bg-[#e6c875]/[0.13]" : "hover:bg-white/[0.05]",
                  r >= visible && "translate-x-6 opacity-0",
                )}
              >
                <th scope="row" className="p-0 text-left font-normal">
                  <button
                    type="button"
                    aria-pressed={on}
                    className={cn(
                      "relative min-h-12 w-full py-2 pr-1 pl-4 text-left text-[13px] leading-tight sm:pl-5 sm:text-sm",
                      on ? "font-semibold text-[#f4efe6]" : "text-[#d9d0c0]",
                    )}
                  >
                    {on ? <span aria-hidden className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-[#e6c875]" /> : null}
                    {row.label}
                  </button>
                </th>
                {row.values.map((value, i) => (
                  <td key={i} className={cn("px-1 text-center", i === OURS && "bg-[#e6c875]/[0.1]")}>
                    <Mark key={`${on}-${r < visible}`} value={value} ours={i === OURS} lively={moving && (on || dealing)} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p
        className="grid min-h-[5.25rem] place-items-center border-t border-white/[0.1] bg-[#e6c875]/[0.07] px-5 py-3 text-center text-[15px] leading-snug text-[#f4efe6]"
      >
        <span key={active} className="mm-pop">{ROWS[active].why}</span>
      </p>
    </div>
  );
}
