"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import type { Translate } from "@/lib/i18n/ui-strings";
import { cn } from "@/lib/utils";

/**
 * How the meal was, sent to the restaurant only. It never decides who is
 * shown the Google link: that stays the same for everyone.
 */
export function MealFeedback({ sent, onSend, t }: { sent: boolean; onSend: (rating: number, note: string) => Promise<void>; t: Translate }) {
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  if (sent) {
    return <p role="status" className="mt-4 rounded-2xl border border-[var(--menu-border-muted)] px-4 py-4 text-center text-sm">{t("feedbackSent")}</p>;
  }
  return (
    <form
      className="mt-4 rounded-2xl border border-[var(--menu-border-muted)] px-4 py-4 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) return;
        setState("busy");
        onSend(rating, note.trim()).catch(() => setState("failed"));
      }}
    >
      <fieldset>
        <legend className="w-full text-base font-semibold">{t("reviewAsk")}</legend>
        <p className="mt-1 text-sm text-[var(--menu-muted)]">{t("feedbackBody")}</p>
        <div className="mt-2 flex justify-center">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-[var(--menu-accent)]">
              <input type="radio" name="meal-rating" value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} / 5`} className="sr-only" />
              <Star className={cn("size-7 text-[var(--menu-accent)]", n <= rating && "fill-current")} aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>
      {rating ? (
        <>
          <textarea
            value={note}
            maxLength={500}
            rows={3}
            aria-label={t("feedbackNote")}
            placeholder={t("feedbackNote")}
            onChange={(e) => setNote(e.target.value)}
            className="mt-3 w-full rounded-xl border border-[var(--menu-border)] bg-[var(--menu-page)] px-3 py-2 text-base outline-none placeholder:text-[var(--menu-muted)] focus-visible:border-[var(--menu-accent)]"
          />
          {state === "failed" ? <p role="alert" className="mt-2 text-sm">{t("feedbackFailed")}</p> : null}
          <button type="submit" disabled={state === "busy"} className="mt-2 h-11 w-full rounded-full bg-[image:var(--menu-pill-active)] text-sm font-semibold text-[var(--menu-pill-active-text)] disabled:opacity-60">
            {t("feedbackSend")}
          </button>
        </>
      ) : null}
    </form>
  );
}
