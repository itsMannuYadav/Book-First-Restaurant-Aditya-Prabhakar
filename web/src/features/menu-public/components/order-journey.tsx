"use client";

import { Check } from "lucide-react";
import type { OrderStatus } from "@/types";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";
import { PlateFace } from "@/features/menu-public/components/sad-dish";
import { cn } from "@/lib/utils";

const STEPS: Array<{ status: OrderStatus; label: UiStringKey }> = [
  { status: "pending", label: "stepSent" },
  { status: "confirmed", label: "stepCooking" },
  { status: "ready", label: "stepComing" },
  { status: "completed", label: "stepEnjoy" },
];

const CONFETTI = ["#f26522", "#22c55e", "#facc15", "#38bdf8", "#f472b6", "#a78bfa"];

function Steam({ x }: { x: number }) {
  return (
    <g fill="none" stroke="var(--menu-muted)" strokeWidth="3" strokeLinecap="round">
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="mm-steam"
          style={{ animationDelay: `${i * 0.45}s` }}
          d={`M${x + i * 14} 44q-5-6 0-12q5-6 0-12`}
        />
      ))}
    </g>
  );
}

/** What is happening to the food right now, as a small moving picture. */
export function OrderScene({ status }: { status: OrderStatus }) {
  if (status === "declined" || status === "cancelled") {
    return <PlateFace className="mx-auto size-24" />;
  }
  return (
    <svg viewBox="0 0 220 120" className="mx-auto h-32 w-full max-w-[260px]" aria-hidden>
      {status === "pending" ? (
        <>
          <path
            className="mm-dash"
            d="M20 92Q110 10 200 82"
            fill="none"
            stroke="var(--menu-border)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <g className="mm-plane">
            <path d="M84 62l54-22l-18 46l-12-16z" fill="var(--menu-accent)" />
            <path d="M138 40l-30 30l-24-8z" fill="var(--menu-text)" opacity="0.28" />
          </g>
        </>
      ) : status === "confirmed" ? (
        <>
          {[84, 100, 116].map((x, i) => (
            <path
              key={x}
              className="mm-flame"
              style={{ animationDelay: `${i * 0.12}s` }}
              d={`M${x} 114q-9-9 0-20q9 11 0 20z`}
              fill={i === 1 ? "#facc15" : "#f26522"}
            />
          ))}
          {[
            [82, "#ef4444"],
            [100, "#22c55e"],
            [118, "#facc15"],
          ].map(([x, fill], i) => (
            <rect
              key={x}
              className="mm-toss"
              style={{ animationDelay: `${i * 0.14}s` }}
              x={Number(x) - 6}
              y="60"
              width="12"
              height="12"
              rx="3"
              fill={String(fill)}
            />
          ))}
          <g className="mm-pan">
            <path d="M62 72h76q-3 20-20 20H82q-17 0-20-20z" fill="var(--menu-text)" />
            <rect x="134" y="72" width="56" height="9" rx="4.5" fill="var(--menu-accent)" />
          </g>
        </>
      ) : status === "ready" ? (
        <>
          <g stroke="var(--menu-border)" strokeWidth="4" strokeLinecap="round" className="mm-dash">
            <path d="M10 58h34M4 74h30M14 90h26" />
          </g>
          <Steam x={98} />
          <g className="mm-carry">
            <path d="M72 88a40 40 0 0 1 80 0z" fill="var(--menu-accent)" />
            <circle cx="112" cy="45" r="5" fill="var(--menu-accent)" />
            <path d="M82 82a30 30 0 0 1 16-22" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
            <rect x="60" y="90" width="104" height="8" rx="4" fill="var(--menu-text)" />
          </g>
        </>
      ) : (
        <>
          {CONFETTI.concat(CONFETTI).map((fill, i) => (
            <rect
              key={i}
              className="mm-confetti"
              style={{ animationDelay: `${(i % 5) * 0.32}s` }}
              x={14 + i * 17}
              y={8 + (i % 3) * 9}
              width="7"
              height="10"
              rx="2"
              fill={fill}
            />
          ))}
          <svg x="70" y="28" width="80" height="80" viewBox="0 0 64 64" overflow="visible">
            <PlateFace happy />
          </svg>
        </>
      )}
    </svg>
  );
}

/** The order's trip from phone to table: a scene and four steps. */
export function OrderJourney({ status, t }: { status: OrderStatus; t: Translate }) {
  const current = STEPS.findIndex((s) => s.status === status);
  return (
    <div>
      <div key={status} className="mm-pop">
        <OrderScene status={status} />
      </div>
      {current >= 0 ? (
        <ol className="mt-4 grid grid-cols-4">
          {STEPS.map((step, i) => {
            const done = i < current || status === "completed";
            return (
              <li
                key={step.status}
                aria-current={i === current ? "step" : undefined}
                className="relative flex flex-col items-center gap-1.5 text-center"
              >
                {i > 0 ? (
                  <span className="absolute top-3 right-1/2 h-1 w-full -translate-y-1/2 overflow-hidden rounded-full bg-[var(--menu-border-muted)]">
                    <span
                      className={cn(
                        "block h-full origin-left bg-[var(--menu-accent)] transition-transform duration-700",
                        i <= current ? "scale-x-100" : "scale-x-0",
                      )}
                    />
                  </span>
                ) : null}
                <span
                  className={cn(
                    "relative z-10 grid size-6 place-items-center rounded-full border-2 transition-colors duration-500",
                    i <= current
                      ? "border-[var(--menu-accent)] bg-[var(--menu-accent)] text-[var(--menu-page)]"
                      : "border-[var(--menu-border)] bg-[var(--menu-surface)]",
                    i === current && status !== "completed" && "ring-4 ring-[var(--menu-accent-glow)]",
                  )}
                >
                  {done ? <Check className="size-3.5" strokeWidth={3.5} aria-hidden /> : null}
                </span>
                <span
                  className={cn(
                    "px-0.5 text-[0.7rem] leading-tight",
                    i <= current ? "font-semibold text-[var(--menu-text)]" : "text-[var(--menu-muted)]",
                  )}
                >
                  {t(step.label)}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
