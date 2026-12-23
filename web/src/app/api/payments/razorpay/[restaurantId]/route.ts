import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const MAX_BYTES = 200_000;

/** Razorpay tells us a payment arrived, even if the guest closed their phone. */
export async function POST(request: Request, context: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await context.params;
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!isServerConfigured() || !signature || restaurantId.length > 128 || Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return NextResponse.json({ ok: false }, { status: 400 });
    const { razorpayMessage } = await import("@/lib/payments/online");
    const ok = await razorpayMessage(restaurantId, raw, signature);
    return NextResponse.json({ ok }, { status: ok ? 200 : 401 });
  } catch (err) {
    // An error makes Razorpay send it again later.
    console.error("[POST /api/payments/razorpay]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
