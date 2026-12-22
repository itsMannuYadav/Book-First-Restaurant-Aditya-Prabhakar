import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DEFAULT_PLATFORM } from "@/lib/platform/settings";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { readPublicMenu } from "@/lib/supabase/public-menu";
import { pageShowsMenu, type MenuCheck } from "@/lib/menu/menu-check";

const PATIENCE_MS = 8000;

/**
 * Opens a menu the way a guest's phone does: the data with a guest's rights,
 * then the page itself. A status of 200 proves nothing, so it looks for a dish.
 */
export async function checkMenu(origin: string, slug: string): Promise<MenuCheck | null> {
  const signal = AbortSignal.timeout(PATIENCE_MS);
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal, cache: "no-store" }) },
  });
  let dishes: string[];
  try {
    const menu = await readPublicMenu(db, slug, Promise.resolve(DEFAULT_PLATFORM));
    // Draft, switched off or gone: guests aren't meant to see it.
    if (!menu || menu.restaurant.status !== "published") return null;
    dishes = menu.categories.flatMap((category) => category.items).slice(0, 5).map((item) => item.name);
  } catch (err) {
    console.error("[menu check]", slug, err instanceof Error ? err.message : err);
    return { slug, ok: false, problem: "data" };
  }
  try {
    const page = await fetch(`${origin}/m/${encodeURIComponent(slug)}`, { signal, cache: "no-store", headers: { "user-agent": "MyMenu-menu-check" } });
    // The host's bot protection stopped us, not the menu. The data was fine.
    if (page.headers.has("x-vercel-mitigated") || page.status === 401 || page.status === 403 || page.status === 429) return { slug, ok: true };
    if (page.ok && pageShowsMenu(await page.text(), dishes)) return { slug, ok: true };
    console.error("[menu check]", slug, "page", page.status);
  } catch (err) {
    console.error("[menu check]", slug, err instanceof Error ? err.message : err);
  }
  return { slug, ok: false, problem: "page" };
}

/** A few live menus, the ones changed last first. */
export async function someLiveMenus(): Promise<string[]> {
  const { getServiceClient } = await import("@/lib/supabase/server");
  const { data, error } = await getServiceClient()
    .from("restaurants")
    .select("slug")
    .eq("status", "published")
    .eq("menu_public_enabled", true)
    .order("updated_at", { ascending: false })
    .limit(3);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => String((row as { slug: string }).slug));
}
