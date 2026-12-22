"use client";

import Link from "next/link";
import { useRef } from "react";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";

const FOOD = [
  { emoji: "🍕", className: "top-5 left-[5%]", delay: "0s" },
  { emoji: "☕", className: "bottom-6 left-[11%] hidden sm:block", delay: "-1.6s" },
  { emoji: "🍛", className: "top-8 right-[6%]", delay: "-3s" },
  { emoji: "🍰", className: "right-[12%] bottom-7 hidden sm:block", delay: "-4.4s" },
];

/** The closing offer: the button sends out a signal, like the logo does. */
export function FinalCta() {
  const cardRef = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={cardRef}
      onPointerMove={(e) => {
        const card = cardRef.current;
        if (!card) return;
        const box = card.getBoundingClientRect();
        card.style.setProperty("--x", `${e.clientX - box.left}px`);
        card.style.setProperty("--y", `${e.clientY - box.top}px`);
      }}
      className="relative overflow-hidden rounded-[2rem] border border-[#e6c875]/25 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.24),transparent_65%)] px-6 py-16 text-center sm:px-12"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: "radial-gradient(260px circle at var(--x, 50%) var(--y, 78%), rgba(242,101,34,0.26), transparent)",
        }}
      />
      {FOOD.map((f) => (
        <span
          key={f.emoji}
          aria-hidden
          className={cn("mm-drift pointer-events-none absolute text-4xl sm:text-5xl", f.className)}
          style={{ animationDelay: f.delay }}
        >
          {f.emoji}
        </span>
      ))}

      <h2 className="relative mx-auto mt-6 max-w-2xl font-[family-name:var(--font-serif-display)] text-3xl leading-tight font-bold text-[#f4efe6] sm:mt-0 sm:text-4xl">
        Your next guest could be reading your new menu tonight.
      </h2>
      <p className="relative mx-auto mt-4 max-w-lg text-[#b8af9f]">
        The QR menu is free forever. No credit card, no app for your guests.
      </p>
      <div className="relative mt-10 flex flex-col items-center gap-6">
        <span className="mm-call relative inline-block">
          {[0, 0.9, 1.8].map((delay) => (
            <span
              key={delay}
              aria-hidden
              className="mm-ring absolute inset-0 rounded-full border-2 border-[#e6c875]"
              style={{ animationDelay: `${delay}s` }}
            />
          ))}
          <Link
            href={ROUTES.signup}
            className="relative inline-flex min-h-14 items-center rounded-full bg-[#e6c875] px-8 text-lg font-bold text-[#14110e] shadow-[0_14px_40px_rgba(230,200,117,0.35)] hover:bg-[#f0d78a] focus-visible:ring-4 focus-visible:ring-[#e6c875]/50 focus-visible:outline-none"
          >
            Create your menu free
          </Link>
        </span>
        <Link
          href={ROUTES.publicMenu(DEMO_MENU_SLUG)}
          className="inline-flex min-h-11 items-center px-3 font-medium text-[#f4efe6] underline decoration-[#e6c875]/60 underline-offset-4 hover:decoration-[#e6c875]"
        >
          Or order from the sample menu first
        </Link>
      </div>
    </div>
  );
}
