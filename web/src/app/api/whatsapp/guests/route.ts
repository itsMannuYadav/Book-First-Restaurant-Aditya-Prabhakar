import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const MAX_BYTES = 500_000;

/** Meta checks once that this address is ours. */
export function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || asked.get("hub.mode") !== "subscribe" || asked.get("hub.verify_token") !== token) return new NextResponse(null, { status: 403 });
  return new NextResponse(asked.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

/** Meta tells us whether a guest's bill was delivered, and when a guest replies STOP. */
export async function POST(request: Request) {
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!isServerConfigured() || !signature || Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return NextResponse.json({ ok: false }, { status: 400 });
    const { guestWhatsAppEvent } = await import("@/lib/whatsapp/guest-server");
    const ok = await guestWhatsAppEvent(raw, signature);
    return NextResponse.json({ ok }, { status: ok ? 200 : 401 });
  } catch (err) {
    // An error makes Meta send it again later.
    console.error("[POST /api/whatsapp/guests]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
