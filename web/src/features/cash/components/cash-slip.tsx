import type { CashCount } from "@/features/cash/lib/cash";
import { cashLines } from "@/features/printing/lib/lines";
import type { Restaurant } from "@/types";

/** The same rows the thermal printer gets, for the browser's own printing. */
export function CashSlip({ count, restaurant }: { count: CashCount; restaurant: Pick<Restaurant, "name" | "currency"> }) {
  return (
    <article className="w-full space-y-0.5 bg-white font-mono text-[12px] leading-snug text-black">
      {cashLines(count, restaurant).map((line, i) =>
        "rule" in line ? (
          <hr key={i} className="my-2 border-dashed border-black" />
        ) : "left" in line ? (
          <p key={i} className={`flex justify-between gap-2 ${line.bold ? "font-bold" : ""} ${line.size === "big" ? "text-base" : ""}`}>
            <span className="min-w-0 break-words">{line.left}</span>
            <span className="shrink-0 tabular-nums">{line.right}</span>
          </p>
        ) : "text" in line && !("count" in line) ? (
          <p key={i} className={`whitespace-pre-wrap ${line.align === "center" ? "text-center" : ""} ${line.bold ? "font-bold" : ""} ${line.size === "big" ? "text-base" : line.size === "huge" ? "text-2xl" : ""}`}>{line.text}</p>
        ) : null,
      )}
    </article>
  );
}
