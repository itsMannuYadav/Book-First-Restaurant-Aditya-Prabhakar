import { createHash } from "node:crypto";
import { checkRateLimit, pruneRateLimitBuckets } from "@/lib/orders/rate-limit";
import { isServerConfigured } from "@/lib/supabase/env";

export type LimitResult = { ok: true } | { ok: false; retryAfterMs: number };

/** Where the platform-wide AI count lives in `rate_limits`. */
export const AI_DAY_KEY = "ai-all-day";

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;

/** Addresses are stored hashed: we only need to tell them apart, not know them. */
export const limitKey = (...parts: string[]) =>
  parts.length < 2
    ? parts.join(":")
    : `${parts[0]}:${createHash("sha256").update(parts.slice(1).join("|")).digest("hex").slice(0, 32)}`;

/**
 * Counts one use of `key` and says whether it is still within `max` per
 * window. The count lives in the database, so it holds across every server
 * instance; if the database can't answer, this server's own count is used.
 */
export async function takeLimit(
  key: string,
  max: number,
  windowSeconds: number,
): Promise<LimitResult> {
  if (isServerConfigured()) {
    try {
      const { getServiceClient } = await import("@/lib/supabase/server");
      const { data, error } = await getServiceClient().rpc("take_rate_limit", {
        p_key: key,
        p_max: max,
        p_window_seconds: windowSeconds,
      });
      if (!error && typeof data === "number") {
        return data === 0 ? { ok: true } : { ok: false, retryAfterMs: data * 1000 };
      }
    } catch {
      // Fall through to the local count.
    }
  }
  pruneRateLimitBuckets();
  return checkRateLimit(key, max, windowSeconds * 1000);
}

/** Takes several limits in order and stops at the first one that is used up. */
export async function takeLimits(
  limits: ReadonlyArray<readonly [key: string, max: number, windowSeconds: number]>,
): Promise<LimitResult> {
  for (const [key, max, windowSeconds] of limits) {
    const result = await takeLimit(key, max, windowSeconds);
    if (!result.ok) return result;
  }
  return { ok: true };
}

/** Set in the admin console, else AI_DAILY_LIMIT, else 1500. */
export function dailyCap(chosen: number | null): number {
  if (chosen) return chosen;
  const value = Number(process.env.AI_DAILY_LIMIT);
  return Number.isInteger(value) && value > 0 ? value : 1500;
}

/**
 * Every AI request costs us money: a short burst limit and a daily limit per
 * restaurant account, then one cap for the whole platform (AI_DAILY_LIMIT).
 */
export async function takeAiLimit(
  feature: "scan" | "translate",
  { accountUid, approved }: { accountUid: string; approved: boolean },
) {
  // Until the team approves an account it can set up its menu, not much more.
  const perDay = approved ? (feature === "scan" ? 40 : 60) : 16;
  const { cachedServerSettings } = await import("@/lib/platform/server");
  const { aiDailyLimit } = await cachedServerSettings();
  return takeLimits([
    [limitKey(`ai-${feature}-burst`, accountUid), 12, 10 * MINUTE],
    [limitKey(`ai-${feature}-day`, accountUid), perDay, DAY],
    [AI_DAY_KEY, dailyCap(aiDailyLimit), DAY],
  ]);
}
