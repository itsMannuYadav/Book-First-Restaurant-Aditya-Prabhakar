import { NextResponse } from "next/server";
import { z } from "zod";
import {
  OwnerAuthError,
  ownerErrorResponse,
  requireAccountOwner,
} from "@/lib/owner/auth";

export const runtime = "nodejs";

const createSchema = z.object({
  name: z.string().min(1).max(40),
  role: z.enum(["manager", "cashier", "waiter"]),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits."),
  restaurantId: z.string().min(1).max(128).optional(),
});

async function requireStaffAddOn(request: Request) {
  const actor = await requireAccountOwner(request);
  if (!actor.modules.staff) {
    throw new OwnerAuthError("Add Staff logins from your plan first.", 403);
  }
  return actor;
}

export async function GET(request: Request) {
  try {
    const actor = await requireStaffAddOn(request);
    const { listStaff } = await import("@/lib/owner/staff-server");
    const restaurantId = new URL(request.url).searchParams.get("restaurantId") ?? undefined;
    return NextResponse.json(await listStaff(actor.uid, restaurantId));
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireStaffAddOn(request);
    const body = createSchema.parse(await request.json());
    const { createStaff } = await import("@/lib/owner/staff-server");
    return NextResponse.json({ member: await createStaff(actor.uid, body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
