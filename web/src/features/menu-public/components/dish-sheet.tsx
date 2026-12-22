"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Minus, Play, Plus } from "lucide-react";
import type { MenuItem } from "@/types";
import { DietIcon } from "@/features/menu-public/components/diet-icon";
import { DishPrice } from "@/features/menu-public/components/dish-price";
import { SheetClose } from "@/features/menu-public/components/sheet-close";
import { useExit } from "@/features/menu-public/hooks/use-exit";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { cardPhotoRect, flyPhoto } from "@/features/menu-public/lib/fly-photo";
import { hasChoices, unitPrice } from "@/lib/menu/choices";
import { isPortrait, parseVideoUrl, providerName, videoEmbedUrl, videoThumbnail } from "@/lib/menu/video";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import type { Translate } from "@/lib/i18n/ui-strings";
import { cn } from "@/lib/utils";

const SWIPE_PX = 60;
const PULL_CLOSE_PX = 110;

interface DishSheetProps {
  item: MenuItem;
  currency: string;
  /** Start with the video playing. */
  watch: boolean;
  canOrder: boolean;
  /** How many are in the basket (dishes without choices). */
  quantity: number;
  onAdd: (variantId: string | undefined, addonIds: string[]) => void;
  onIncrement: () => void;
  onDecrement: () => void;
  /** This dish's place on the menu, for the arrows and swiping. */
  position: { index: number; count: number };
  onStep: (direction: 1 | -1) => void;
  onClose: () => void;
  t: Translate;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The photo shown for a dish, the same one as on its card. */
function dishPhoto(item: MenuItem): string | undefined {
  const video = parseVideoUrl(item.videoUrl);
  return item.imageUrl ?? (video ? videoThumbnail(video) : undefined);
}

/**
 * One dish, big: photo or video, everything about it, choices and Add.
 * The photo grows out of its card and shrinks back into it. Swipe or use the
 * arrows for the next dish; pull down, tap outside or press Escape to close.
 *
 * Rendered inside the menu shell (not a portal) so it inherits the
 * restaurant's theme.
 */
export function DishSheet({ item, position, onStep, onClose, watch, t, ...rest }: DishSheetProps) {
  const titleId = useId();
  const { leaving, close } = useExit(onClose);
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<1 | -1 | 0>(0);
  const photo = dishPhoto(item);
  const { index, count } = position;
  const canStep = index >= 0 && count > 1;

  // Opening: the small photo on the card becomes the big one.
  const opening = useRef({ id: item.id, photo, watch });
  useLayoutEffect(() => {
    const { id, photo: src, watch: playing } = opening.current;
    const target = panelRef.current?.querySelector<HTMLElement>("[data-big-photo]");
    const from = cardPhotoRect(id);
    if (!src || playing || !target || !from || calm()) return;
    target.style.visibility = "hidden";
    return flyPhoto(src, from, target.getBoundingClientRect(), () => {
      target.style.visibility = "";
    });
  }, []);

  function closeToCard() {
    const big = panelRef.current?.querySelector("[data-big-photo]")?.getBoundingClientRect();
    const to = cardPhotoRect(item.id);
    if (photo && big && to && !leaving && !calm()) flyPhoto(photo, big, to);
    close();
  }

  function step(dir: 1 | -1) {
    if (!canStep || leaving) return;
    setDirection(dir);
    onStep(dir);
    scrollerRef.current?.scrollTo({ top: 0 });
  }

  const keys = useRef({ closeToCard, step });
  useEffect(() => {
    keys.current = { closeToCard, step };
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") keys.current.closeToCard();
      // Inside the portion list the arrows pick a portion.
      if ((e.target as Element | null)?.matches?.('input[type="radio"]')) return;
      if (e.key === "ArrowRight") keys.current.step(1);
      if (e.key === "ArrowLeft") keys.current.step(-1);
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, []);

  // Swiping. The window follows the finger, so it's clear what will happen.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; axis: "x" | "pull" | "none" | null } | null>(null);

  function moveTo(el: HTMLElement | null, value: string, settle = false) {
    if (!el) return;
    el.style.transition = settle ? "translate 0.2s ease-out" : "none";
    el.style.translate = value;
  }
  function onTouchStart(e: TouchEvent) {
    drag.current =
      e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null } : null;
  }
  function onTouchMove(e: TouchEvent) {
    const d = drag.current;
    if (!d || leaving) return;
    const dx = e.touches[0].clientX - d.x;
    const dy = e.touches[0].clientY - d.y;
    if (!d.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      const atTop = (scrollerRef.current?.scrollTop ?? 0) <= 0;
      d.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? (canStep ? "x" : "none") : dy > 0 && atTop ? "pull" : "none";
    }
    if (d.axis === "x") moveTo(contentRef.current, `${dx}px 0`);
    if (d.axis === "pull") moveTo(panelRef.current, `0 ${Math.max(0, dy)}px`);
  }
  function onTouchEnd(e: TouchEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.axis || d.axis === "none") return;
    const dx = e.changedTouches[0].clientX - d.x;
    const dy = e.changedTouches[0].clientY - d.y;
    if (d.axis === "x") {
      const go = Math.abs(dx) > SWIPE_PX;
      moveTo(contentRef.current, "0 0", !go);
      if (go) {
        menuSounds.touch();
        step(dx < 0 ? 1 : -1);
      }
    } else if (dy > PULL_CLOSE_PX) {
      menuSounds.touch("close");
      closeToCard();
    } else {
      moveTo(panelRef.current, "0 0", true);
    }
  }

  function onTouchCancel() {
    drag.current = null;
    moveTo(contentRef.current, "0 0", true);
    moveTo(panelRef.current, "0 0", true);
  }

  const arrow =
    "grid size-11 place-items-center rounded-full border border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] shadow-md";

  return (
    <div className={cn("fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6", leaving && "mm-leaving")}>
      <button
        type="button"
        aria-label={t("close")}
        data-touch="close"
        tabIndex={-1}
        onClick={closeToCard}
        className="mm-fade-in absolute inset-0 bg-black/70 backdrop-blur-[3px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
        className={cn(
          "mm-fade-in relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--menu-border)] bg-[var(--menu-page)] text-[var(--menu-text)] shadow-2xl outline-none md:rounded-3xl",
          (photo || watch) && "md:h-[min(86dvh,600px)] md:max-w-4xl",
        )}
      >
        <div
          ref={scrollerRef}
          className="min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain md:flex md:overflow-hidden"
        >
          <div ref={contentRef} className="md:flex md:min-h-0 md:flex-1">
            <DishContent
              key={item.id}
              item={item}
              titleId={titleId}
              photo={photo}
              watch={watch && direction === 0}
              className={direction ? (direction > 0 ? "mm-slide-next" : "mm-slide-prev") : ""}
              onAdded={close}
              t={t}
              {...rest}
            />
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between *:pointer-events-auto">
          {canStep ? (
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => step(-1)} aria-label={t("prevDish")} className={arrow}>
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button type="button" onClick={() => step(1)} aria-label={t("nextDish")} className={arrow}>
                <ChevronRight className="size-5" aria-hidden />
              </button>
              <span className="rounded-full bg-[var(--menu-surface)] px-2.5 py-1 text-xs font-semibold tabular-nums shadow-md">
                {index + 1} / {count}
              </span>
            </div>
          ) : (
            <span />
          )}
          <SheetClose onClick={closeToCard} label={t("close")} />
        </div>
      </div>
    </div>
  );
}

function DishContent({
  item,
  titleId,
  photo,
  watch,
  currency,
  canOrder,
  quantity,
  onAdd,
  onIncrement,
  onDecrement,
  onAdded,
  className,
  t,
}: Omit<DishSheetProps, "position" | "onStep" | "onClose"> & {
  titleId: string;
  photo?: string;
  onAdded: () => void;
  className: string;
}) {
  const variants = item.variants ?? [];
  const addons = item.addons ?? [];
  const [variantId, setVariantId] = useState<string | undefined>(variants[0]?.id);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [playing, setPlaying] = useState(watch);
  /** Set when the uploaded photo is smaller than its frame. */
  const [smallWidth, setSmallWidth] = useState<number | null>(null);
  const video = parseVideoUrl(item.videoUrl);
  /** The picture is the video site's own wide cover, not a photo. */
  const wideCover = Boolean(video) && !item.imageUrl;
  const portrait = video ? isPortrait(video) : false;

  const variant = variants.find((v) => v.id === variantId);
  const chosenAddons = addons.filter((a) => addonIds.includes(a.id));
  const price = unitPrice(item, variant, chosenAddons);
  const showStepper = quantity > 0 && !hasChoices(item);
  const hasMedia = Boolean(photo) || (playing && Boolean(video));

  const row = "flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors";
  const optionClass = (active: boolean) =>
    cn(
      row,
      "cursor-pointer",
      active
        ? "border-[var(--menu-accent)] bg-[var(--menu-pill)]"
        : "border-[var(--menu-border-muted)] hover:border-[var(--menu-border)]",
    );
  const stepButton = "grid h-12 w-16 place-items-center rounded-full";

  return (
    <div className={cn("md:flex md:min-h-0 md:flex-1", className)}>
      {hasMedia ? (
        <div
          className={cn(
            "relative w-full shrink-0 overflow-hidden bg-black md:h-full md:w-[52%]",
            // The player has its own buttons along the top: keep ours above it.
            playing
              ? "pt-[4.25rem] md:flex md:items-center md:justify-center"
              : wideCover
                ? "aspect-video md:aspect-auto" : "aspect-[4/3] max-h-[48dvh] md:aspect-auto md:max-h-none",
          )}
        >
          {playing && video ? (
            <iframe
              src={videoEmbedUrl(video)}
              title={`${item.name} — ${t("watchVideo")}`}
              className={portrait ? "mx-auto aspect-[9/16] h-[66dvh] max-w-full md:h-full" : "aspect-video w-full"}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <>
              {smallWidth || wideCover ? (
                // A small photo stretched wide looks bad: show it at its own
                // size over a soft, blurred copy of itself. Same behind a wide
                // video cover in the tall laptop frame.
                // eslint-disable-next-line @next/next/no-img-element -- owner-uploaded photo
                <img src={photo} alt="" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
              ) : null}
              {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded photo */}
              <img
                data-big-photo
                src={photo}
                alt={item.name}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  const frame = img.parentElement?.clientWidth ?? 0;
                  if (img.naturalWidth && img.naturalWidth * 1.4 < frame) setSmallWidth(img.naturalWidth * 1.4);
                }}
                className={cn(
                  "absolute inset-0 m-auto",
                  wideCover
                    ? // Video covers come with black bars; 16:9 crops them off.
                      "aspect-video w-full object-cover"
                    : smallWidth
                      ? "h-auto max-h-full rounded-2xl object-contain"
                      : "size-full object-cover",
                )}
                style={smallWidth && !wideCover ? { width: smallWidth } : undefined}
              />
              {video ? (
                <button
                  type="button"
                  data-touch="open"
                  onClick={() => setPlaying(true)}
                  aria-label={`${t("watchVideo")}: ${item.name}`}
                  className="absolute inset-0 m-auto grid size-16 place-items-center rounded-full bg-black/65 text-white shadow-lg"
                >
                  <Play className="ml-1 size-7 fill-current" aria-hidden />
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <div className={cn("flex flex-col md:min-h-0 md:flex-1 md:overflow-y-auto", hasMedia ? "md:pt-14" : "pt-14")}>
        <div className="flex-1 px-5 pt-5 pb-5">
          <div className="flex flex-wrap items-center gap-2">
            {item.tags?.includes("veg") ? <DietIcon type="veg" /> : null}
            {item.tags?.includes("non-veg") ? <DietIcon type="non-veg" /> : null}
            {item.badge ? (
              <span className="rounded-md border border-[var(--menu-badge-border)] bg-[var(--menu-badge-bg)] px-2 py-0.5 text-xs font-bold text-[var(--menu-badge-text)]">
                {item.badge}
              </span>
            ) : null}
          </div>
          <h2 id={titleId} className="menu-heading mt-2 text-2xl leading-tight font-bold">
            {item.name}
          </h2>
          <p className="menu-heading mt-1 text-xl font-bold text-[var(--menu-accent)]">
            <DishPrice item={item} currency={currency} t={t} />
          </p>
          {item.description ? (
            <p className="mt-3 text-[0.95rem] leading-relaxed text-[var(--menu-muted)]">{item.description}</p>
          ) : null}

          {video && !photo && !playing ? (
            <button
              type="button"
              data-touch="open"
              onClick={() => setPlaying(true)}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--menu-border)] px-4 text-sm font-semibold"
            >
              <Play className="size-4 fill-current text-[var(--menu-accent)]" aria-hidden />
              {t("watchVideo")}
            </button>
          ) : null}
          {video && playing ? (
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-[var(--menu-muted)] underline-offset-2 hover:text-[var(--menu-text)] hover:underline"
            >
              {t("openIn", { app: providerName(video) })}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : null}

          {variants.length ? (
            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-semibold">
                {t("choosePortion")}
                {canOrder ? <span className="font-normal text-[var(--menu-muted)]"> · {t("required")}</span> : null}
              </legend>
              <div className="space-y-2">
                {variants.map((v) =>
                  canOrder ? (
                    <label key={v.id} className={optionClass(v.id === variantId)}>
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={`${titleId}-variant`}
                          checked={v.id === variantId}
                          onChange={() => setVariantId(v.id)}
                          className="accent-[var(--menu-accent)]"
                        />
                        {v.name}
                      </span>
                      <span className="font-semibold">{formatPrice(currency, v.price)}</span>
                    </label>
                  ) : (
                    <p key={v.id} className={cn(row, "border-[var(--menu-border-muted)]")}>
                      {v.name}
                      <span className="font-semibold">{formatPrice(currency, v.price)}</span>
                    </p>
                  ),
                )}
              </div>
            </fieldset>
          ) : null}

          {addons.length ? (
            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-semibold">
                {t("addExtras")}
                {canOrder ? <span className="font-normal text-[var(--menu-muted)]"> · {t("optional")}</span> : null}
              </legend>
              <div className="space-y-2">
                {addons.map((a) => {
                  const active = addonIds.includes(a.id);
                  const cost = <span className="text-[var(--menu-muted)]">+{formatPrice(currency, a.price)}</span>;
                  return canOrder ? (
                    <label key={a.id} className={optionClass(active)}>
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() =>
                            setAddonIds((prev) => (active ? prev.filter((x) => x !== a.id) : [...prev, a.id]))
                          }
                          className="accent-[var(--menu-accent)]"
                        />
                        {a.name}
                      </span>
                      {cost}
                    </label>
                  ) : (
                    <p key={a.id} className={cn(row, "border-[var(--menu-border-muted)]")}>
                      {a.name}
                      {cost}
                    </p>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </div>

        {canOrder ? (
          <div className="sticky bottom-0 border-t border-[var(--menu-border-muted)] bg-[var(--menu-page)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {showStepper ? (
              <div className="flex h-12 items-center justify-between rounded-full bg-[image:var(--menu-pill-active)] font-bold text-[var(--menu-pill-active-text)] shadow-md">
                <button type="button" onClick={onDecrement} aria-label={t("removeOne", { name: item.name })} className={stepButton}>
                  <Minus className="size-5" strokeWidth={3} aria-hidden />
                </button>
                <span key={quantity} className="mm-pop text-lg tabular-nums" aria-live="polite">
                  {quantity}
                </span>
                <button type="button" onClick={onIncrement} aria-label={t("addOne", { name: item.name })} className={stepButton}>
                  <Plus className="size-5" strokeWidth={3} aria-hidden />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onAdd(variantId, addonIds);
                  onAdded();
                }}
                className="flex h-12 w-full items-center justify-center rounded-full bg-[image:var(--menu-pill-active)] font-semibold text-[var(--menu-pill-active-text)] shadow-md"
              >
                {t("addPrice")} · {formatPrice(currency, price)}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
