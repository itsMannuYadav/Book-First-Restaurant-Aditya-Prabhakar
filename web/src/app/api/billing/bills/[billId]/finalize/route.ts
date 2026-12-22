import { NextResponse } from "next/server";
import { z } from "zod";
import { reasonSchema } from "@/lib/pos/schemas";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ billId: string }> },
) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const { billId } = await context.params;
    // Older pages send no body.
    const text = await request.text();
    const { discountReason } = z.object({ discountReason: reasonSchema }).parse(text ? JSON.parse(text) : {});
    const { finalizeBill } = await import("@/lib/owner/bill-server");
    const bill = await finalizeBill(billId, actor, discountReason);
    return NextResponse.json({ bill });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
