"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { SITE_URL } from "@/constants/site";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { STEPS } from "@/features/marketing/content";
import { saveDraftName } from "@/features/marketing/lib/draft-name";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { cn } from "@/lib/utils";

const DISHES = [
  { name: "Masala Chai", price: 40, emoji: "☕" },
  { name: "Paneer Tikka", price: 260, emoji: "🍢" },
  { name: "Veg Biryani", price: 240, emoji: "🍚" },
  { name: "Gulab Jamun", price: 90, emoji: "🍮" },
];

/** The three steps, done right here: name it, fill it, see it on a table. */
export function HowItWorksDemo() {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const done = [name.trim().length > 1, picked.length > 0, name.trim().length > 1 && picked.length > 0];
  const current = done.indexOf(false);
  const shownName = name.trim() || "Your restaurant";

  function toggle(dish: string) {
    const removing = picked.includes(dish);
    setPicked(removing ? picked.filter((d) => d !== dish) : [...picked, dish]);
    if (removing) menuSounds.remove();
    else menuSounds.add(picked.length + 1);
  }

  const bodies = [
    <div key="name" className="flex flex-1 flex-col justify-center">
      <label htmlFor="try-name" className="text-sm font-semibold text-[#f4efe6]">
        Your restaurant’s name
      </label>
      <input
        id="try-name"
        value={name}
        maxLength={40}
        autoComplete="organization"
        placeholder="Type it here"
        onChange={(e) => {
          setName(e.target.value);
          saveDraftName(e.target.value);
        }}
        className="mt-2 h-12 w-full rounded-xl border-2 border-[#e6c875]/60 bg-[#fff6e3] px-4 text-base font-semibold text-[#14110e] outline-none placeholder:font-normal placeholder:text-[#7d6a4c] focus:border-[#f26522] focus:bg-white"
      />
    </div>,
    <ul key="dishes" className="grid flex-1 grid-cols-2 content-center gap-2">
      {DISHES.map((dish) => {
        const on = picked.includes(dish.name);
        return (
          <li key={dish.name}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => toggle(dish.name)}
              className={cn(
                "relative flex h-full w-full flex-col items-center rounded-2xl px-1 py-2.5 text-center text-[13px] leading-tight font-semibold transition-all active:scale-95",
                on ? "bg-[#e6c875] text-[#14110e]" : "bg-white/[0.07] text-[#d9d0c0] hover:bg-white/[0.13]",
              )}
            >
              <span key={String(on)} className={cn("text-2xl", on && "mm-pop")} aria-hidden>{dish.emoji}</span>
              {dish.name}
              {on ? <Check className="mm-tick absolute top-2 right-2 size-4" strokeWidth={3.5} aria-hidden /> : null}
            </button>
          </li>
        );
      })}
    </ul>,
    <div key="qr" className="flex flex-1 items-center justify-center">
      <div
        key={String(done[2])}
        className={cn(
          "w-[178px] rounded-t-xl rounded-b-md border-b-8 border-[#d9b98d] bg-[#fffaf2] p-3 text-center text-[#2b1a10] shadow-[0_18px_36px_rgba(0,0,0,0.4)]",
          done[2] && "mm-drop-in",
        )}
      >
        <p className="truncate text-sm font-bold text-[#a8380a]">{shownName}</p>
        <div className="relative mx-auto mt-1.5 w-fit overflow-hidden">
          <QRCodeSVG value={`${SITE_URL}${ROUTES.publicMenu(DEMO_MENU_SLUG)}`} size={92} bgColor="#fffaf2" fgColor="#2b1a10" />
          <span
            aria-hidden
            className="mm-scan absolute inset-x-0 top-0 h-1 rounded-full bg-[#f26522]"
            style={{ "--mm-scan": "88px" } as React.CSSProperties}
          />
        </div>
        <p className="mt-1.5 text-xs">
          {picked.length === 0
            ? "Scan for the menu"
            : `${picked.length} ${picked.length === 1 ? "dish" : "dishes"} on the menu`}
        </p>
      </div>
    </div>,
  ];

  return (
    <>
      <ol className="mt-10 grid gap-3 md:grid-cols-3 md:gap-4">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className={cn(
              "flex flex-col rounded-3xl border-2 p-5 transition-colors duration-500",
              i === current ? "border-[#e6c875]/70 bg-[#e6c875]/[0.08]" : "border-transparent bg-white/[0.04]",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                key={String(done[i])}
                className={cn(
                  "mm-pop grid size-10 shrink-0 place-items-center rounded-full text-lg font-bold",
                  done[i] ? "bg-[#22a052] text-white" : "bg-[#e6c875] text-[#14110e]",
                )}
              >
                {done[i] ? <Check className="size-5" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <h3 className="text-lg leading-tight font-semibold text-[#f4efe6]">{step.title}</h3>
            </div>
            <div className="mt-4 flex min-h-[190px] flex-col">{bodies[i]}</div>
            <p className="mt-4 text-sm leading-relaxed text-[#b8af9f]">{step.body}</p>
          </li>
        ))}
      </ol>
      {done[2] ? (
        <p className="mm-drop-in mt-6 text-center">
          <Link
            href={ROUTES.signup}
            className="inline-flex min-h-12 items-center rounded-full bg-[#e6c875] px-6 text-base font-bold text-[#14110e] hover:bg-[#f0d78a]"
          >
            Make {shownName} real, free
          </Link>
        </p>
      ) : null}
    </>
  );
}
