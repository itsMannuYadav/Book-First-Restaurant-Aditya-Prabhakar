import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, OwnerAuthError, requireOwnerModule } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";

const bodySchema = z.object({
  phone: z.string().trim().min(1).max(20),
  /** The guest said yes. Meta requires it. */
  agreed: z.literal(true),
});

/** Sends the bill to the guest from our WhatsApp number. */
export async function POST(request: Request, context: { params: Promise<{ billId: string }> }) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const { billId } = await context.params;
    const { phone } = bodySchema.parse(await request.json());
    const limit = await takeLimit(limitKey("guest-bill", actor.accountUid), 120, 60 * 60);
    if (!limit.ok) throw new OwnerAuthError("Too many tries. Try again in an hour.", 429);
    const { sendGuestBill } = await import("@/lib/whatsapp/guest-server");
    return NextResponse.json({ left: await sendGuestBill(actor, billId, phone) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
