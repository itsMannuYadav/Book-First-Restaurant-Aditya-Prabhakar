import { NextResponse } from "next/server";
import { z } from "zod";
import { OwnerAuthError, ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";

const addOnKey = z.enum(["orders", "billing", "staff"]);

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("trial"),
    addOns: z.array(addOnKey).min(1).max(3),
  }),
  z.object({
    action: z.literal("request"),
    addOns: z.array(addOnKey).min(1).max(3),
    cycle: z.enum(["monthly", "yearly"]),
  }),
  z.object({
    action: z.literal("pay"),
    addOns: z.array(addOnKey).min(1).max(3),
    cycle: z.enum(["monthly", "yearly"]),
  }),
  z.object({
    action: z.literal("verify"),
    orderId: z.string().regex(/^order_[A-Za-z0-9]{4,40}$/),
    paymentId: z.string().regex(/^pay_[A-Za-z0-9]{4,40}$/),
    signature: z.string().regex(/^[0-9a-f]{64}$/),
  }),
]);

/** Current plan; also picks up payments we never heard back on, and switches off trials that ended and lapsed payments. */
export async function GET(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const { reconcilePlan } = await import("@/lib/owner/entitlements-server");
    const { canPayOnline, findMissedPayments } = await import("@/lib/payments/platform");
    await findMissedPayments(actor);
    const state = await reconcilePlan(actor.uid);
    return NextResponse.json({ ...state, online: await canPayOnline(actor.email) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const body = bodySchema.parse(await request.json());
    const { startTrials, requestActivation } = await import(
      "@/lib/owner/entitlements-server"
    );
    if (body.action === "pay" || body.action === "verify") {
      const limit = await takeLimit(limitKey("plan-pay", actor.uid), 30, 60 * 60);
      if (!limit.ok) throw new OwnerAuthError("Too many tries. Try again in an hour.", 429);
      const { startPlanPayment, finishPlanPayment } = await import("@/lib/payments/platform");
      if (body.action === "pay") return NextResponse.json(await startPlanPayment(actor, body.addOns, body.cycle));
      return NextResponse.json({ paid: await finishPlanPayment(actor, body.orderId, body.paymentId, body.signature) });
    }
    const state =
      body.action === "trial"
        ? await startTrials(actor.uid, body.addOns)
        : await requestActivation(actor.uid, body.addOns, body.cycle);
    return NextResponse.json(state);
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
