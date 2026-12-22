"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { searchDishPhotos, shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

/** Choose one of our photos. Opens on the closest matches to the dish. */
export function DishPhotoPicker({
  dishName,
  tags,
  value,
  onPick,
  onClose,
}: {
  dishName: string;
  tags: string[];
  value: string;
  onPick: (url: string) => void;
  onClose: () => void;
}) {
  const platform = usePlatform();
  const [query, setQuery] = useState("");
  const photos = useMemo(
    () => searchDishPhotos(query.trim() || dishName, { tags, limit: 300, library: platform }),
    [query, dishName, tags, platform],
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-border p-4 sm:p-5">
          <DialogTitle>{t("Choose a photo")}</DialogTitle>
          <DialogDescription>
            {t("Free to use on your menu. Your own photo is always best, so swap it when you have one.")}
          </DialogDescription>
          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              className="pl-10"
              value={query}
              placeholder={t("Search photos, e.g. biryani")}
              aria-label={t("Search photos")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {photos.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
              {photos.map(({ dish, url }) => (
                <li key={dish.id}>
                  <button
                    type="button"
                    aria-pressed={url === value}
                    onClick={() => onPick(url)}
                    className="group block w-full rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- small static photo, lazy */}
                    <img
                      src={shownPhoto(url, platform)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        "aspect-square w-full rounded-xl bg-muted object-cover outline-offset-2",
                        url === value ? "outline-3 outline-primary" : "group-hover:opacity-90",
                      )}
                    />
                    <span className="mt-1 line-clamp-2 px-0.5 text-xs leading-tight font-medium">{dish.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-10 text-center text-sm text-muted-foreground">
              {t("No photo matches that. Try a simpler word, or upload your own.")}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
