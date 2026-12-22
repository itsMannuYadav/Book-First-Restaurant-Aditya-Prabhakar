import { NextResponse } from "next/server";
import { z } from "zod";
import { paymentsSchema, reasonSchema } from "@/lib/pos/schemas";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

const bodySchema = z.object({
  status: z.enum(["paid", "void"]),
  paymentMode: z.enum(["cash", "upi", "card", "other"]).optional(),
  /** Paid in several parts; must add up to the bill. */
  payments: paymentsSchema.optional(),
  takenAt: z.iso.datetime().optional(),
  /** Why it is voided. */
  reason: reasonSchema,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ billId: string }> },
) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const { billId } = await context.params;
    const body = bodySchema.parse(await request.json());
    const { setBillStatus } = await import("@/lib/owner/bill-server");
    const bill = await setBillStatus(billId, actor, body.status, { mode: body.paymentMode, payments: body.payments, takenAt: body.takenAt }, body.reason);
    return NextResponse.json({ bill });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
