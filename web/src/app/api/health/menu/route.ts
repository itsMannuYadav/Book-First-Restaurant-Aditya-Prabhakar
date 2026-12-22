import { NextResponse } from "next/server";
import { z } from "zod";
import type { MenuCheck } from "@/lib/menu/menu-check";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const slugSchema = z.string().regex(/^[a-z0-9-]{1,80}$/);
/** Asking again within this time gives the same answer, however many ask. */
const KEEP_MS = 60_000;
const recent = new Map<string, { at: number; answer: Promise<MenuCheck[]> }>();

/**
 * Do guest menus open? One menu with ?slug=, otherwise the ones changed last.
 * 200 when all do, 503 when one doesn't, so any monitor can watch it.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const asked = url.searchParams.get("slug");
  if (asked !== null && !slugSchema.safeParse(asked).success) return NextResponse.json({ ok: false }, { status: 400 });
  if (!isServerConfigured()) return NextResponse.json({ ok: false, problem: "setup" }, { status: 503 });

  const key = asked ?? "";
  let kept = recent.get(key);
  if (!kept || Date.now() - kept.at > KEEP_MS) {
    if (recent.size > 500) recent.clear();
    kept = { at: Date.now(), answer: check(url.origin, asked) };
    recent.set(key, kept);
  }
  try {
    const checks = await kept.answer;
    const broken = checks.filter((c) => !c.ok);
    return NextResponse.json({ ok: broken.length === 0, checked: checks.length, broken }, { status: broken.length ? 503 : 200, headers: { "cache-control": "no-store" } });
  } catch (err) {
    recent.delete(key);
    console.error("[menu check]", err);
    return NextResponse.json({ ok: false, problem: "database" }, { status: 503 });
  }
}

async function check(origin: string, slug: string | null): Promise<MenuCheck[]> {
  const { checkMenu, someLiveMenus } = await import("@/lib/menu/menu-check-server");
  const slugs = slug ? [slug] : await someLiveMenus();
  return (await Promise.all(slugs.map((s) => checkMenu(origin, s)))).filter((c) => c !== null);
}
