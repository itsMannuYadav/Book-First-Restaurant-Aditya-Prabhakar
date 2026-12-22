import type { PlatformPatch } from "@/app/api/admin/platform/route";
import { parsePlatformSettings, type PlatformSettings } from "@/lib/platform/settings";
import { isMissingSql, patchServerSettings, readServerSettings } from "@/lib/platform/server";
import { AI_DAY_KEY, dailyCap } from "@/lib/security/limits";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { DbError, throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";

export type AdminPlatform = {
  settings: PlatformSettings;
  /** Dish id → how many dishes on real menus use our photo. */
  photoUse: Record<string, number>;
  ai: { keySet: boolean; used: number; limit: number; ownLimit: number | null; resetsAt: string | null };
  /** False until the newest SQL file has been run. */
  ready: boolean;
};

export async function adminPlatform(): Promise<AdminPlatform> {
  const db = getServiceClient();
  const [settings, use, count] = await Promise.all([
    readServerSettings(),
    db.rpc("library_photo_use"),
    db.from("rate_limits").select("count, reset_at").eq("key", AI_DAY_KEY).maybeSingle(),
  ]);
  if (!isMissingSql(use.error?.code)) throwIfError(use.error);
  if (!isMissingSql(count.error?.code)) throwIfError(count.error);

  const photoUse: Record<string, number> = {};
  for (const row of (use.data ?? []) as Array<{ image_url: string; dishes: number }>) {
    const id = /^\/dishes\/([a-z0-9-]+)\.webp$/.exec(row.image_url)?.[1];
    if (id) photoUse[id] = Number(row.dishes);
  }
  const { aiDailyLimit, ready, ...rest } = settings;
  const limit = dailyCap(aiDailyLimit);
  const running = count.data && Date.parse(count.data.reset_at) > Date.now() ? count.data : null;
  return {
    settings: rest,
    photoUse,
    ai: {
      keySet: Boolean(process.env.ANTHROPIC_API_KEY),
      // The counter stops one past the limit; that one was refused.
      used: Math.min(Number(running?.count ?? 0), limit),
      limit,
      ownLimit: aiDailyLimit,
      resetsAt: running ? new Date(running.reset_at).toISOString() : null,
    },
    ready,
  };
}

const toggled = <T extends string>(list: readonly T[], id: T, on: boolean): T[] =>
  on ? [...new Set([...list, id])] : list.filter((other) => other !== id);

/** Applies one change and returns its name for the activity log. */
export async function adminPatchPlatform(patch: PlatformPatch): Promise<string> {
  if ("scanOn" in patch) {
    await patchServerSettings("public", patch);
    return "platform.ai";
  }
  if ("autoApprove" in patch) {
    await patchServerSettings("public", patch);
    return "platform.approval";
  }
  if ("aiDailyLimit" in patch) {
    await patchServerSettings("private", patch);
    return "platform.ai";
  }
  if ("looksOn" in patch) {
    await patchServerSettings("public", patch);
    return "platform.looks";
  }
  const now = await readServerSettings();
  if ("hidePhoto" in patch) {
    await patchServerSettings("public", { hiddenPhotos: toggled(now.hiddenPhotos, patch.hidePhoto, patch.hidden) });
    return "platform.photos";
  }
  if ("muteOccasion" in patch) {
    // Parsed again so only known festivals are ever stored.
    const { mutedOccasions } = parsePlatformSettings({
      mutedOccasions: toggled<string>(now.mutedOccasions, patch.muteOccasion, patch.muted),
    });
    await patchServerSettings("public", { mutedOccasions });
    return "platform.looks";
  }
  const occasionDays = { ...now.occasionDays };
  if (patch.day === null) delete occasionDays[patch.occasionKey];
  else occasionDays[patch.occasionKey] = patch.day;
  await patchServerSettings("public", { occasionDays });
  return "platform.looks";
}

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Saves (or with null, removes) the team's own photo for a dish. */
export async function adminSetLibraryPhoto(
  dishId: string,
  file: { bytes: Buffer; type: keyof typeof EXTENSION } | null,
): Promise<void> {
  const now = await readServerSettings();
  if (!now.ready) {
    throw new DbError("Run 20261223000000_platform_settings.sql in Supabase first, then try again.");
  }
  const bucket = getServiceClient().storage.from(STORAGE_BUCKET);
  const photos = { ...now.photos };
  const old = photos[dishId];
  delete photos[dishId];
  if (file) {
    // A new name each time: browsers may keep the old address for a year.
    const path = `library/${dishId}-${Date.now().toString(36)}.${EXTENSION[file.type]}`;
    const { error } = await bucket.upload(path, file.bytes, { contentType: file.type, cacheControl: "31536000" });
    if (error) throw error;
    photos[dishId] = bucket.getPublicUrl(path).data.publicUrl;
  }
  await patchServerSettings("public", {
    photos,
    // Uploading a photo for a hidden dish means it should be seen again.
    ...(file ? { hiddenPhotos: toggled(now.hiddenPhotos, dishId, false) } : {}),
  });
  const oldPath = old?.split(`/${STORAGE_BUCKET}/`)[1];
  if (oldPath?.startsWith("library/")) await bucket.remove([oldPath]);
}
