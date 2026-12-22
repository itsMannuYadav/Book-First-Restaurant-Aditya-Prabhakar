import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";

export const runtime = "nodejs";

const bodySchema = z.object({ restaurantId: z.string().min(1).max(128) });

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const { restaurantId } = bodySchema.parse(await request.json());
    const { registerDevice } = await import("@/lib/pos/server");
    return NextResponse.json({ device: await registerDevice(actor, restaurantId) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
