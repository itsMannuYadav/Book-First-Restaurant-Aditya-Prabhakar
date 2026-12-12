import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminConfigured } from "@/lib/firebase/admin-env";
import { checkRateLimit, pruneRateLimitBuckets } from "@/lib/orders/rate-limit";
import { clientIp } from "@/lib/utils/client-ip";

export const runtime = "nodejs";

const bodySchema = z.object({
  restaurantId: z.string().min(1).max(128),
  event: z.enum(["view", "review"]).default("view"),
});

/** One IP may count a handful of menus per window (e.g. a group sharing Wi-Fi). */
const MAX_PER_WINDOW = 30;
const WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  // Analytics must never break the menu: always answer quickly.
  if (!isAdminConfigured()) return new NextResponse(null, { status: 204 });

  let restaurantId: string;
  let event: "view" | "review";
  try {
    const text = await request.text();
    if (text.length > 512) return new NextResponse(null, { status: 413 });
    ({ restaurantId, event } = bodySchema.parse(JSON.parse(text)));
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  pruneRateLimitBuckets();
  const limit = checkRateLimit(
    `menu-${event}:${clientIp(request)}`,
    MAX_PER_WINDOW,
    WINDOW_MS,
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
