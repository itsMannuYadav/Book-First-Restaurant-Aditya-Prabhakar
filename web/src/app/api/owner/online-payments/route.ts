import { NextResponse } from "next/server";
import { z } from "zod";
import { OwnerAuthError, ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";

const idSchema = z.string().min(1).max(128);
const bodySchema = z.object({ restaurantId: idSchema, keyId: z.string().trim().min(1).max(60), keySecret: z.string().trim().min(8).max(100) });

async function billingOwner(request: Request) {
  const actor = await requireAccountOwner(request);
  if (!actor.modules.billing) throw new OwnerAuthError("The billing module is not enabled for your account.", 403);
  return actor;
}

const placeOf = (request: Request) => idSchema.parse(new URL(request.url).searchParams.get("restaurantId"));

export async function GET(request: Request) {
  try {
    const actor = await billingOwner(request);
    const { paymentSetting } = await import("@/lib/payments/online");
    const setting = await paymentSetting(actor.uid, placeOf(request));
    return NextResponse.json(setting ? { ready: true, ...setting } : { ready: false });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await billingOwner(request);
    const { restaurantId, keyId, keySecret } = bodySchema.parse(await request.json());
    const limit = await takeLimit(limitKey("payment-keys", actor.uid), 20, 60 * 60);
    if (!limit.ok) throw new OwnerAuthError("Too many tries. Try again in an hour.", 429);
    const { savePaymentKeys } = await import("@/lib/payments/online");
    return NextResponse.json({ ready: true, ...(await savePaymentKeys(actor.uid, restaurantId, keyId, keySecret)) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await billingOwner(request);
    const { removePaymentKeys } = await import("@/lib/payments/online");
    await removePaymentKeys(actor.uid, placeOf(request));
    return NextResponse.json({ ready: true, keyId: "", webhookSecret: "" });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
