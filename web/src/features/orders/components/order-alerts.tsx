"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BellOff, BellRing } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { subscribeOwnerOrders } from "@/lib/supabase/orders";
import { subscribeServiceCalls } from "@/lib/supabase/service-calls";
import { CALL_TEXT } from "@/features/pos/lib/pos";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

const SOUND_KEY = "df:order-sound";
/** Keep ringing while an order waits, like a delivery-partner tablet. */
const RING_EVERY_MS = 15_000;

type AudioCtx = typeof AudioContext;

function getAudioContextClass(): AudioCtx | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtx }).webkitAudioContext ??
    null
  );
}

/** A bright two-tone "ding-dong", played three times. No audio file needed. */
function playChime(ctx: AudioContext) {
  const start = ctx.currentTime + 0.02;
  for (let round = 0; round < 3; round++) {
    [880, 1318.5].forEach((freq, i) => {
      const at = start + round * 0.7 + i * 0.22;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.5);
    });
  }
}

/**
 * Watches for new dine-in orders anywhere in the dashboard: rings until every
 * pending order is handled, pops a toast, and shows the count in the tab title.
 */
export function OrderAlerts() {
  const { hasModule, isAdmin } = useAuth();
  const enabled = hasModule("orders") && !isAdmin;
  const { restaurant } = useOwnerRestaurant();
  const router = useRouter();
  const pathname = usePathname();

  const [soundOn, setSoundOn] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  /** Briefly show the label after a tap, so touch screens get feedback too. */
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);
  /**
   * What the button showed when it was pressed. The page-wide unlock runs on
   * pointerdown, before the click, so reading `needsTap` at click time is too late.
   */
  const pressedPrompt = useRef(false);
  useEffect(() => () => {
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
  }, []);

  const ctxRef = useRef<AudioContext | null>(null);
  const seenRef = useRef<Set<string> | null>(null);
  const soundOnRef = useRef(soundOn);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    const saved = window.localStorage.getItem(SOUND_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved preference once
    if (saved === "off") setSoundOn(false);
  }, []);

  /** Browsers only allow sound after a tap: unlock on the first one. */
  const unlockAudio = useCallback(() => {
    const Ctx = getAudioContextClass();
    if (!Ctx) return;
    if (!ctxRef.current) ctxRef.current = new Ctx();
    void ctxRef.current.resume().then(() => {
      setAudioReady(ctxRef.current?.state === "running");
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const handler = () => unlockAudio();
    window.addEventListener("pointerdown", handler, { once: true });
    window.addEventListener("keydown", handler, { once: true });
    return () => {
      window.removeEventListener("pointerdown", handler);
      window.removeEventListener("keydown", handler);
    };
  }, [enabled, unlockAudio]);

  const ring = useCallback(() => {
    const ctx = ctxRef.current;
    if (!soundOnRef.current || !ctx || ctx.state !== "running") return;
    playChime(ctx);
  }, []);

  useEffect(() => {
    if (!enabled || !restaurant?.id) return;
    seenRef.current = null;
    const unsub = subscribeOwnerOrders(restaurant.id, (orders) => {
      const pending = orders.filter((o) => o.status === "pending");
      setPendingCount(pending.length);
      const seen = seenRef.current;
      // First snapshot is the baseline — don't ring for old orders on page load.
      if (seen === null) {
        seenRef.current = new Set(orders.map((o) => o.id));
        return;
      }
      const fresh = pending.filter((o) => !seen.has(o.id));
      for (const o of orders) seen.add(o.id);
      if (fresh.length === 0) return;
      ring();
      for (const order of fresh) {
        toast(t("New order · {table}", { table: order.tableLabel }), {
          description: `${order.shortCode} · ${order.items.length === 1 ? t("1 item") : t("{n} items", { n: order.items.length })}`,
          duration: 10_000,
          action: { label: t("View"), onClick: () => router.push(ROUTES.orders) },
        });
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          new Notification(t("New order · {table}", { table: order.tableLabel }), {
            body: order.shortCode,
            tag: order.id,
          });
        }
      }
    });
    return () => unsub();
  }, [enabled, restaurant?.id, ring, router]);

  // A guest calling from a table rings too.
  useEffect(() => {
    if (!enabled || !restaurant?.id) return;
    let seen: Set<string> | null = null;
    return subscribeServiceCalls(restaurant.id, (calls) => {
      const fresh = seen ? calls.filter((call) => !seen?.has(call.id)) : [];
      seen = new Set([...(seen ?? []), ...calls.map((call) => call.id)]);
      if (!fresh.length) return;
      ring();
      for (const call of fresh) {
        toast(t(CALL_TEXT[call.kind], { table: call.tableLabel }), {
          duration: 10_000,
          action: { label: t("View"), onClick: () => router.push(ROUTES.tables) },
        });
      }
    });
  }, [enabled, restaurant?.id, ring, router]);

  // Keep ringing while orders wait.
  useEffect(() => {
    if (!enabled || pendingCount === 0) return;
    const id = window.setInterval(ring, RING_EVERY_MS);
    return () => window.clearInterval(id);
  }, [enabled, pendingCount, ring]);

  // "(2) New orders · My Menu" in the browser tab.
  useEffect(() => {
    if (!enabled) return;
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = pendingCount > 0 ? `(${pendingCount}) ${base}` : base;
  }, [enabled, pendingCount, pathname]);

  if (!enabled) return null;

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setFlash(true);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(false), 2200);
    window.localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    if (next) {
      unlockAudio();
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        void Notification.requestPermission();
      }
      // Play once so the owner knows what to listen for.
      window.setTimeout(() => ctxRef.current && playChime(ctxRef.current), 150);
    }
  }

  const needsTap = soundOn && !audioReady;
  // The Plan page has its own bottom bar; only interrupt it for real orders.
  if (pathname === ROUTES.plan && pendingCount === 0) return null;
  // The floor shows waiting orders itself, and needs the room.
  if (pathname === ROUTES.tables) return null;
  // No orders can arrive while table ordering is off.
  if (!restaurant?.orderingEnabled && pendingCount === 0) return null;

  const label =
    pendingCount > 0
      ? pendingCount === 1
        ? t("1 order waiting")
        : t("{n} orders waiting", { n: pendingCount })
      : !soundOn
        ? t("Order sound off")
        : needsTap
          ? t("Tap to turn on order sound")
          : t("Order sound on");
  // Orders waiting, or a tap needed where orders are watched: spell it out.
  // Otherwise stay a small bell that opens up on hover, focus, or right after a tap.
  const onOrdersPage = pathname === ROUTES.orders || pathname === ROUTES.dashboard;
  const urgent = pendingCount > 0 || (needsTap && onOrdersPage);

  return (
    <button
      type="button"
      onPointerDown={() => {
        pressedPrompt.current = needsTap;
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") pressedPrompt.current = needsTap;
      }}
      onClick={() => {
        const wasPrompt = pressedPrompt.current || needsTap;
        pressedPrompt.current = false;
        unlockAudio();
        if (pendingCount > 0 && pathname !== ROUTES.orders) router.push(ROUTES.orders);
        else if (wasPrompt) {
          // "Tap to turn on" only unlocks the browser's audio: keep the sound on
          // and play the chime once so the owner hears it working.
          window.setTimeout(() => ctxRef.current && playChime(ctxRef.current), 150);
        } else toggleSound();
      }}
      aria-pressed={soundOn}
      aria-label={label}
      title={urgent ? undefined : label}
      className={cn(
        "group fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 lg:bottom-4 lg:left-[17rem] inline-flex h-11 items-center rounded-full px-3.5 text-sm font-semibold shadow-lg",
        "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 active:scale-95",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        pendingCount > 0
          ? "animate-pulse bg-primary text-white hover:bg-primary-strong"
          : needsTap
            ? "bg-brand text-foreground hover:bg-brand/85"
            : soundOn
              ? "bg-foreground text-background hover:bg-foreground/85"
              : "border border-border bg-white text-muted-foreground hover:border-foreground/30 hover:text-foreground",
      )}
    >
      {soundOn ? (
        <BellRing
          className="size-4 shrink-0 transition-transform duration-300 group-hover:-rotate-12 group-active:rotate-12"
          aria-hidden
        />
      ) : (
        <BellOff className="size-4 shrink-0" aria-hidden />
      )}
      <span
        aria-hidden
        className={cn(
          "overflow-hidden whitespace-nowrap transition-all duration-300",
          urgent || flash
            ? "ml-2 max-w-[16rem] opacity-100"
            : "ml-0 max-w-0 opacity-0 group-hover:ml-2 group-hover:max-w-[16rem] group-hover:opacity-100 group-focus-visible:ml-2 group-focus-visible:max-w-[16rem] group-focus-visible:opacity-100",
        )}
      >
        {label}
      </span>
    </button>
  );
}
