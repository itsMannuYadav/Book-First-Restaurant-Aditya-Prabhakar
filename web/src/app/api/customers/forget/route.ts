import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, OwnerAuthError, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

const bodySchema = z.object({ restaurantId: z.string().min(1).max(128), phone: z.string().regex(/^[1-9]\d{9,14}$/) });

/** A guest asked to be deleted: their name and number leave the list, bills and orders. */
export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    // The list belongs to the owner and managers, who also have the menu.
    if (actor.staff && !actor.modules.menu) throw new OwnerAuthError("Only the owner or a manager can change customers.", 403);
    const body = bodySchema.parse(await request.json());
    const { forgetCustomer } = await import("@/lib/pos/server");
    await forgetCustomer(actor, body.restaurantId, body.phone);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
