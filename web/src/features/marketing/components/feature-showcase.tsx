"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BellRing, Check, MessageCircle, Minus, Play, Plus, Star } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { MenuThemeId } from "@/types";
import { SITE_URL } from "@/constants/site";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { OrderScene } from "@/features/menu-public/components/order-journey";
import { FEATURES } from "@/features/marketing/content";
import { useOnScreen, useReducedMotion } from "@/features/marketing/hooks/use-stage";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { cn } from "@/lib/utils";

const NEXT_MS = 5000;

const chip = (on: boolean) =>
  cn(
    "min-h-10 rounded-full px-4 text-sm font-semibold transition-colors",
    on ? "bg-[#e6c875] text-[#14110e]" : "bg-white/[0.07] text-[#d9d0c0] hover:bg-white/[0.13]",
  );
const paper = "w-full max-w-[290px] rounded-2xl bg-[#fffaf2] p-4 text-[#2b1a10] shadow-[0_18px_40px_rgba(0,0,0,0.35)]";
const roundButton =
  "grid size-10 place-items-center rounded-full bg-[#2b1a10] text-white transition-transform active:scale-90";

function ThemeDemo() {
  const [theme, setTheme] = useState<MenuThemeId>("rustic");
  const themes: Array<[MenuThemeId, string]> = [
    ["dark", "Dark"],
    ["rustic", "Rustic"],
    ["minimal", "Minimal"],
    ["savan", "Savan"],
  ];
  return (
    <>
      <div
        data-menu-theme={theme}
        className="menu-shell w-full max-w-[290px] rounded-2xl border border-[var(--menu-border)] bg-[var(--menu-page)] p-4 text-[var(--menu-text)] transition-colors duration-500"
      >
        <p className="menu-heading text-center text-xl font-bold text-[var(--menu-accent)]">Your Restaurant</p>
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--menu-border-muted)] bg-[var(--menu-card)] p-2.5">
          <span className="text-3xl" aria-hidden>🍛</span>
          <span className="flex-1 text-sm font-semibold">Dal Makhani</span>
          <span className="menu-heading font-bold text-[var(--menu-accent)]">₹220</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {themes.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)} className={chip(theme === id)}>
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

function PriceDemo() {
  const [price, setPrice] = useState(180);
  const [soldOut, setSoldOut] = useState(false);
  return (
    <>
      <div className={paper}>
        <div className="flex items-center gap-3">
          <span className={cn("text-4xl transition", soldOut && "opacity-40 grayscale")} aria-hidden>☕</span>
          <span className="flex-1 font-semibold">Cappuccino</span>
          {soldOut ? (
            <span className="mm-pop rounded-full bg-[#fbe0da] px-2.5 py-1 text-xs font-bold text-[#a4260f]">Sold out</span>
          ) : (
            <span key={price} className="mm-pop text-xl font-bold tabular-nums">₹{price}</span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => setPrice((p) => Math.max(10, p - 10))} className={chip(false)}>− ₹10</button>
        <button type="button" onClick={() => setPrice((p) => p + 10)} className={chip(false)}>+ ₹10</button>
        <button type="button" aria-pressed={soldOut} onClick={() => setSoldOut((s) => !s)} className={chip(soldOut)}>Sold out</button>
      </div>
    </>
  );
}

const FILTER_DISHES = [
  { name: "Paneer Tikka", photo: "/demo/thumbs/paneer-tikka.webp", veg: true },
  { name: "Butter Chicken", photo: "/demo/thumbs/butter-chicken.webp", veg: false },
  { name: "Masala Dosa", photo: "/demo/thumbs/masala-dosa.webp", veg: true },
  { name: "Fish Curry", photo: "/demo/thumbs/fish-curry.webp", veg: false },
];

function VegDemo() {
  const [filter, setFilter] = useState<"All" | "Veg" | "Non-veg">("Veg");
  return (
    <>
      <ul className="grid w-full max-w-[290px] grid-cols-2 gap-2">
        {FILTER_DISHES.map((d) => {
          const on = filter === "All" || d.veg === (filter === "Veg");
          return (
            <li
              key={d.name}
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl bg-[#fffaf2] p-3 text-center text-xs font-semibold text-[#2b1a10] transition-all duration-300",
                !on && "scale-90 opacity-20",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- already a small thumbnail */}
              <img src={d.photo} alt="" width={72} height={72} loading="lazy" decoding="async" className="size-[4.5rem] rounded-xl object-cover" />
              <span className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-2 rounded-full", d.veg ? "bg-[#15803d]" : "bg-[#b91c1c]")} />
                {d.name}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-center gap-2">
        {(["All", "Veg", "Non-veg"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={chip(filter === f)}>
            {f}
          </button>
        ))}
      </div>
    </>
  );
}

const LANGUAGES = [
  { code: "en", label: "English", dish: "Paneer Tikka" },
  { code: "hi", label: "हिन्दी", dish: "पनीर टिक्का" },
  { code: "bn", label: "বাংলা", dish: "পনির টিক্কা" },
  { code: "ta", label: "தமிழ்", dish: "பன்னீர் டிக்கா" },
  { code: "te", label: "తెలుగు", dish: "పనీర్ టిక్కా" },
];

function LanguageDemo({ playing }: { playing: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % LANGUAGES.length), 1000);
    return () => window.clearInterval(timer);
  }, [playing]);
  const lang = LANGUAGES[index];
  return (
    <>
      <div className={cn(paper, "text-center")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already a small thumbnail */}
        <img src="/demo/thumbs/paneer-tikka.webp" alt="" width={80} height={80} loading="lazy" decoding="async" className="mx-auto size-20 rounded-2xl object-cover" />
        <p key={lang.code} lang={lang.code} className="mm-pop mt-1 text-2xl font-bold">{lang.dish}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {LANGUAGES.map((l, i) => (
          <button key={l.code} type="button" lang={l.code} aria-pressed={i === index} onClick={() => setIndex(i)} className={chip(i === index)}>
            {l.label}
          </button>
        ))}
      </div>
    </>
  );
}

function VideoDemo({ playing }: { playing: boolean }) {
  const [on, setOn] = useState(playing);
  return (
    <div className="relative aspect-video w-full max-w-[320px] overflow-hidden rounded-2xl bg-[#2a1a10]">
      <div
        data-menu-theme="dark"
        className="menu-shell grid h-full place-items-center bg-[radial-gradient(circle_at_50%_70%,#7a3a12,#1c100a)]"
      >
        {on ? <OrderScene status="confirmed" /> : <span className="text-7xl" aria-hidden>🍳</span>}
      </div>
      {on ? (
        <span aria-hidden className="absolute inset-x-3 bottom-3 h-1 overflow-hidden rounded-full bg-white/25">
          <span className="mm-progress block h-full bg-[#ff4b2b]" style={{ animationDuration: "8s" }} />
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => setOn((v) => !v)}
        aria-label={on ? "Stop the dish video" : "Play the dish video"}
        className="absolute inset-0 grid place-items-center"
      >
        {on ? null : (
          <span className="grid size-16 place-items-center rounded-full bg-white text-[#14110e] shadow-xl">
            <Play className="ml-1 size-7 fill-current" aria-hidden />
          </span>
        )}
      </button>
    </div>
  );
}

function ChatDemo({ playing }: { playing: boolean }) {
  const [sent, setSent] = useState(playing);
  const [stars, setStars] = useState(0);
  return (
    <div className="w-full max-w-[300px] space-y-3">
      <div className="min-h-[4.5rem] rounded-2xl bg-[#e5ddd3] p-3">
        {sent ? (
          <p className="mm-drop-in ml-auto w-fit max-w-[88%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-sm text-[#102a17]">
            Hi! I’m at Table 4 and have a question about your menu.
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => setSent((s) => !s)}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1fa855] text-sm font-bold text-white"
      >
        <MessageCircle className="size-4" aria-hidden />
        {sent ? "Clear the chat" : "Chat on WhatsApp"}
      </button>
      <div className="flex justify-center" role="group" aria-label="Try a review">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={n <= stars} onClick={() => setStars(n)} className="grid size-11 place-items-center">
            <Star
              key={String(n <= stars)}
              className={cn("size-7", n <= stars ? "mm-tick fill-[#facc15] text-[#facc15]" : "text-white/35")}
              style={{ animationDelay: `${n * 60}ms` }}
              aria-hidden
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function RingDemo() {
  const [accepted, setAccepted] = useState(false);
  return (
    <div className={paper}>
      <div className="flex items-center gap-3">
        <span className={cn("grid size-12 place-items-center rounded-full", accepted ? "bg-[#d8f3df] text-[#15803d]" : "bg-[#ffe2cf] text-[#c2410c]")}>
          {accepted ? (
            <Check className="mm-tick size-6" strokeWidth={3} aria-hidden />
          ) : (
            <BellRing className="mm-shake size-6" aria-hidden />
          )}
        </span>
        <div>
          <p className="text-lg leading-tight font-bold">Table 4</p>
          <p className="text-sm text-[#6e5444]">2 × Cappuccino, 1 × Margherita</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setAccepted((a) => !a);
          if (!accepted) menuSounds.cooking();
        }}
        className={cn(
          "mt-4 min-h-11 w-full rounded-full text-sm font-bold",
          accepted ? "bg-[#d8f3df] text-[#14532d]" : "bg-[#cf4308] text-white",
        )}
      >
        {accepted ? "Cooking. Ring again?" : "Accept order"}
      </button>
    </div>
  );
}

function BillDemo() {
  const [plates, setPlates] = useState(2);
  const food = plates * 220;
  const gst = food * 0.05;
  const rupees = (n: number) => `₹${n.toFixed(2)}`;
  return (
    <div className={cn(paper, "rounded-md")}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">Dal Makhani</span>
        <span className="flex items-center gap-2">
          <button type="button" aria-label="One less" onClick={() => setPlates((p) => Math.max(1, p - 1))} className={roundButton}>
            <Minus className="size-4" aria-hidden />
          </button>
          <span className="w-4 text-center font-bold tabular-nums">{plates}</span>
          <button type="button" aria-label="One more" onClick={() => setPlates((p) => Math.min(20, p + 1))} className={roundButton}>
            <Plus className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <dl className="mt-3 space-y-1 border-y border-dashed border-[#cdb79f] py-3 text-sm tabular-nums">
        <div className="flex justify-between"><dt>Food</dt><dd>{rupees(food)}</dd></div>
        <div className="flex justify-between"><dt>GST 5%</dt><dd>{rupees(gst)}</dd></div>
      </dl>
      <div className="mt-3 flex items-center justify-between">
        <div>
          <p className="text-xs text-[#6e5444]">Scan to pay (sample)</p>
          <p key={plates} className="mm-pop origin-left text-2xl font-bold tabular-nums">{rupees(food + gst)}</p>
        </div>
        <QRCodeSVG value={`Sample bill ${rupees(food + gst)}`} size={64} bgColor="transparent" fgColor="#2b1a10" />
      </div>
    </div>
  );
}

function QrDemo() {
  const colors = ["#14110e", "#a8380a", "#14532d", "#1e3a8a"];
  const [color, setColor] = useState(colors[1]);
  return (
    <>
      <div className={cn(paper, "max-w-[200px] text-center")}>
        <p className="text-sm font-bold" style={{ color }}>Scan for our menu</p>
        <div className="relative mx-auto mt-2 w-fit overflow-hidden">
          <QRCodeSVG value={`${SITE_URL}${ROUTES.publicMenu(DEMO_MENU_SLUG)}`} size={128} bgColor="#fffaf2" fgColor={color} />
          <span
            aria-hidden
            className="mm-scan absolute inset-x-0 top-0 h-1 rounded-full bg-[#f26522] shadow-[0_0_14px_4px_rgba(242,101,34,0.55)]"
            style={{ "--mm-scan": "124px" } as React.CSSProperties}
          />
        </div>
      </div>
      <div className="flex justify-center gap-1" role="group" aria-label="QR colour">
        {colors.map((c, i) => (
          <button key={c} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)} className="grid size-11 place-items-center">
            <span className={cn("size-7 rounded-full border-2", c === color ? "border-[#e6c875] ring-2 ring-[#e6c875]/40" : "border-white/40")} style={{ background: c }} />
          </button>
        ))}
      </div>
    </>
  );
}

/** One demo per entry of FEATURES, in the same order. */
const DEMOS: Array<(props: { playing: boolean }) => ReactNode> = [
  ThemeDemo,
  PriceDemo,
  VegDemo,
  LanguageDemo,
  VideoDemo,
  ChatDemo,
  RingDemo,
  BillDemo,
  QrDemo,
];

/**
 * Nine features in the space of one: pick a tile, play with it. It walks
 * through them by itself until the visitor takes over.
 */
export function FeatureShowcase() {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(false);
  const onScreen = useOnScreen(ref);
  const reduced = useReducedMotion();
  const playing = onScreen && !picked && !reduced;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % FEATURES.length), NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [playing, index]);

  const Demo = DEMOS[index];
  const feature = FEATURES[index];

  return (
    <div
      ref={ref}
      className="mt-10 grid gap-3 md:grid-cols-[0.85fr_1.15fr] md:gap-5"
      onPointerDown={() => setPicked(true)}
      onKeyDown={() => setPicked(true)}
    >
      <ul className="grid grid-cols-3 gap-2">
        {FEATURES.map(({ icon: Icon, short }, i) => {
          const on = i === index;
          return (
            <li key={short}>
              <button
                type="button"
                aria-pressed={on}
                aria-controls="feature-stage"
                onClick={() => setIndex(i)}
                className={cn(
                  "relative flex h-full min-h-20 w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl px-1 py-2.5 text-center text-[13px] leading-tight font-semibold transition-colors md:min-h-28 md:text-sm",
                  on ? "bg-[#e6c875] text-[#14110e]" : "bg-white/[0.05] text-[#d9d0c0] hover:bg-white/[0.11]",
                )}
              >
                <Icon key={String(on)} className={cn("size-6 md:size-7", on ? "mm-pop" : "text-[#e6c875]")} aria-hidden />
                {short}
                {on && playing ? (
                  <span
                    aria-hidden
                    className="mm-progress absolute inset-x-0 bottom-0 h-1 bg-[#14110e]/55"
                    style={{ animationDuration: `${NEXT_MS}ms` }}
                  />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <div
        id="feature-stage"
        className="flex flex-col rounded-3xl bg-[radial-gradient(circle_at_50%_35%,rgba(230,200,117,0.16),rgba(255,255,255,0.04)_70%)] p-5 sm:p-6"
      >
        <div key={index} className="mm-pop flex h-[290px] flex-col items-center justify-center gap-4">
          <Demo playing={playing} />
        </div>
        <div className="mt-4 min-h-[10.5rem] text-center md:min-h-[6.5rem]">
          <h3 className="text-xl font-semibold text-[#f4efe6]">{feature.title}</h3>
          <p className="mx-auto mt-1.5 max-w-md text-[15px] leading-relaxed text-[#b8af9f]">{feature.body}</p>
        </div>
      </div>
    </div>
  );
}
