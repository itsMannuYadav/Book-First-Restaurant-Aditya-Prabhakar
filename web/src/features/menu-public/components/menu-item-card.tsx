"use client";

import type { MenuItem } from "@/types";
import { formatPrice } from "@/features/menu-public/lib/filter-menu";
import { DietIcon } from "@/features/menu-public/components/diet-icon";
import { Play } from "lucide-react";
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

  return (
    <article className="group relative flex flex-col justify-between rounded-[14px] border border-[var(--menu-border-muted)] bg-[var(--menu-card)] px-[18px] py-4 shadow-[var(--menu-card-shadow)] transition-all duration-250 hover:-translate-y-[3px] hover:border-[var(--menu-border)] hover:bg-[var(--menu-card-hover)]">
      <div>
        {video && thumbnail ? (
          <button
            type="button"
            onClick={() => onWatch(item)}
            aria-haspopup="dialog"
            aria-label={`${t("watchVideo")}: ${item.name}`}
            className="group/video relative mb-3 block aspect-video w-full overflow-hidden rounded-[10px] bg-black/30"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- platform thumbnail, lazy */}
            <img
              src={thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-transform duration-300 group-hover/video:scale-[1.03]"
            />
            <span className="absolute inset-0 grid place-items-center bg-black/15">
              <span className="grid size-12 place-items-center rounded-full bg-black/65 text-white shadow-lg backdrop-blur-sm">
                <Play className="ml-0.5 size-5 fill-current" aria-hidden />
              </span>
            </span>
          </button>
        ) : item.imageUrl ? (
          <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-black/10">
            {/* eslint-disable-next-line @next/next/no-img-element -- owner-uploaded photo, lazy */}
            <img
              src={item.imageUrl}
              alt={item.name}
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
          </div>
        ) : null}

        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {isVeg ? <DietIcon type="veg" /> : null}
            {isNonVeg ? <DietIcon type="non-veg" /> : null}
            <h3 className="text-[1.08rem] font-semibold text-[var(--menu-text)]">
              {item.name}
            </h3>
          </div>
          <span className="menu-heading shrink-0 text-[1.1rem] font-bold whitespace-nowrap text-[var(--menu-accent)]">
            {variants.length > 1 ? (
              <PriceWithAffix
                template={t("fromPrice", { price: PRICE_SLOT })}
                price={formatPrice(currency, startingPrice(item))}
              />
            ) : (
              formatPrice(currency, startingPrice(item))
            )}
          </span>
        </div>

        {item.description ? (
          <p className="mb-3.5 text-[0.85rem] leading-snug text-[var(--menu-muted)]">
            {item.description}
          </p>
        ) : null}

        {variants.length ? (
          <ul className="mb-3 flex flex-wrap gap-1.5" aria-label={t("choosePortion")}>
            {variants.map((v) => (
              <li
                key={v.id}
                className="rounded-full border border-[var(--menu-border-muted)] px-2.5 py-0.5 text-[0.75rem] text-[var(--menu-text)]"
              >
                {v.name}{" "}
                <span className="font-semibold text-[var(--menu-accent)]">
                  {formatPrice(currency, v.price)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {item.addons?.length ? (
          <p className="mb-3 text-[0.75rem] text-[var(--menu-muted)]">
            {t("addons")}: {item.addons.map((a) => a.name).join(", ")}
          </p>
        ) : null}

        {video && !thumbnail ? (
          <button
            type="button"
            onClick={() => onWatch(item)}
            aria-haspopup="dialog"
            className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--menu-border-muted)] px-3 py-1 text-[0.78rem] font-semibold text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)]"
          >
            <Play className="size-3 fill-current text-[var(--menu-accent)]" aria-hidden />
            {t("watchVideo")}
          </button>
        ) : null}
      </div>

      <div className="mt-auto flex items-center justify-between">
        {item.badge ? (
          <span className="rounded-lg border border-[var(--menu-badge-border)] bg-[var(--menu-badge-bg)] px-2 py-0.5 text-[0.72rem] font-bold tracking-wide text-[var(--menu-badge-text)] uppercase">
            {item.badge}
          </span>
        ) : (
          <span />
        )}

        {canOrder ? (
          <button
            type="button"
            onClick={() => (withChoices ? onChoose(item) : onAdd(item.id))}
            aria-haspopup={withChoices ? "dialog" : undefined}
            className="flex items-center gap-1.5 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-3.5 py-1.5 text-[0.82rem] font-semibold text-[var(--menu-text)] transition-all duration-200 hover:border-transparent hover:bg-[image:var(--menu-pill-active)] hover:text-[var(--menu-pill-active-text)]"
          >
            {quantity > 0
              ? t("added", { n: quantity })
              : withChoices
                ? t("choose")
                : t("add")}
          </button>
        ) : null}
      </div>
    </article>
  );
}
