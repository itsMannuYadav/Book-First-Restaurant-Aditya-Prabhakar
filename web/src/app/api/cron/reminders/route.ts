import { NextResponse } from "next/server";
import { fromCron, remindersByEmail, remindersByWhatsApp } from "@/lib/reminders/channels";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Started by Vercel at 04:30 UTC, ten in the morning in India. */
export async function GET(request: Request) {
  if (!fromCron(request)) return new NextResponse(null, { status: 401 });
  if (!isServerConfigured() || (!remindersByEmail() && !remindersByWhatsApp())) return NextResponse.json({ ok: true, skipped: "reminders aren't set up" });
  const { sendOwnerReminders } = await import("@/lib/reminders/send-server");
  const { tellTeamWhoIsBusy } = await import("@/lib/whatsapp/team-alert");
  const [result] = await Promise.all([sendOwnerReminders(), tellTeamWhoIsBusy().catch((err) => console.error("[busy alert]", err))]);
  return NextResponse.json({ ok: result.failed === 0, ...result }, { status: result.failed ? 500 : 200 });
}
