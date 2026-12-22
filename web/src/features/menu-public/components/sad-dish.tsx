"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/ui-strings";

/** How long the dish waits to be put back. */
const WAIT_MS = 6500;
const CHEER_MS = 1500;

/** A plate with a face: crying when it's put away, beaming when it returns. */
export function PlateFace({ happy = false, className }: { happy?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("overflow-visible", className)} aria-hidden>
      <g key={String(happy)} className={happy ? "mm-cheer" : "mm-sob"}>
        <circle cx="32" cy="32" r="27" fill="#fffaf2" stroke="#e6c9a6" strokeWidth="3" />
        <circle cx="32" cy="32" r="20" fill="#fff" stroke="#f0dcc2" strokeWidth="2" />
        <circle cx="19" cy="37" r="3.5" fill="#ffb59a" opacity="0.8" />
        <circle cx="45" cy="37" r="3.5" fill="#ffb59a" opacity="0.8" />
        <g fill="none" stroke="#2b1a10" strokeWidth="2.6" strokeLinecap="round">
          {happy ? (
            <>
              <path d="M20 30q4-6 8 0M36 30q4-6 8 0" />
              <path d="M23 37q9 11 18 0z" fill="#d9480f" />
            </>
          ) : (
            <>
              <path d="M19 24l8 3M45 24l-8 3" />
              <path d="M24 44q8-8 16 0" />
            </>
          )}
        </g>
        {happy ? null : (
          <g>
            <circle cx="24" cy="31" r="3" fill="#2b1a10" />
            <circle cx="40" cy="31" r="3" fill="#2b1a10" />
            <circle cx="25" cy="30" r="1" fill="#fff" />
            <circle cx="41" cy="30" r="1" fill="#fff" />
          </g>
        )}
      </g>
      {happy ? null : (
        <g fill="#4dabf7">
          <path className="mm-tear" d="M22 36q-4 6 0 8q4-2 0-8z" />
          <path className="mm-tear mm-tear-late" d="M42 36q-4 6 0 8q4-2 0-8z" />
        </g>
      )}
    </svg>
  );
}

/**
 * Shown when a dish leaves the basket: it cries, and one tap puts it back.
 * It never blocks anything and goes away by itself.
 */
export function SadDish({
  name,
  happy,
  onPutBack,
  onGone,
  t,
  className,
}: {
  /** The dish, or undefined when the whole basket was emptied. */
  name?: string;
  /** It has just been put back. */
  happy: boolean;
  onPutBack: () => void;
  onGone: () => void;
  t: Translate;
  className?: string;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onGone, happy ? CHEER_MS : WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [happy, onGone]);

  return (
    <div
      role="status"
      className={cn(
        "mm-drop-in fixed inset-x-0 top-[4.5rem] z-[95] mx-auto flex w-[calc(100%-32px)] max-w-[430px] items-center gap-3 rounded-2xl border border-[var(--menu-border)] bg-[var(--menu-surface)] p-3 pr-3.5 text-[var(--menu-text)] shadow-[0_18px_44px_rgba(0,0,0,0.4)]",
        className,
      )}
    >
      <PlateFace happy={happy} className="size-14 shrink-0" />
      <p className="min-w-0 flex-1 text-sm leading-snug font-medium">
        {happy ? t("dishHappy") : name ? t("dishSad", { name }) : t("dishesSad")}
      </p>
      {happy ? null : (
        <button
          type="button"
          onClick={onPutBack}
          className="min-h-11 shrink-0 rounded-full bg-[image:var(--menu-pill-active)] px-4 text-sm font-bold text-[var(--menu-pill-active-text)] shadow-md"
        >
          {t("putBack")}
        </button>
      )}
    </div>
  );
}
