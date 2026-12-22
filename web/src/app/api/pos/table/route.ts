import { NextResponse } from "next/server";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { tableActionSchema } from "@/lib/pos/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "orders");
    const body = tableActionSchema.parse(await request.json());
    const { changeTable } = await import("@/lib/pos/server");
    await changeTable(actor, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
