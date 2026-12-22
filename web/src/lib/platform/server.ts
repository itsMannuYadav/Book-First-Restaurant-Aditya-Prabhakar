import { DEFAULT_PLATFORM, parsePlatformSettings, type PlatformSettings } from "@/lib/platform/settings";
import { getServiceClient } from "@/lib/supabase/server";
import { DbError, throwIfError } from "@/lib/supabase/rows";

export type ServerSettings = PlatformSettings & {
  /** The team's daily cap on AI requests, or null for the server's default. */
  aiDailyLimit: number | null;
  /** False until 20261223000000_platform_settings.sql has been run. */
  ready: boolean;
};

const NOT_RUN = new Set(["42P01", "PGRST205", "PGRST202", "42883"]);
export const isMissingSql = (code?: string) => Boolean(code && NOT_RUN.has(code));

export async function readServerSettings(): Promise<ServerSettings> {
  const { data, error } = await getServiceClient().from("platform_settings").select("key, value");
  if (isMissingSql(error?.code)) return { ...DEFAULT_PLATFORM, aiDailyLimit: null, ready: false };
  throwIfError(error);
  const byKey = new Map((data ?? []).map((row) => [row.key, row.value as Record<string, unknown>]));
  const limit = Number(byKey.get("private")?.aiDailyLimit);
  return {
    ...parsePlatformSettings(byKey.get("public")),
    aiDailyLimit: Number.isInteger(limit) && limit > 0 ? limit : null,
    ready: true,
  };
}

let cached: { at: number; value: ServerSettings } | null = null;

/** For request handling: at most 30 seconds old, and defaults if it can't be read. */
export async function cachedServerSettings(): Promise<ServerSettings> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  try {
    cached = { at: Date.now(), value: await readServerSettings() };
    return cached.value;
  } catch (err) {
    console.error("[platform settings]", err instanceof Error ? err.message : err);
    return cached?.value ?? { ...DEFAULT_PLATFORM, aiDailyLimit: null, ready: false };
  }
}

export async function patchServerSettings(key: "public" | "private", patch: Record<string, unknown>): Promise<void> {
  const { error } = await getServiceClient().rpc("patch_platform_settings", { p_key: key, p_patch: patch });
  if (isMissingSql(error?.code)) {
    throw new DbError("Run 20261223000000_platform_settings.sql in Supabase first, then try again.", error?.code);
  }
  throwIfError(error);
  cached = null;
}
