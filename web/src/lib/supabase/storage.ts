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

/** Shrink a phone photo (often 4–8 MB) to a ~1200px JPEG before upload. */
export async function compressDishPhoto(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Upload a dish photo and return its public download URL. */
export async function uploadMenuItemPhoto(
  restaurantId: string,
  file: File,
): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Use a JPG, PNG, WebP, or GIF image.");
  }
  const blob = await compressDishPhoto(file);
  if (blob.size > MAX_LOGO_BYTES) {
    throw new Error("Image must be 2 MB or smaller.");
  }
  const supabase = requireSupabase();
  const id = Math.random().toString(36).slice(2, 10);
  const path = `restaurants/${restaurantId}/items/${Date.now()}-${id}.jpg`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, blob, {
    contentType: blob.type || "image/jpeg",
    cacheControl: "31536000",
  });
  if (error) throw error;
  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}
