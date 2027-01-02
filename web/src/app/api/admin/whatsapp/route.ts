import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin/auth";

export const runtime = "nodejs";

/** Bills sent to guests on WhatsApp this month, by owner. */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const { guestMessagesOn, messageUse } = await import("@/lib/whatsapp/guest-server");
    return NextResponse.json({ on: guestMessagesOn(), owners: await messageUse() });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
