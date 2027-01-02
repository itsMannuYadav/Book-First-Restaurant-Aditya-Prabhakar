"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkle } from "lucide-react";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

/** A seal with 18 points. */
const SEAL = `polygon(${Array.from({ length: 36 }, (_, i) => {
  const angle = (i * Math.PI) / 18;
  const reach = i % 2 ? 44 : 50;
  return `${(50 + reach * Math.cos(angle)).toFixed(1)}% ${(50 + reach * Math.sin(angle)).toFixed(1)}%`;
}).join(",")})`;

const SPARKLES = ["-top-1.5 -right-0.5 size-5", "-bottom-1 -left-1 size-4", "top-1 -left-2 size-3"];

/** Rolls from the old number to the new one when the basket changes. */
function useRolling(value: number): number {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value) return;
    const length = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const done = length ? Math.min(1, Math.max(0, (now - start) / length)) : 1;
      setShown(Math.round(from + (value - from) * done));
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** "33% OFF" on a seal that shines and twinkles. */
export function DiscountBadge({ percent, className }: { percent: number; className?: string }) {
  const shown = useRolling(percent);
  return (
    <span className={cn("mm-seal relative block size-20 shrink-0", className)}>
      <span className="sr-only">{t("{pct}% off", { pct: percent })}</span>
      <span aria-hidden className="mm-shine absolute inset-0 grid place-content-center overflow-hidden bg-primary text-center leading-none font-bold text-white" style={{ clipPath: SEAL }}>
        <span className="text-[1.375rem] tabular-nums">{shown}%</span>
        <span className="mt-0.5 text-xs">{t("OFF")}</span>
      </span>
      {SPARKLES.map((place, i) => (
        <Sparkle key={place} aria-hidden className={cn("mm-twinkle absolute fill-amber-400 text-amber-500", place)} style={{ animationDelay: `${i * 0.55}s` }} />
      ))}
    </span>
  );
}
