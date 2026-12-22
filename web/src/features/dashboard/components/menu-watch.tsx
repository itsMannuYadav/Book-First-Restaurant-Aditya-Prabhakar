"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { t } from "@/lib/i18n/owner";

const EVERY_MS = 10 * 60_000;
const AGAIN_MS = 70_000;

/**
 * Tries the restaurant's own guest menu while the dashboard is open, and says
 * so when guests can't open it. Two failures in a row, so a blip stays quiet.
 */
export function MenuWatch() {
  const { restaurant } = useOwnerRestaurant();
  const slug = restaurant?.status === "published" && restaurant.menuPublicEnabled !== false ? restaurant.slug : null;
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let timer = 0;
    let closed = false;
    let failures = 0;
    const look = async () => {
      let ok = true;
      try {
        const response = await fetch(`/api/health/menu?slug=${encodeURIComponent(slug)}`, { cache: "no-store" });
        // Only a clear "it doesn't open" counts, not a bad connection here.
        if (response.status === 503) ok = ((await response.json()) as { ok?: boolean }).ok !== false;
      } catch {
        return next(EVERY_MS);
      }
      if (closed) return;
      failures = ok ? 0 : failures + 1;
      setBroken(failures >= 2 ? slug : null);
      next(ok ? EVERY_MS : AGAIN_MS);
    };
    const next = (ms: number) => {
      if (!closed) timer = window.setTimeout(() => void look(), ms);
    };
    next(5_000);
    return () => {
      closed = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  if (!slug || broken !== slug) return null;
  return (
    <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold">{t("Guests can’t open your menu right now")}</p>
        <p className="text-sm">
          {t("We tried it like a guest’s phone does, and no dishes came up. Take orders under Tables until it’s back, and tell My Menu support.")}{" "}
          <a href={ROUTES.publicMenu(slug)} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
            {t("Try it yourself")}
          </a>
        </p>
      </div>
    </div>
  );
}
