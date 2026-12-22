import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { appOrderStatusSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

/** Moves on an order that Zomato or Swiggy sent, and tells them. */
export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "orders");
    const body = appOrderStatusSchema.parse(await request.json());
    const { moveAppOrder } = await import("@/lib/channels/server");
    await moveAppOrder(actor, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
