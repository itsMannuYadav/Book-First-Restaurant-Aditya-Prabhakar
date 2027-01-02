import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

/** How many bills can still be sent on WhatsApp. null: not available to this account. */
export async function GET(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const { messagesLeft } = await import("@/lib/whatsapp/guest-server");
    return NextResponse.json({ left: await messagesLeft(actor) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
