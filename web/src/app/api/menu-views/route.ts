import { NextResponse } from "next/server";
import { z } from "zod";
import { isServerConfigured } from "@/lib/supabase/env";
import { limitKey, takeLimit } from "@/lib/security/limits";
import { clientIp } from "@/lib/utils/client-ip";

export const runtime = "nodejs";

const bodySchema = z.object({
  restaurantId: z.string().min(1).max(128),
  event: z.enum(["view", "review"]).default("view"),
});

/** Per address and menu, so a full dining room on one Wi-Fi still counts. */
const MAX_PER_WINDOW = 100;
const WINDOW_SECONDS = 10 * 60;

export async function POST(request: Request) {
  // Analytics must never break the menu: always answer quickly.
  if (!isServerConfigured()) return new NextResponse(null, { status: 204 });

  let restaurantId: string;
  let event: "view" | "review";
  try {
    const text = await request.text();
    if (text.length > 512) return new NextResponse(null, { status: 413 });
    ({ restaurantId, event } = bodySchema.parse(JSON.parse(text)));
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const limit = await takeLimit(
    limitKey(`menu-${event}`, clientIp(request), restaurantId),
    MAX_PER_WINDOW,
    WINDOW_SECONDS,
  );
  if (!limit.ok) return new NextResponse(null, { status: 204 });

  try {
    const { recordMenuView } = await import("@/lib/insights/server");
    await recordMenuView(restaurantId, event);
  } catch {
    // Swallow: a lost view is better than a failing request.
  }
  return new NextResponse(null, { status: 204 });
}
