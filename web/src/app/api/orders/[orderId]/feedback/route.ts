import { NextResponse } from "next/server";
import { z } from "zod";
import { limitKey, takeLimit } from "@/lib/security/limits";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().min(1).max(128),
  rating: z.number().int().min(1).max(5),
  note: z.string().trim().max(500).default(""),
});

/** How the meal was, for the restaurant only. */
export async function POST(request: Request, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || orderId.length > 128 || !isServerConfigured()) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const limit = await takeLimit(limitKey("feedback", orderId), 10, 60 * 60);
    if (!limit.ok) return NextResponse.json({ ok: false }, { status: 429 });
    const { saveFeedback } = await import("@/lib/orders/feedback");
    const ok = await saveFeedback(orderId, parsed.data.token, parsed.data.rating, parsed.data.note);
    return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
  } catch (err) {
    console.error("[POST /api/orders/:id/feedback]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
