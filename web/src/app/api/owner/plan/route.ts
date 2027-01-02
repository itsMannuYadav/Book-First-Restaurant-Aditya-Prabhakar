import { NextResponse } from "next/server";
import { z } from "zod";
import { ADD_ON_KEYS, MAX_PLACES } from "@/constants/plan";
import { OwnerAuthError, ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";

export const runtime = "nodejs";

const addOnKey = z.enum(ADD_ON_KEYS);
const addOnKeys = z.array(addOnKey).min(1).max(ADD_ON_KEYS.length);

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("trial"),
    addOns: addOnKeys,
  }),
  z.object({
    action: z.literal("request"),
    addOns: addOnKeys,
    cycle: z.enum(["monthly", "halfyear"]),
  }),
  z.object({
    action: z.literal("pay"),
    addOns: addOnKeys,
    cycle: z.enum(["monthly", "halfyear"]),
    total: z.number().positive().optional(),
    /** Restaurants to pay for with `branches`. */
    places: z.number().int().min(1).max(MAX_PLACES - 1).optional(),
  }),
  z.object({
    action: z.literal("pack"),
    messages: z.union([z.literal(500), z.literal(1000)]),
  }),
  z.object({
    action: z.literal("verify"),
    orderId: z.string().regex(/^order_[A-Za-z0-9]{4,40}$/),
    paymentId: z.string().regex(/^pay_[A-Za-z0-9]{4,40}$/),
    signature: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({
    action: z.literal("reminders"),
    email: z.boolean(),
    whatsapp: z.string().trim().max(20).nullable(),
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
    const online = await canPayOnline(actor.email);
    const { currentOffer, reminderSettings } = await import("@/lib/owner/offers-server");
    const { guestMessages } = await import("@/lib/whatsapp/guest-server");
    const [offer, reminders, messages] = online
      ? await Promise.all([
          currentOffer(actor.uid, state.addOns, state.modules),
          reminderSettings(actor.uid),
          guestMessages(actor.uid, state.addOns, state.modules.billing),
        ])
      : [null, null, null];
    return NextResponse.json({ ...state, online, offer, reminders, messages });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const body = bodySchema.parse(await request.json());
    if (body.action === "reminders") {
      // A new number gets a message, so nobody can flood someone else's.
      const limit = await takeLimit(limitKey("plan-reminders", actor.uid), 10, 60 * 60);
      if (!limit.ok) throw new OwnerAuthError("Too many tries. Try again in an hour.", 429);
      const { reminderSettings, saveReminders } = await import("@/lib/owner/offers-server");
      await saveReminders(actor.uid, body);
      return NextResponse.json(await reminderSettings(actor.uid));
    }
    const { startTrials, requestActivation } = await import(
      "@/lib/owner/entitlements-server"
    );
    if (body.action === "pay" || body.action === "pack" || body.action === "verify") {
      const limit = await takeLimit(limitKey("plan-pay", actor.uid), 30, 60 * 60);
      if (!limit.ok) throw new OwnerAuthError("Too many tries. Try again in an hour.", 429);
      const { startPackPayment, startPlanPayment, finishPlanPayment } = await import("@/lib/payments/platform");
      if (body.action === "pay") return NextResponse.json(await startPlanPayment(actor, body.addOns, body.cycle, body.total, body.places));
      if (body.action === "pack") return NextResponse.json(await startPackPayment(actor, body.messages));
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
