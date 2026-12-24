import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const MAX_BYTES = 200_000;

/** Razorpay tells us an owner's payment arrived, even if they closed the page. */
export async function POST(request: Request) {
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!isServerConfigured() || !signature || Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return NextResponse.json({ ok: false }, { status: 400 });
    const { platformMessage } = await import("@/lib/payments/platform");
    const ok = await platformMessage(raw, signature);
    return NextResponse.json({ ok }, { status: ok ? 200 : 401 });
  } catch (err) {
    // An error makes Razorpay send it again later.
    console.error("[POST /api/payments/razorpay/platform]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
