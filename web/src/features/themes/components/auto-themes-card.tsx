"use client";

import { useState } from "react";
import { ExternalLink, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { ROUTES } from "@/constants/routes";
import {
  OCCASIONS,
  istDate,
  upcomingOccasions,
  type AutoThemes,
  type OccasionId,
} from "@/lib/menu/occasions";
import { getErrorMessage } from "@/lib/supabase/errors";
import { usePlatform } from "@/lib/platform/use-platform";
import type { Restaurant } from "@/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

const dayText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Festival and season looks run by themselves; this is where to hold them back. */
export function AutoThemesCard({
  restaurant,
  onSave,
}: {
  restaurant: Restaurant;
  onSave: (autoThemes: AutoThemes, muted: OccasionId[]) => Promise<void>;
}) {
  const platform = usePlatform();
  const [saving, setSaving] = useState(false);
  const { autoThemes, mutedOccasions } = restaurant;
  const today = istDate();
  const coming = upcomingOccasions(today, restaurant.address ?? "", 4, platform);
  // Switched off by the team for everyone: nothing here to choose.
  if (!platform.looksOn) return null;

  async function save(next: AutoThemes, muted: OccasionId[]) {
    setSaving(true);
    try {
      await onSave(next, muted);
      toast.success(t("Saved"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const options: Array<{ id: AutoThemes; title: string; body: string }> = [
    { id: "all", title: t("Festivals and seasons"), body: t("Plus a light touch for winter, summer, rain and autumn.") },
    { id: "festivals", title: t("Only festivals"), body: t("Your own theme the rest of the year.") },
    { id: "off", title: t("Off"), body: t("Always your own theme.") },
  ];

  return (
    <section className="mt-10" aria-labelledby="auto-themes">
      <h2 id="auto-themes" className="flex items-center gap-2 font-heading text-xl font-semibold text-foreground">
        <PartyPopper className="size-5 text-primary" aria-hidden />
        {t("Festival looks")}
      </h2>
      <p className="mt-1.5 max-w-2xl text-muted-foreground">
        {t("Your menu dresses up for Diwali, Holi, Eid, Christmas and more a few days before, then changes back. You don’t have to do anything.")}
      </p>
      <div role="radiogroup" aria-labelledby="auto-themes" className="mt-5 grid gap-3 sm:grid-cols-3">
        {options.map((option) => {
          const active = autoThemes === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={saving}
              onClick={() => !active && void save(option.id, mutedOccasions)}
              className={cn(
                "rounded-2xl border p-4 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-70",
                active ? "border-primary bg-white ring-2 ring-primary/15" : "border-border bg-card hover:border-foreground/25",
              )}
            >
              <span className="block font-semibold">{option.title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{option.body}</span>
            </button>
          );
        })}
      </div>
      {autoThemes !== "off" ? (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
          {coming.map((w) => {
            const on = !mutedOccasions.includes(w.id);
            return (
              <li key={w.id + w.day} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(OCCASIONS[w.id].name)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {w.from <= today
                      ? t("On now, until {to}", { to: dayText(w.to) })
                      : t("{from} to {to}", { from: dayText(w.from), to: dayText(w.to) })}
                  </span>
                </span>
                <a
                  href={`${ROUTES.publicMenu(restaurant.slug)}?occasion=${w.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-brand-ink hover:underline"
                >
                  {t("Preview")}
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
                <Switch
                  checked={on}
                  disabled={saving}
                  aria-label={t(OCCASIONS[w.id].name)}
                  onCheckedChange={() =>
                    void save(autoThemes, on ? [...mutedOccasions, w.id] : mutedOccasions.filter((id) => id !== w.id))
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
