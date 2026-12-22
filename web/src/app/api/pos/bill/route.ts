import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { billOrdersSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "billing");
    const body = billOrdersSchema.parse(await request.json());
    const { billOrders } = await import("@/lib/pos/server");
    return NextResponse.json({ bill: await billOrders(actor, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
