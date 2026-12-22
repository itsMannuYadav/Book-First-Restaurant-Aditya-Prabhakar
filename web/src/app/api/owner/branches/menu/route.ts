import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";

export const runtime = "nodejs";

const id = z.string().min(1).max(128);
const shareSchema = z.object({ from: id, to: id, keepPrices: z.boolean(), go: z.boolean() });

/** Share one menu between two branches. `go: false` only says what would change. */
export async function POST(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const body = shareSchema.parse(await request.json());
    const { shareMenu } = await import("@/lib/owner/branches-server");
    return NextResponse.json(await shareMenu(actor, body));
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

/** Give a branch its own menu again. */
export async function DELETE(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const body = z.object({ id }).parse(await request.json());
    const { unshareMenu } = await import("@/lib/owner/branches-server");
    await unshareMenu(actor, body.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
