"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Moon, Plus, Search, Sun, X } from "lucide-react";
import type { MenuThemeId, OrderStatus } from "@/types";
import { PlateFace } from "@/features/menu-public/components/sad-dish";
import { OrderJourney } from "@/features/menu-public/components/order-journey";
import { useOnScreen, useReducedMotion } from "@/features/marketing/hooks/use-stage";
import type { HeroDish } from "@/features/marketing/lib/hero-menu";
import type { Translate, UiStringKey } from "@/lib/i18n/ui-strings";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { cn } from "@/lib/utils";

const THEMES: Array<{ id: MenuThemeId; label: string; swatch: string }> = [
  { id: "dark", label: "Dark", swatch: "linear-gradient(135deg,#0b0b0d 50%,#d4af37 50%)" },
  { id: "rustic", label: "Rustic", swatch: "linear-gradient(135deg,#f5ede0 50%,#a64b2a 50%)" },
  { id: "minimal", label: "Minimal", swatch: "linear-gradient(135deg,#fff 50%,#2563eb 50%)" },
  { id: "savan", label: "Savan", swatch: "linear-gradient(135deg,#eef6ee 50%,#2f7d4f 50%)" },
];

const LIGHT = new Set<MenuThemeId>(["rustic", "minimal"]);

const FILTERS = ["All", "Veg", "Non-veg"] as const;

/** The visitor has the phone to themselves until they leave it this long. */
const IDLE_MS = 8000;

/** How long the order spends on each step before the next. */
const ORDER_STEPS: Partial<Record<OrderStatus, { ms: number; next: OrderStatus | null }>> = {
  pending: { ms: 2200, next: "confirmed" },
  confirmed: { ms: 3000, next: "ready" },
  ready: { ms: 2600, next: "completed" },
  completed: { ms: 3200, next: null },
};

const ORDER_WORDS: Partial<Record<UiStringKey, string>> = {
  stepSent: "Sent",
  stepCooking: "Cooking",
  stepComing: "On its way",
  stepEnjoy: "Enjoy!",
};
const orderWord: Translate = (key) => ORDER_WORDS[key] ?? "";

const ORDER_TITLE: Partial<Record<OrderStatus, string>> = {
  pending: "Order sent to the kitchen",
  confirmed: "Your food is cooking",
  ready: "It’s coming to your table",
  completed: "Enjoy your meal!",
};

type Basket = Record<string, number>;

/**
 * A working copy of the guest menu. A hand shows how it's used; the moment a
 * visitor touches it, the hand steps aside and everything really works.
 */
export function LandingMenuPreview({
  name,
  rating,
  logoUrl,
  dishes,
}: {
  name: string;
  logoUrl: string;
  rating: string;
  dishes: HeroDish[];
}) {
  const [theme, setTheme] = useState<MenuThemeId>("dark");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  /** What the visitor is searching for; null while search is closed. */
  const [query, setQuery] = useState<string | null>(null);
  /** Counts light / dark switches, to replay their effect. */
  const [sweep, setSweep] = useState(0);
  const [basket, setBasket] = useState<Basket>({});
  const [order, setOrder] = useState<OrderStatus | null>(null);
  const [sad, setSad] = useState<{ id: string; back: boolean } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const [tap, setTap] = useState(0);
  const [touched, setTouched] = useState(false);
  const idleTimer = useRef(0);
  /** Only a visitor's own taps make a sound; the hand is silent. */
  const audible = useRef(false);

  const onScreen = useOnScreen(rootRef);
  const reduced = useReducedMotion();
  const autoplay = onScreen && !touched && !reduced;

  const count = Object.values(basket).reduce((a, b) => a + b, 0);
  const total = dishes.reduce((sum, d) => sum + d.price * (basket[d.id] ?? 0), 0);
  const isLight = LIGHT.has(theme);
  const shown = useMemo(() => {
    const words = query?.trim().toLowerCase();
    if (words) return dishes.filter((d) => `${d.name} ${d.description} ${d.words}`.toLowerCase().includes(words));
    return dishes.filter((d) => filter === "All" || d.veg === (filter === "Veg"));
  }, [dishes, filter, query]);

  const add = useCallback((id: string) => {
    setBasket((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    setSad(null);
  }, []);
  const remove = useCallback((id: string) => {
    setBasket((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) - 1) }));
    setSad({ id, back: false });
  }, []);
  const putBack = useCallback((id: string) => {
    setBasket((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    setSad({ id, back: true });
  }, []);

  function takeOver() {
    audible.current = true;
    setTouched(true);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      audible.current = false;
      setTouched(false);
    }, IDLE_MS);
  }
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  // The order moves along by itself, whoever placed it.
  useEffect(() => {
    if (!order) return;
    if (audible.current) {
      if (order === "confirmed") menuSounds.cooking();
      if (order === "ready") menuSounds.ready();
      if (order === "completed") menuSounds.enjoy();
    }
    const step = ORDER_STEPS[order];
    if (!step) return;
    const timer = window.setTimeout(() => {
      setOrder(step.next);
      if (!step.next) setBasket({});
    }, step.ms);
    return () => window.clearTimeout(timer);
  }, [order]);

  useEffect(() => {
    if (!sad) return;
    const timer = window.setTimeout(() => setSad(null), sad.back ? 2100 : 5000);
    return () => window.clearTimeout(timer);
  }, [sad]);

  // The hand.
  useEffect(() => {
    if (!autoplay) return;
    let alive = true;
    let timer = 0;
    // When stopped, the pending wait simply never finishes.
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timer = window.setTimeout(() => alive && resolve(), ms);
      });

    async function press(target: string, act: () => void) {
      const root = rootRef.current;
      const hand = handRef.current;
      const el = root?.querySelector(`[data-hand="${target}"]`);
      if (!root || !hand || !el) return;
      const r = root.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      hand.style.transform = `translate(${b.left - r.left + b.width / 2}px, ${b.top - r.top + b.height / 2}px)`;
      await wait(850);
      setTap((n) => n + 1);
      await wait(160);
      act();
      await wait(750);
    }
    async function scrollTo(top: number) {
      scrollerRef.current?.scrollTo({ top, behavior: "smooth" });
      await wait(900);
    }

    async function show() {
      await wait(900);
      setOrder(null);
      setBasket({});
      setSad(null);
      setFilter("All");
      setQuery(null);
      while (alive) {
        await scrollTo(0);
        await press("add-c1", () => add("c1"));
        await scrollTo(400);
        await press("add-m4", () => add("m4"));
        await wait(500);
        await press("less-m4", () => remove("m4"));
        await wait(1500);
        await press("put-back", () => putBack("m4"));
        await wait(700);
        await press("theme-rustic", () => setTheme("rustic"));
        await press("theme-minimal", () => setTheme("minimal"));
        await press("theme-dark", () => setTheme("dark"));
        await press("order", () => setOrder("pending"));
        await wait(11600);
      }
    }
    void show();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [autoplay, add, remove, putBack]);

  const sadDish = sad ? dishes.find((d) => d.id === sad.id) : undefined;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Try the guest menu"
      className="relative mx-auto w-full max-w-[330px] select-none"
      onPointerDown={takeOver}
      onWheel={takeOver}
      onTouchMove={takeOver}
      onKeyDown={takeOver}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-10 rounded-full bg-[radial-gradient(circle,rgba(230,200,117,0.22),transparent_65%)]"
      />

      <div className="relative rounded-[2.9rem] border border-white/15 bg-[#050505] p-2.5 shadow-[0_40px_90px_rgba(0,0,0,0.6),inset_0_0_0_1.5px_rgba(255,255,255,0.09)]">
        <span aria-hidden className="absolute top-28 -left-[3px] h-12 w-[3px] rounded-l bg-white/20" />
        <span aria-hidden className="absolute top-32 -right-[3px] h-16 w-[3px] rounded-r bg-white/20" />

        <div
          data-menu-theme={theme}
          className="menu-shell relative flex h-[540px] flex-col overflow-clip rounded-[2.3rem] bg-[var(--menu-page)] text-[var(--menu-text)] transition-colors duration-500"
        >
          <div aria-hidden className="relative z-10 flex h-9 shrink-0 items-center justify-between px-6 pt-1 text-[11px] font-semibold">
            <span>8:30</span>
            <span className="absolute left-1/2 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
            <span>5G</span>
          </div>

          <div
            ref={scrollerRef}
            tabIndex={0}
            role="region"
            aria-label="Sample dishes"
            className="flex-1 overflow-y-auto pb-20 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="px-4 pt-3 pb-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static file */}
              <img
                src={logoUrl}
                alt=""
                width={64}
                height={64}
                className="mx-auto size-16 rounded-full border-2 border-[var(--menu-border)] shadow-[0_6px_18px_rgba(0,0,0,0.3)]"
              />
              <p className="menu-heading mt-2 bg-[image:var(--menu-gold-gradient)] bg-clip-text text-xl leading-tight font-bold text-transparent">
                {name}
              </p>
              <p className="mt-1.5 text-[11px] text-[var(--menu-muted)]">{rating}</p>
            </div>

            <div className="sticky top-0 z-10 flex items-center gap-1.5 border-y border-[var(--menu-border-muted)] bg-[var(--menu-page)] px-3 py-1.5">
              {query !== null ? (
                <form
                  role="search"
                  className="mm-fade-in flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-[var(--menu-pill)] pr-0 pl-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    (document.activeElement as HTMLElement | null)?.blur();
                  }}
                >
                  <Search className="size-4 shrink-0 text-[var(--menu-muted)]" aria-hidden />
                  <input
                    autoFocus
                    type="text"
                    enterKeyHint="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setQuery(null);
                    }}
                    placeholder="Try “pizza”"
                    aria-label="Search the sample dishes"
                    className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[var(--menu-muted)]"
                  />
                  <button
                    type="button"
                    data-touch="close"
                    aria-label="Close search"
                    onClick={() => setQuery(null)}
                    className="grid size-9 shrink-0 place-items-center rounded-full"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </form>
              ) : null}
              {query !== null ? null : FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "h-9 rounded-full px-3 text-xs font-semibold",
                    filter === f
                      ? "bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)]"
                      : "bg-[var(--menu-pill)] text-[var(--menu-muted)]",
                  )}
                >
                  {f}
                </button>
              ))}
              <span className="ml-auto flex shrink-0 text-[var(--menu-text)]">
                {query === null ? (
                  <button
                    type="button"
                    data-touch="open"
                    aria-label="Search the sample dishes"
                    onClick={() => {
                      setQuery("");
                      setFilter("All");
                    }}
                    className="grid size-9 place-items-center rounded-full hover:bg-[var(--menu-pill)]"
                  >
                    <Search className="size-4" aria-hidden />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={isLight ? "Switch to dark" : "Switch to light"}
                  onClick={() => {
                    setTheme(isLight ? "dark" : "minimal");
                    setSweep((n) => n + 1);
                  }}
                  className="grid size-9 place-items-center rounded-full hover:bg-[var(--menu-pill)]"
                >
                  {isLight ? (
                    <Moon key="moon" className="mm-turn-in size-4" aria-hidden />
                  ) : (
                    <Sun key="sun" className="mm-turn-in size-4" aria-hidden />
                  )}
                </button>
              </span>
            </div>

            <ul className="space-y-2.5 px-3 pt-3">
              {shown.map((dish) => {
                const qty = basket[dish.id] ?? 0;
                return (
                  <li
                    key={dish.id}
                    className="flex gap-3 rounded-2xl border border-[var(--menu-border-muted)] bg-[var(--menu-card)] p-2.5 shadow-[var(--menu-card-shadow)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- already a small thumbnail */}
                    <img
                      src={dish.photo}
                      alt=""
                      width={68}
                      height={68}
                      decoding="async"
                      className="size-[4.25rem] shrink-0 rounded-xl bg-[var(--menu-pill)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-start gap-1.5 text-[13px] leading-tight font-semibold">
                        <span
                          aria-label={dish.veg ? "Veg" : "Non-veg"}
                          role="img"
                          className="mt-0.5 grid size-3 shrink-0 place-items-center rounded-[3px] border-[1.5px]"
                          style={{ borderColor: dish.veg ? "var(--menu-veg)" : "var(--menu-nonveg)" }}
                        >
                          <span
                            className="size-1.5 rounded-full"
                            style={{ background: dish.veg ? "var(--menu-veg)" : "var(--menu-nonveg)" }}
                          />
                        </span>
                        {dish.name}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[11px] text-[var(--menu-muted)]">
                        {dish.description}
                      </p>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="menu-heading text-[15px] font-bold text-[var(--menu-accent)]">
                          ₹{dish.price}
                        </span>
                        {qty > 0 ? (
                          <span className="flex items-center rounded-full bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)]">
                            <button
                              type="button"
                              data-hand={`less-${dish.id}`}
                              aria-label={`Remove one ${dish.name}`}
                              onClick={() => {
                                remove(dish.id);
                                menuSounds.remove();
                              }}
                              className="grid size-9 place-items-center rounded-full active:scale-90"
                            >
                              <Minus className="size-3.5" strokeWidth={3} aria-hidden />
                            </button>
                            <span key={qty} className="mm-pop min-w-4 text-center text-[13px] font-bold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Add one ${dish.name}`}
                              onClick={() => {
                                add(dish.id);
                                menuSounds.add(count + 1);
                              }}
                              className="grid size-9 place-items-center rounded-full active:scale-90"
                            >
                              <Plus className="size-3.5" strokeWidth={3} aria-hidden />
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-hand={`add-${dish.id}`}
                            aria-label={`Add ${dish.name}`}
                            onClick={() => {
                              add(dish.id);
                              menuSounds.add(count + 1);
                            }}
                            className="h-9 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 text-xs font-bold text-[var(--menu-accent)] active:scale-90"
                          >
                            + Add
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            {shown.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-[var(--menu-muted)]">
                No dish like that here. Try “coffee” or “pizza”.
              </p>
            ) : null}
          </div>

          {sweep > 0 ? (
            <span
              key={sweep}
              aria-hidden
              className="mm-sweep pointer-events-none absolute -top-[600px] -right-[600px] z-10 size-[1300px] rounded-full bg-[radial-gradient(circle,var(--menu-accent),transparent_70%)]"
            />
          ) : null}

          {sad && sadDish ? (
            <div className="mm-drop-in absolute inset-x-2.5 top-11 z-20 flex items-center gap-2 rounded-2xl border border-[var(--menu-border)] bg-[var(--menu-surface)] p-2 shadow-[0_14px_30px_rgba(0,0,0,0.4)]">
              <PlateFace happy={sad.back} className="size-11 shrink-0" />
              <p className="min-w-0 flex-1 text-[11.5px] leading-snug font-medium">
                {sad.back ? "Yay! Back where it belongs" : `${sadDish.name} is crying…`}
              </p>
              {sad.back ? null : (
                <button
                  type="button"
                  data-hand="put-back"
                  onClick={() => {
                    putBack(sad.id);
                    menuSounds.restore();
                  }}
                  className="h-9 shrink-0 rounded-full bg-[image:var(--menu-pill-active)] px-3 text-[11.5px] font-bold text-[var(--menu-pill-active-text)]"
                >
                  Put it back
                </button>
              )}
            </div>
          ) : null}

          <div
            className={cn(
              "absolute inset-x-2.5 bottom-3 z-10 transition-transform duration-300",
              count === 0 && "pointer-events-none translate-y-24",
            )}
            inert={count === 0}
          >
            <button
              type="button"
              data-hand="order"
              onClick={() => {
                setOrder("pending");
                setSad(null);
                menuSounds.sent();
              }}
              className="flex h-14 w-full items-center justify-between rounded-2xl bg-[image:var(--menu-pill-active)] px-4 text-[var(--menu-pill-active-text)] shadow-[0_12px_30px_rgba(0,0,0,0.45)]"
            >
              <span key={count} className="mm-pop text-left text-xs leading-tight font-semibold">
                {count} {count === 1 ? "dish" : "dishes"}
                <span className="block text-base font-bold">₹{total}</span>
              </span>
              <span className="text-sm font-bold">Order now</span>
            </button>
          </div>

          {order ? (
            <div className="absolute inset-0 z-30 flex items-end bg-black/50">
              <div className="mm-sheet-up w-full rounded-t-3xl bg-[var(--menu-surface)] px-3 pt-6 pb-8">
                <OrderJourney status={order} t={orderWord} />
                <p className="menu-heading mt-6 text-center text-lg font-bold">{ORDER_TITLE[order]}</p>
                <p className="mt-1 text-center text-xs text-[var(--menu-muted)]">Table 4</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative mt-5 flex justify-center gap-2" role="group" aria-label="Menu theme">
        {THEMES.map((option) => (
          <button
            key={option.id}
            type="button"
            data-hand={`theme-${option.id}`}
            aria-pressed={theme === option.id}
            onClick={() => setTheme(option.id)}
            className={cn(
              "flex min-h-11 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium transition-colors",
              theme === option.id ? "bg-white/10 text-[#f4efe6]" : "text-[#9d9486] hover:text-[#f4efe6]",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-6 rounded-full border",
                theme === option.id ? "border-[#e6c875] ring-2 ring-[#e6c875]/40" : "border-white/25",
              )}
              style={{ background: option.swatch }}
            />
            {option.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-center text-sm text-[#9d9486]">Go on, it works. Scroll it, tap it, order something.</p>

      <div
        ref={handRef}
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-0 left-0 z-40 transition-[transform,opacity] duration-[800ms] ease-in-out",
          autoplay ? "opacity-100" : "opacity-0",
        )}
        style={{ transform: "translate(260px, 420px)" }}
      >
        {tap > 0 ? (
          <span key={tap} className="mm-ripple absolute -top-6 -left-6 size-12 rounded-full border-2 border-white bg-white/40 opacity-0" />
        ) : null}
        <svg
          key={`hand-${tap}`}
          viewBox="0 0 48 60"
          className={cn("absolute -top-1 -left-[17px] w-12 drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)]", tap > 0 && "mm-press")}
        >
          <path
            d="M13 6a5 5 0 0 1 10 0v19l1.500-.2V21a4.300 4.300 0 0 1 8.600 0v4.500a4.200 4.200 0 0 1 7 2.700v1.600a3.900 3.900 0 0 1 5.900 3.400V42c0 9-6 16-15.500 16H27c-5 0-9-2.200-12-6.200L5.300 38.500c-3.200-4.600 2-9 6-5.600L13 34.500z"
            fill="#f3c19b"
            stroke="#5b3420"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M24.500 25v9M33 26v8M40 29v6" stroke="#5b3420" strokeWidth="1.600" strokeLinecap="round" />
          <path d="M15.500 4.500a2.600 2.600 0 0 1 5 0v4h-5z" fill="#ffe3d0" />
        </svg>
      </div>
    </div>
  );
}
