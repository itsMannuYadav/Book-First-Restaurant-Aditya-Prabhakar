import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse, requireAccountOwner } from "@/lib/owner/auth";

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
]);

/** Current plan; also switches off trials that ended and lapsed payments. */
export async function GET(request: Request) {
  try {
    const actor = await requireAccountOwner(request);
    const { reconcilePlan } = await import("@/lib/owner/entitlements-server");
    return NextResponse.json(await reconcilePlan(actor.uid));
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
    const state =
      body.action === "trial"
        ? await startTrials(actor.uid, body.addOns)
        : await requestActivation(actor.uid, body.addOns, body.cycle);
    return NextResponse.json(state);
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
