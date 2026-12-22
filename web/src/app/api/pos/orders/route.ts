import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { staffOrderSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "orders");
    const body = staffOrderSchema.parse(await request.json());
    const { placeStaffOrder } = await import("@/lib/pos/server");
    return NextResponse.json({ order: await placeStaffOrder(actor, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
