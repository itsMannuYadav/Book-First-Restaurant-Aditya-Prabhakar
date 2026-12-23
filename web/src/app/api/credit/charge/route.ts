import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

const body = z.object({ restaurantId: z.string().min(1).max(128), accountId: z.uuid(), billId: z.string().min(1).max(128) });

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const input = body.parse(await request.json());
    const { chargeToAccount } = await import("@/lib/pos/server");
    return NextResponse.json({ bill: await chargeToAccount(actor, input) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
