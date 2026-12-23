"use client";

import { useState } from "react";
import { ExternalLink, Star } from "lucide-react";
import { sendMenuEvent } from "@/features/menu-public/lib/menu-events";
import type { Translate } from "@/lib/i18n/ui-strings";

interface ReviewPromptProps {
  restaurantId: string;
  restaurantName: string;
  reviewUrl: string;
  /** "How was your meal?" is already asked right above. */
  asked?: boolean;
  t: Translate;
}

/**
 * A calm, one-tap invitation shown after the meal. Every guest sees the same
 * plain link, and stars given to the restaurant never change that, because filtering who gets sent to
 * Google ("review gating") is against Google's review policy.
 */
export function ReviewPrompt({
  restaurantId,
  restaurantName,
  reviewUrl,
  asked = false,
  t,
}: ReviewPromptProps) {
  const [opened, setOpened] = useState(false);

  return (
    <section
      aria-label={t("reviewCta")}
      className="mt-4 rounded-2xl border border-[var(--menu-border-muted)] px-4 py-4 text-center"
    >
      <Star
        className="mx-auto size-5 fill-[var(--menu-accent)] text-[var(--menu-accent)]"
        aria-hidden
      />
      {opened ? (
        <p className="mt-2 text-sm text-[var(--menu-text)]" role="status">
          {t("reviewThanks", { name: restaurantName })}
        </p>
      ) : (
        <>
          {asked ? null : (
            <p className="mt-2 text-base font-semibold text-[var(--menu-text)]">
              {t("reviewAsk")}
            </p>
          )}
          <p className="mt-1 text-sm text-[var(--menu-muted)]">
            {t("reviewBody", { name: restaurantName })}
          </p>
          <a
            href={reviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              sendMenuEvent(restaurantId, "review");
              setOpened(true);
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--menu-border)] bg-[var(--menu-pill)] px-4 py-2 text-sm font-semibold text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)]"
          >
            {t("reviewCta")}
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </>
      )}
    </section>
  );
}
