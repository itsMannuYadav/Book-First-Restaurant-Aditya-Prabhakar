import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { splitOrdersSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const body = splitOrdersSchema.parse(await request.json());
    const { splitOrders } = await import("@/lib/pos/server");
    return NextResponse.json({ bills: await splitOrders(actor, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
