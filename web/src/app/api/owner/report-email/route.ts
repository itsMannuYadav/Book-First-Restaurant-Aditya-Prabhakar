import { NextResponse } from "next/server";
import { z } from "zod";
import { OwnerAuthError, ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";
export const maxDuration = 30;

const idSchema = z.string().min(1).max(128);
const bodySchema = z.object({ restaurantId: idSchema, action: z.enum(["on", "off", "now"]) });

async function billingOwner(request: Request) {
  const actor = await requireAccountOwner(request);
  if (!actor.modules.billing) throw new OwnerAuthError("The billing module is not enabled for your account.", 403);
  return actor;
}

export async function GET(request: Request) {
  try {
    const actor = await billingOwner(request);
    const restaurantId = idSchema.parse(new URL(request.url).searchParams.get("restaurantId"));
    const { emailSetting } = await import("@/lib/reports/daily-email-server");
    const setting = await emailSetting(actor.uid, restaurantId);
    return NextResponse.json(setting ? { ready: true, ...setting } : { ready: false });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await billingOwner(request);
    const { restaurantId, action } = bodySchema.parse(await request.json());
    const { emailConfigured, sendNow, setEmail } = await import("@/lib/reports/daily-email-server");
    if (!emailConfigured()) throw new OwnerAuthError("This isn’t set up on the server yet.", 503);
    if (action === "now") {
      const limit = await takeLimit(limitKey("report-email", actor.uid), 3, 60 * 60);
      if (!limit.ok) throw new OwnerAuthError("You’ve sent a few already. Try again in an hour.", 429);
      await sendNow(actor.uid, restaurantId);
    } else {
      await setEmail(actor.uid, restaurantId, action === "on");
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
