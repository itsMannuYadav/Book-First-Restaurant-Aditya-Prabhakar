"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Images, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { uploadMenuItemPhoto } from "@/lib/supabase/storage";
import { getErrorMessage } from "@/lib/supabase/errors";
import { matchDishPhoto, shownPhoto } from "@/lib/menu/dish-photos";
import { usePlatform } from "@/lib/platform/use-platform";
import { isLibraryPhoto } from "@/lib/menu/image-url";
import { DishPhotoPicker } from "@/features/menu-items/components/dish-photo-picker";
import { t } from "@/lib/i18n/owner";

/**
 * Dish photo: one of ours is added by itself when we know the dish. The owner
 * can upload their own (shrunk first), choose another of ours, or remove it.
 */
export function DishPhotoField({
  restaurantId,
  dishName,
  tags,
  value: saved,
  onChange,
}: {
  restaurantId: string;
  dishName: string;
  tags: string[];
  value: string;
  onChange: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [picking, setPicking] = useState(false);
  const platform = usePlatform();
  const shown = shownPhoto(saved, platform);
  const value = shown ? saved : "";
  const ours = isLibraryPhoto(value);
  const suggestion = value ? null : matchDishPhoto(dishName, tags, platform);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      onChange(await uploadMenuItemPhoto(restaurantId, file));
    } catch (err) {
      toast.error(err instanceof Error && !("code" in err) ? t(err.message) : getErrorMessage(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <Label>{t("Dish photo")}</Label>
      <div className="flex items-start gap-3.5">
        <button
          type="button"
          onClick={() => (value ? setPicking(true) : inputRef.current?.click())}
          disabled={uploading}
          className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-foreground/20 bg-muted text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
          aria-label={value ? t("Change photo") : t("Add photo")}
        >
          {uploading ? (
            <Loader2 className="size-5 animate-spin" />
          ) : value ? (
            // eslint-disable-next-line @next/next/no-img-element -- storage or library photo
            <img src={shown} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-6" />
          )}
        </button>
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {ours
              ? t("We added this photo for you. Got your own? Guests love the real thing.")
              : value
                ? t("Your photo. Looking good!")
                : t("Dishes with a photo get noticed first. Upload yours, or use one of ours.")}
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestion ? (
              <Button type="button" size="sm" onClick={() => onChange(suggestion.url)}>
                <Sparkles className="size-3.5" aria-hidden />
                {t("Use our {dish} photo", { dish: suggestion.dish.name })}
              </Button>
            ) : null}
            <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
              <Camera className="size-3.5" aria-hidden />
              {t("Upload mine")}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => setPicking(true)}>
              <Images className="size-3.5" aria-hidden />
              {ours ? t("Choose another") : t("Choose from ours")}
            </Button>
            {value ? (
              <Button type="button" size="sm" variant="ghost" className="text-red-700" onClick={() => onChange("")}>
                {t("Remove photo")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      {picking ? (
        <DishPhotoPicker
          dishName={dishName}
          tags={tags}
          value={value}
          onPick={(url) => {
            onChange(url);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}
