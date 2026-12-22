import { NextResponse } from "next/server";
import { ownerErrorResponse } from "@/lib/owner/auth";
import { limitKey, takeLimit } from "@/lib/security/limits";
import { clientIp } from "@/lib/utils/client-ip";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    if (!isServerConfigured()) {
      return NextResponse.json({ message: "Staff login isn’t available right now." }, { status: 503 });
    }
    const limited = await takeLimit(limitKey("staff-roster", clientIp(request)), 30, 10 * 60);
    if (!limited.ok) {
      return NextResponse.json({ message: "Too many tries. Wait a few minutes." }, { status: 429 });
    }
    const code = new URL(request.url).searchParams.get("code") ?? "";
    const { staffRoster } = await import("@/lib/owner/staff-server");
    return NextResponse.json(await staffRoster(code));
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
