import { createClient } from "@supabase/supabase-js";
import { DEFAULT_PLATFORM, parsePlatformSettings, type PlatformSettings } from "@/lib/platform/settings";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";
import { readPublicMenu } from "@/lib/supabase/public-menu";
import type { PublicMenuData } from "@/types";

export type FirstMenu = { menu: PublicMenuData; platform: PlatformSettings };

/** Past this the page goes out without the menu and the phone loads it itself. */
const PATIENCE_MS = 3000;

/**
 * The menu for the first paint, read as a guest so drafts stay private.
 * Null (missing, draft, slow or failed) means the browser tries on its own:
 * a signed-in owner may still see their draft there.
 */
export async function firstMenu(slug: string): Promise<FirstMenu | null> {
  if (!isSupabaseConfigured()) return null;
  const signal = AbortSignal.timeout(PATIENCE_MS);
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal, cache: "no-store" }) },
  });
  const settings = (async () => {
    const { data } = await db.from("platform_settings").select("value").eq("key", "public").maybeSingle();
    return data ? parsePlatformSettings(data.value) : DEFAULT_PLATFORM;
  })();
  try {
    const menu = await readPublicMenu(db, slug, settings);
    return menu && { menu, platform: await settings };
  } catch (err) {
    console.warn("[guest menu]", err instanceof Error ? err.message : err);
    return null;
  }
}
