import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerErrorResponse } from "@/lib/owner/auth";
import { checkRateLimit } from "@/lib/orders/rate-limit";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const bodySchema = z.object({
  code: z.string().min(1).max(80),
  staffId: z.string().uuid(),
  pin: z.string().max(6),
});

export async function POST(request: Request) {
  try {
    if (!isServerConfigured()) {
      return NextResponse.json({ message: "Staff login isn’t available right now." }, { status: 503 });
    }
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const limited = checkRateLimit(`staff-login:${ip}`, 20, 10 * 60_000);
    if (!limited.ok) {
      return NextResponse.json({ message: "Too many tries. Wait a few minutes." }, { status: 429 });
    }
    const body = bodySchema.parse(await request.json());
    const { staffLogin } = await import("@/lib/owner/staff-server");
    return NextResponse.json({ tokenHash: await staffLogin(body) });
  } catch (err) {
    return ownerErrorResponse(err);
  }
}
