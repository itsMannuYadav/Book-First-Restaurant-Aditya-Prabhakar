"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { buttonVariants } from "@/components/ui/button";
import { uploadMenuItemPhoto } from "@/lib/supabase/storage";
import { getErrorMessage } from "@/lib/supabase/errors";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

/** Dish photo picker: takes a phone photo, shrinks it, uploads, shows a preview. */
export function DishPhotoField({
  restaurantId,
  value,
  onChange,
}: {
  restaurantId: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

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
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-foreground/20 bg-foreground/[0.03] text-muted-foreground"
          aria-label={value ? t("Change photo") : t("Add photo")}
        >
          {uploading ? (
            <Loader2 className="size-5 animate-spin" />
          ) : value ? (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage URL
            <img src={value} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-5" />
          )}
        </button>
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>{t("Take a photo or pick one from your phone. We shrink it so the menu stays fast.")}</p>
          {value ? (
            <button
              type="button"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-7 px-2 text-destructive")}
              onClick={() => onChange("")}
            >
              {t("Remove photo")}
            </button>
          ) : null}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
    </div>
  );
}
