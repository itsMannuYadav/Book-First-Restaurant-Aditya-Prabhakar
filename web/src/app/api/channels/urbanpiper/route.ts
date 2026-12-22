import { NextResponse } from "next/server";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

/** Zomato, Swiggy and other app orders, sent by UrbanPiper. See docs/research/zomato-swiggy.md. */
export async function POST(request: Request) {
  if (!isServerConfigured()) return NextResponse.json({ message: "Not set up." }, { status: 503 });
  try {
    const { receiveUrbanPiper } = await import("@/lib/channels/server");
    const { status, body } = await receiveUrbanPiper(
      request.headers.get("x-upr-event-type"),
      request.headers.get("x-mymenu-key"),
      await request.json().catch(() => null),
    );
    return NextResponse.json(body, { status });
  } catch (err) {
    console.error("[urbanpiper]", err);
    return NextResponse.json({ message: "Try again." }, { status: 500 });
  }
}
