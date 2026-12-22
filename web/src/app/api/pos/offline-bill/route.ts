import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { offlineBillSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const body = offlineBillSchema.parse(await request.json());
    const { saveOfflineBill } = await import("@/lib/pos/server");
    return NextResponse.json({ bill: await saveOfflineBill(actor, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
