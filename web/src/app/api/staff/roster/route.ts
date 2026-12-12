import { NextResponse } from "next/server";
import { ownerErrorResponse } from "@/lib/owner/auth";
import { checkRateLimit } from "@/lib/orders/rate-limit";
import { isAdminConfigured } from "@/lib/firebase/admin-env";

export const runtime = "nodejs";

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function GET(request: Request) {
  try {
    if (!isAdminConfigured()) {
      return NextResponse.json({ message: "Staff login isn’t available right now." }, { status: 503 });
    }
    const limited = checkRateLimit(`staff-roster:${clientIp(request)}`, 30, 10 * 60_000);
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
