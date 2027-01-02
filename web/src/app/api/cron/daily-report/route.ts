import { NextResponse } from "next/server";
import { fromCron } from "@/lib/reminders/channels";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Started by Vercel at 19:00 UTC, half past midnight in India. */
export async function GET(request: Request) {
  if (!fromCron(request)) return new NextResponse(null, { status: 401 });

  const { emailConfigured, sendAll } = await import("@/lib/reports/daily-email-server");
  if (!isServerConfigured() || !emailConfigured()) return NextResponse.json({ ok: true, skipped: "email isn't set up" });
  const result = await sendAll();
  return NextResponse.json({ ok: result.failed === 0, ...result }, { status: result.failed ? 500 : 200 });
}
