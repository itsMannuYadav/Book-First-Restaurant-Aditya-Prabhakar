"use client";

import { useEffect, useId, useRef } from "react";
import { ExternalLink, X } from "lucide-react";
import type { MenuItem } from "@/types";
import {
  isPortrait,
  parseVideoUrl,
  providerName,
  videoEmbedUrl,
} from "@/lib/menu/video";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/ui-strings";

interface DishVideoSheetProps {
  item: MenuItem;
  onClose: () => void;
  t: Translate;
}

/**
 * Plays a dish's clip in the platform's own player. The iframe only exists
 * while this sheet is open, so closing it stops playback and data use.
 */
export function DishVideoSheet({ item, onClose, t }: DishVideoSheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const video = parseVideoUrl(item.videoUrl);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  if (!video) return null;
  const portrait = isPortrait(video);
  const app = providerName(video);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label={t("close")}
        data-touch="close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[95dvh] w-full flex-col rounded-t-3xl border border-[var(--menu-border)] bg-[var(--menu-page)] p-4 text-[var(--menu-text)] shadow-2xl outline-none sm:rounded-3xl",
          portrait ? "max-w-[420px]" : "max-w-3xl",
        )}
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id={titleId} className="menu-heading truncate text-lg font-bold">
            {item.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
        data-touch="close"
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--menu-border-muted)]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div
          className={cn(
            "mx-auto w-full overflow-hidden rounded-2xl bg-black",
            portrait
              ? // Fit a 9:16 player inside the viewport, leaving room for the header.
                "aspect-[9/16] max-h-[calc(95dvh-7.5rem)] max-w-[calc((95dvh-7.5rem)*9/16)]"
              : "aspect-video",
          )}
        >
          <iframe
            src={videoEmbedUrl(video)}
            title={`${item.name} — ${t("watchVideo")}`}
            className="size-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>

        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center justify-center gap-1.5 self-center text-sm text-[var(--menu-muted)] underline-offset-2 hover:text-[var(--menu-text)] hover:underline"
        >
          {t("openIn", { app })}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
    </div>
  );
}
