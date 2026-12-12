import { requireSupabase } from "@/lib/supabase/require";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { throwIfError } from "@/lib/supabase/rows";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const EXTENSIONS = ["jpg", "png", "webp", "gif"] as const;

function extensionFor(type: string): string {
  switch (type) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return "jpg";
  }
}

export function validateRestaurantImage(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return "Use a JPG, PNG, WebP, or GIF image.";
  }
  if (file.size > MAX_LOGO_BYTES) {
    return "Image must be 2 MB or smaller.";
  }
  return null;
}

/** Upload the restaurant logo to Supabase Storage and return its public URL. */
export async function uploadRestaurantLogo(
  restaurantId: string,
  file: File,
): Promise<string> {
  const validationError = validateRestaurantImage(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const path = `restaurants/${restaurantId}/logo.${extensionFor(file.type)}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: true,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  // Same path on every upload — bust caches so the new logo shows at once.
  return `${data.publicUrl}?v=${Date.now().toString(36)}`;
}

/** Best-effort delete of previous logo files (ignores missing objects). */
export async function deleteRestaurantLogo(
  restaurantId: string,
): Promise<void> {
  try {
    const { error } = await requireSupabase()
      .storage.from(STORAGE_BUCKET)
      .remove(EXTENSIONS.map((ext) => `restaurants/${restaurantId}/logo.${ext}`));
    throwIfError(error);
  } catch {
    // ignore — clearing the restaurant field is enough for the UI
  }
}
