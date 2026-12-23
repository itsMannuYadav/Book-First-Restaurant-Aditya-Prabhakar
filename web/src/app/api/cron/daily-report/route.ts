import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Started by Vercel at 19:00 UTC, half past midnight in India. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) return new NextResponse(null, { status: 401 });

  const { emailConfigured, sendAll } = await import("@/lib/reports/daily-email-server");
  if (!isServerConfigured() || !emailConfigured()) return NextResponse.json({ ok: true, skipped: "email isn't set up" });
  const result = await sendAll();
  return NextResponse.json({ ok: result.failed === 0, ...result }, { status: result.failed ? 500 : 200 });
}
