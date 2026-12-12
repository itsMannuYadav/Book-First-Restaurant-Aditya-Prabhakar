import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().min(1).max(40).optional(),
  role: z.enum(["manager", "cashier", "waiter"]).optional(),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits.").optional(),
  active: z.boolean().optional(),
});

type Context = { params: Promise<{ staffId: string }> };

// Owners can still edit or remove staff after the add-on lapses.
export async function PATCH(request: Request, context: Context) {
  try {
    const actor = await requireAccountOwner(request);
    const { staffId } = await context.params;
    const body = patchSchema.parse(await request.json());
    const { updateStaff } = await import("@/lib/owner/staff-server");
    return NextResponse.json({ member: await updateStaff(actor.uid, staffId, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const actor = await requireAccountOwner(request);
    const { staffId } = await context.params;
    const { deleteStaff } = await import("@/lib/owner/staff-server");
    await deleteStaff(actor.uid, staffId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
