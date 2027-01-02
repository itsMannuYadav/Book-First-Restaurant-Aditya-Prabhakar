import { NextResponse } from "next/server";
import { z } from "zod";
import { limitKey, takeLimit } from "@/lib/security/limits";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

type Context = { params: Promise<{ orderId: string }> };

const bodySchema = z.object({ token: z.string().min(1).max(128), phone: z.string().trim().max(20) });

const answer = (end: string | null) => (end === null ? NextResponse.json({ ok: false }, { status: 404 }) : NextResponse.json({ end }));

/** Whether this guest can ask for their bill on WhatsApp, and the number they gave. */
export async function GET(request: Request, { params }: Context) {
  const { orderId } = await params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!token || token.length > 128 || orderId.length > 128 || !isServerConfigured()) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const { billPhone } = await import("@/lib/orders/bill-phone");
    return answer(await billPhone(orderId, token));
  } catch (err) {
    console.error("[GET /api/orders/:id/whatsapp]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  const { orderId } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || orderId.length > 128 || !isServerConfigured()) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const limit = await takeLimit(limitKey("bill-phone", orderId), 10, 60 * 60);
    if (!limit.ok) return NextResponse.json({ ok: false }, { status: 429 });
    const { saveBillPhone } = await import("@/lib/orders/bill-phone");
    return answer(await saveBillPhone(orderId, parsed.data.token, parsed.data.phone));
  } catch (err) {
    console.error("[POST /api/orders/:id/whatsapp]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
