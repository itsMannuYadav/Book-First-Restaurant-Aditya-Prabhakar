"use client";

import type { MenuItem } from "@/types";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { DietIcon } from "@/features/menu-public/components/diet-icon";
import { Minus, Play, Plus } from "lucide-react";
import { hasChoices, startingPrice } from "@/lib/menu/choices";
import { parseVideoUrl, videoThumbnail } from "@/lib/menu/video";
import type { Translate } from "@/lib/i18n/ui-strings";

const PRICE_SLOT = "\u0000";

/** Renders "from ₹180" or "₹180 से" — word order follows the language. */
function PriceWithAffix({ template, price }: { template: string; price: string }) {
  const [before = "", after = ""] = template.split(PRICE_SLOT);
  const affix = "text-[0.72rem] font-medium text-[var(--menu-muted)]";
  return (
    <>
      {before.trim() ? <span className={`mr-1 ${affix}`}>{before.trim()}</span> : null}
      {price}
      {after.trim() ? <span className={`ml-1 ${affix}`}>{after.trim()}</span> : null}
    </>
  );
}

interface MenuItemCardProps {
  item: MenuItem;
  currency: string;
  quantity: number;
  canOrder: boolean;
  onAdd: (itemId: string) => void;
  /** Takes one back out; only for dishes without choices. */
  onRemove: (itemId: string) => void;
  /** Dishes with portions / add-ons open the options sheet instead. */
  onChoose: (item: MenuItem) => void;
  /** Opens the dish's video, when it has one. */
  onWatch: (item: MenuItem) => void;
  t: Translate;
}

export function MenuItemCard({
  item,
  currency,
  quantity,
  canOrder,
  onAdd,
  onRemove,
  onChoose,
  onWatch,
  t,
}: MenuItemCardProps) {
  const video = parseVideoUrl(item.videoUrl);
  const thumbnail = video ? videoThumbnail(video) : undefined;
  const withChoices = hasChoices(item);
  const variants = item.variants ?? [];
  const isVeg = item.tags?.includes("veg");
  const isNonVeg = item.tags?.includes("non-veg");
  const hasMedia = Boolean((video && thumbnail) || item.imageUrl);

  const stepButton =
    "grid size-9 place-items-center rounded-full transition-transform active:scale-90 pointer-coarse:size-10";

  const addButton = !canOrder ? null : quantity > 0 && !withChoices ? (
    <div className="flex items-center rounded-full bg-[image:var(--menu-pill-active)] font-bold text-[var(--menu-pill-active-text)] shadow-md">
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        aria-label={t("removeOne", { name: item.name })}
        className={stepButton}
      >
        <Minus className="size-4" strokeWidth={3} aria-hidden />
      </button>
      <span key={quantity} className="mm-pop min-w-5 text-center text-[0.95rem] tabular-nums" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onAdd(item.id)}
        aria-label={t("addOne", { name: item.name })}
        className={stepButton}
      >
        <Plus className="size-4" strokeWidth={3} aria-hidden />
      </button>
    </div>
  ) : (
    <button
      type="button"
      data-touch="open"
      onClick={() => (withChoices ? onChoose(item) : onAdd(item.id))}
      aria-haspopup={withChoices ? "dialog" : undefined}
      className={
        "flex items-center justify-center gap-1 rounded-full border px-4 py-2 text-[0.8rem] font-bold whitespace-nowrap transition-all duration-200 active:scale-90 pointer-coarse:min-h-10 " +
        (quantity > 0
          ? "border-transparent bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)]"
          : "border-[var(--menu-border)] bg-[var(--menu-surface)] text-[var(--menu-text)] shadow-md hover:border-transparent hover:bg-[image:var(--menu-pill-active)] hover:text-[var(--menu-pill-active-text)]")
      }
    >
      {quantity > 0
        ? t("added", { n: quantity })
        : withChoices
          ? t("choose")
          : t("add")}
    </button>
  );

  return (
    <article
      id={`dish-${item.id}`}
      className="group relative flex scroll-mt-[150px] gap-3 rounded-[14px] border border-[var(--menu-border-muted)] bg-[var(--menu-card)] p-3 shadow-[var(--menu-card-shadow)] transition-colors duration-250 hover:border-[var(--menu-border)] hover:bg-[var(--menu-card-hover)] target:border-[var(--menu-accent)] data-[flash=true]:border-[var(--menu-accent)] sm:gap-4 sm:p-3.5"
    >
      {/* Text column: everything a guest needs to decide, kept short. */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          {isVeg ? <DietIcon type="veg" /> : null}
          {isNonVeg ? <DietIcon type="non-veg" /> : null}
          {item.badge ? (
            <span className="rounded-md border border-[var(--menu-badge-border)] bg-[var(--menu-badge-bg)] px-1.5 py-px text-[0.62rem] font-bold tracking-wide text-[var(--menu-badge-text)] uppercase">
              {item.badge}
            </span>
          ) : null}
        </div>

        <h3 className="line-clamp-2 text-[1rem] leading-snug font-semibold text-[var(--menu-text)]">
          {item.name}
        </h3>

        <p className="menu-heading mt-0.5 text-[1rem] font-bold whitespace-nowrap text-[var(--menu-accent)]">
          {variants.length > 1 ? (
            <PriceWithAffix
              template={t("fromPrice", { price: PRICE_SLOT })}
              price={formatPrice(currency, startingPrice(item))}
            />
          ) : (
            formatPrice(currency, startingPrice(item))
          )}
        </p>

        {item.description ? (
          <p className="mt-1 line-clamp-2 text-[0.8rem] leading-snug text-[var(--menu-muted)]">
            {item.description}
          </p>
        ) : null}

        {variants.length > 1 ? (
          <p
            className="mt-1 line-clamp-1 text-[0.74rem] text-[var(--menu-text)]/80"
            aria-label={t("choosePortion")}
          >
            {variants.map((v, i) => (
              <span key={v.id}>
                {i > 0 ? " · " : null}
                {v.name}{" "}
                <span className="font-semibold text-[var(--menu-accent)]">
                  {formatPrice(currency, v.price)}
                </span>
              </span>
            ))}
          </p>
        ) : null}

        {item.addons?.length ? (
          <p className="mt-1 line-clamp-1 text-[0.72rem] text-[var(--menu-muted)]">
            {t("addons")}: {item.addons.map((a) => a.name).join(", ")}
          </p>
        ) : null}

        {video && !thumbnail ? (
          <button
            type="button"
            data-touch="open"
            onClick={() => onWatch(item)}
            aria-haspopup="dialog"
            className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--menu-border-muted)] px-3 py-1 text-[0.75rem] font-semibold text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)]"
          >
            <Play className="size-3 fill-current text-[var(--menu-accent)]" aria-hidden />
            {t("watchVideo")}
          </button>
        ) : null}

        {!hasMedia && addButton ? (
          <div className="mt-auto flex justify-end pt-2">{addButton}</div>
        ) : null}
      </div>

      {/* Photo column: square thumbnail, Add button sitting on its lower edge. */}
      {hasMedia ? (
        <div
          className={`relative w-[108px] shrink-0 self-start sm:w-[124px] ${addButton ? "pb-4" : ""}`}
        >
          {video && thumbnail ? (
            <button
              type="button"
              data-touch="open"
            onClick={() => onWatch(item)}
              aria-haspopup="dialog"
              aria-label={`${t("watchVideo")}: ${item.name}`}
              className="group/video relative block aspect-square w-full overflow-hidden rounded-[12px] bg-black/30"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- platform thumbnail, lazy */}
              <img
                src={thumbnail}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full object-cover transition-transform duration-300 group-hover/video:scale-[1.04]"
              />
              <span className="absolute inset-0 grid place-items-center bg-black/15">
                <span className="grid size-9 place-items-center rounded-full bg-black/65 text-white shadow-lg backdrop-blur-sm">
                  <Play className="ml-0.5 size-4 fill-current" aria-hidden />
                </span>
              </span>
            </button>
          ) : (
            <div className="aspect-square w-full overflow-hidden rounded-[12px] bg-black/10">
              {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded photo, lazy */}
              <img
                src={item.imageUrl}
                alt={item.name}
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            </div>
          )}
          {addButton ? (
            <div className="absolute inset-x-0 bottom-0 flex justify-center">{addButton}</div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
