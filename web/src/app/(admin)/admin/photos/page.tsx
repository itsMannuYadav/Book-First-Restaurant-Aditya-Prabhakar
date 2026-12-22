"use client";

import { useMemo, useRef, useState } from "react";
import { Camera, Eye, EyeOff, ImageOff, Loader2, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATALOG_CATEGORIES, CATALOG_DISHES, type CatalogDish } from "@/data/dish-catalog";
import { PlatformGate } from "@/features/admin/components/platform-gate";
import { useAdminPlatform } from "@/features/admin/hooks/use-admin-platform";
import type { AdminPlatform } from "@/lib/admin/platform-server";
import { catalogPhoto, dishPhotoUrl, shownPhoto } from "@/lib/menu/dish-photos";
import { compressDishPhoto } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";

type Filter = "all" | "used" | "missing" | "hidden" | "ours";

/** The photo itself, even when hidden, so the team can see what it hid. */
const photoOf = (dish: CatalogDish, { settings }: AdminPlatform) =>
  shownPhoto(dishPhotoUrl(dish.id), { photos: settings.photos, hiddenPhotos: [] });

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export default function AdminPhotosPage() {
  const { data, error, saving, send, patch } = useAdminPlatform();
  return (
    <div>
      <PageHeader
        title="Dish photos"
        description="The photos owners get for free. Changes show on every menu that uses the photo."
      />
      <PlatformGate data={data} error={error}>
        {(ready) => <PhotoLibrary data={ready} saving={saving} send={send} patch={patch} />}
      </PlatformGate>
    </div>
  );
}

function PhotoLibrary({
  data,
  saving,
  send,
  patch,
}: { data: AdminPlatform } & Pick<ReturnType<typeof useAdminPlatform>, "saving" | "send" | "patch">) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<CatalogDish | null>(null);
  const [preparing, setPreparing] = useState(false);

  const { settings, photoUse } = data;
  const tests: Record<Filter, (dish: CatalogDish) => boolean> = useMemo(
    () => ({
      all: () => true,
      used: (dish) => Boolean(photoUse[dish.id]),
      missing: (dish) => !photoOf(dish, data),
      hidden: (dish) => settings.hiddenPhotos.includes(dish.id),
      ours: (dish) => Object.hasOwn(settings.photos, dish.id),
    }),
    [data, settings, photoUse],
  );
  const filters: Array<{ id: Filter; label: string }> = [
    { id: "all", label: "All" },
    { id: "used", label: "On menus" },
    { id: "missing", label: "No photo" },
    { id: "hidden", label: "Hidden" },
    { id: "ours", label: "Added by us" },
  ];
  const live = CATALOG_DISHES.filter((dish) => catalogPhoto(dish.id, settings)).length;
  const search = query.trim().toLowerCase();
  const shown = CATALOG_DISHES.filter(
    (dish) =>
      tests[filter](dish) &&
      (!search || [dish.name, ...dish.aliases].some((name) => name.toLowerCase().includes(search))),
  );

  async function upload(file: File | undefined) {
    if (!file || !target) return;
    setPreparing(true);
    try {
      const data64 = await toBase64(await compressDishPhoto(file));
      await send(
        target.id,
        "/api/admin/platform/photos",
        { method: "POST", body: JSON.stringify({ dishId: target.id, data: data64 }) },
        `${target.name} photo saved`,
      );
    } catch {
      toast.error("That photo couldn’t be read. Try a JPG.");
    } finally {
      setPreparing(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return (
    <>
      <p className="mt-6 text-sm text-muted-foreground">
        <strong className="text-foreground">{live}</strong> of {CATALOG_DISHES.length} dishes have a photo. Only upload photos you
        took or have the right to use.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            className="pl-10"
            value={query}
            placeholder="Search dishes"
            aria-label="Search dishes"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          {filters.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30 pointer-coarse:py-2.5",
                filter === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30",
              )}
            >
              {label} <span className="tabular-nums opacity-75">{CATALOG_DISHES.filter(tests[id]).length}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
          {search ? "No dish matches that." : "Nothing here."}
        </p>
      ) : null}

      {CATALOG_CATEGORIES.map((category) => {
        const dishes = shown.filter((dish) => dish.categoryId === category.id);
        if (!dishes.length) return null;
        return (
          <section key={category.id} className="mt-8" aria-labelledby={`photos-${category.id}`}>
            <h2 id={`photos-${category.id}`} className="text-lg font-semibold text-foreground">
              {category.name}
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {dishes.map((dish) => {
                const photo = photoOf(dish, data);
                const hidden = settings.hiddenPhotos.includes(dish.id);
                const ours = Object.hasOwn(settings.photos, dish.id);
                const used = photoUse[dish.id] ?? 0;
                const busy = saving === dish.id || (preparing && target?.id === dish.id);
                return (
                  <li key={dish.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="relative aspect-4/3 bg-muted">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element -- static or storage photo, lazy
                        <img
                          src={photo}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className={cn("size-full object-cover", hidden && "opacity-35 grayscale")}
                        />
                      ) : (
                        <span className="grid size-full place-items-center text-muted-foreground">
                          <ImageOff className="size-6" aria-hidden />
                        </span>
                      )}
                      {hidden || ours ? (
                        <span className="absolute top-2 left-2 rounded-full bg-foreground/85 px-2 py-0.5 text-xs font-semibold text-background">
                          {hidden ? "Hidden" : "Added by us"}
                        </span>
                      ) : null}
                      {busy ? (
                        <span className="absolute inset-0 grid place-items-center bg-white/60">
                          <Loader2 className="size-6 animate-spin" aria-label="Saving" />
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-3">
                      <p className="flex-1 text-sm">
                        <span className="block leading-snug font-semibold text-foreground">{dish.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {!photo ? "No photo yet" : used ? `On ${used} ${used === 1 ? "dish" : "dishes"}` : "Not used yet"}
                        </span>
                      </p>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 min-w-0 flex-1"
                          disabled={busy}
                          aria-label={`${photo ? "Replace" : "Add"} ${dish.name} photo`}
                          onClick={() => {
                            setTarget(dish);
                            fileInput.current?.click();
                          }}
                        >
                          <Camera className="size-3.5" aria-hidden />
                          {photo ? "Replace" : "Add"}
                        </Button>
                        {ours ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            disabled={busy}
                            title="Remove our upload"
                            aria-label={`Remove our ${dish.name} upload`}
                            onClick={() =>
                              void send(dish.id, `/api/admin/platform/photos?dishId=${dish.id}`, { method: "DELETE" }, "Upload removed")
                            }
                          >
                            <RotateCcw className="size-3.5" aria-hidden />
                          </Button>
                        ) : null}
                        {photo ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="outline"
                            disabled={busy}
                            title={hidden ? "Show again" : "Hide everywhere"}
                            aria-label={hidden ? `Show ${dish.name} photo again` : `Hide ${dish.name} photo everywhere`}
                            onClick={() =>
                              void patch(
                                dish.id,
                                { hidePhoto: dish.id, hidden: !hidden },
                                hidden ? `${dish.name} photo is back` : `${dish.name} photo hidden everywhere`,
                              )
                            }
                          >
                            {hidden ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Photo file"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
    </>
  );
}
