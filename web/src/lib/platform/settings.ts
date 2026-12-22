import { safeImageUrl } from "@/lib/menu/image-url";
import { isOccasionId, type OccasionId } from "@/lib/menu/occasions";

/**
 * What the team controls from the admin console and every page needs to know.
 * Anything missing or odd falls back to "everything on", so a menu never
 * breaks because of these settings.
 */
export type PlatformSettings = {
  /** Library photos taken down everywhere, by dish id. */
  hiddenPhotos: string[];
  /** Photos the team uploaded, by dish id. They replace the built-in one. */
  photos: Record<string, string>;
  /** Festival and season looks, for every restaurant. */
  looksOn: boolean;
  mutedOccasions: OccasionId[];
  /** Corrected festival dates: "eid-2027" → "2027-03-11". */
  occasionDays: Record<string, string>;
  /** Menu scan for owners. */
  scanOn: boolean;
  /** New restaurants may publish at once, without the team approving them first. */
  autoApprove: boolean;
};

export const DEFAULT_PLATFORM: PlatformSettings = {
  hiddenPhotos: [],
  photos: {},
  looksOn: true,
  mutedOccasions: [],
  occasionDays: {},
  scanOn: true,
  autoApprove: false,
};

export const DISH_ID = /^[a-z0-9-]{1,80}$/;

const entries = (value: unknown): Array<[string, unknown]> =>
  value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];

/** "2027-03-11" is real, "2027-02-31" is not. */
export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value);
}

/** A corrected date must name a festival and stay inside the year it is for. */
export function isOccasionDay(key: string, day: unknown): day is string {
  const match = /^([a-z]+)-(\d{4})$/.exec(key);
  return Boolean(match && isOccasionId(match[1]) && isIsoDay(day) && day.startsWith(match[2]));
}

export function parsePlatformSettings(raw: unknown): PlatformSettings {
  const value = Object.fromEntries(entries(raw));
  return {
    hiddenPhotos: Array.isArray(value.hiddenPhotos)
      ? value.hiddenPhotos.filter((id): id is string => typeof id === "string" && DISH_ID.test(id))
      : [],
    photos: Object.fromEntries(
      entries(value.photos).flatMap(([id, url]) => {
        const safe = DISH_ID.test(id) ? safeImageUrl(url) : undefined;
        return safe ? [[id, safe]] : [];
      }),
    ),
    looksOn: value.looksOn !== false,
    mutedOccasions: Array.isArray(value.mutedOccasions) ? value.mutedOccasions.filter(isOccasionId) : [],
    occasionDays: Object.fromEntries(
      entries(value.occasionDays).filter((entry): entry is [string, string] => isOccasionDay(...entry)),
    ),
    scanOn: value.scanOn !== false,
    autoApprove: value.autoApprove === true,
  };
}
