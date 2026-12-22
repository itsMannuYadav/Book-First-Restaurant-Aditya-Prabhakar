"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { matchDishPhoto, shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import { addMissingPhotos } from "@/lib/supabase/menu-items";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import type { MenuItemRecord } from "@/types";

/** One tap gives every photo-less dish we recognise a photo from our library. */
export function AddPhotosBar({
  items,
  onAdded,
}: {
  items: MenuItemRecord[];
  onAdded: () => Promise<void>;
}) {
  const platform = usePlatform();
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState(false);
  const found = useMemo(
    () =>
      items.flatMap((item) => {
        const photo = shownPhoto(item.imageUrl, platform) ? null : matchDishPhoto(item.name, item.tags, platform);
        return photo ? [{ id: item.id, url: photo.url }] : [];
      }),
    [items, platform],
  );
  if (hidden || found.length === 0) return null;

  async function add() {
    setSaving(true);
    try {
      await addMissingPhotos(found);
      toast.success(
        found.length === 1 ? t("Photo added to 1 dish") : t("Photos added to {n} dishes", { n: found.length }),
      );
      await onAdded();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4">
      <span className="flex -space-x-3" aria-hidden>
        {[...new Set(found.map((f) => f.url))].slice(0, 3).map((url) => (
          // eslint-disable-next-line @next/next/no-img-element -- small static photo
          <img key={url} src={shownPhoto(url, platform)} alt="" className="size-11 rounded-full border-2 border-card object-cover" />
        ))}
      </span>
      <p className="min-w-0 flex-1 basis-52 text-sm">
        <span className="font-semibold">
          {found.length === 1
            ? t("We have a photo for 1 of your dishes.")
            : t("We have photos for {n} of your dishes.", { n: found.length })}
        </span>{" "}
        <span className="text-muted-foreground">{t("Add them now, swap in your own any time.")}</span>
      </p>
      <div className="flex gap-2">
        <Button variant="ghost" disabled={saving} onClick={() => setHidden(true)}>
          {t("Not now")}
        </Button>
        <Button disabled={saving} onClick={() => void add()}>
          <Sparkles className="size-4" aria-hidden />
          {saving ? t("Adding…") : t("Add photos")}
        </Button>
      </div>
    </div>
  );
}
