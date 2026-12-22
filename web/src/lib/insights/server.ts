import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { istDay, lastIstDays } from "@/lib/insights/dates";
import type { OwnerInsights, TopDish } from "@/lib/insights/types";

const DAYS = 30;
const TOP_DISHES = 5;
/** Safety cap on orders scanned for top dishes. */
const MAX_ORDERS_SCANNED = 2000;

export type MenuEvent = "view" | "review";

/**
 * Count one guest event on a live menu (a view, or a tap on the Google
 * review link). Ignores unknown, unpublished or menu-disabled restaurants
 * so junk ids can't create rows.
 */
export async function recordMenuView(
  restaurantId: string,
  event: MenuEvent = "view",
): Promise<boolean> {
  const db = getServiceClient();
  const { data } = await db
    .from("restaurants")
    .select("status, menu_public_enabled")
    .eq("id", restaurantId)
    .maybeSingle();
  if (!data || data.status !== "published" || data.menu_public_enabled === false) {
    return false;
  }
  const { error } = await db.rpc("increment_menu_stat", {
    p_restaurant_id: restaurantId,
    p_date: istDay(),
    p_event: event,
  });
  throwIfError(error);
  return true;
}

/** The branch asked for if it is theirs, else their first one. */
export async function getOwnerRestaurantId(uid: string, restaurantId?: string | null): Promise<{
  id: string;
  currency: string;
} | null> {
  let query = getServiceClient().from("restaurants").select("id, currency").eq("owner_id", uid);
  if (restaurantId) query = query.eq("id", restaurantId);
  const { data, error } = await query
    .order("created_at", { ascending: true })
    .limit(1);
  throwIfError(error);
  const row = (data ?? [])[0];
  if (!row) return null;
  return { id: String(row.id), currency: String(row.currency ?? "₹") };
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export async function getOwnerInsights(
  restaurantId: string,
  currency: string,
): Promise<OwnerInsights> {
  const db = getServiceClient();
  const days = lastIstDays(DAYS);

  const stats = await db
    .from("menu_stats")
    .select("date, views, review_taps")
    .eq("restaurant_id", restaurantId)
    .gte("date", days[0]!)
    .lte("date", days[days.length - 1]!);
  throwIfError(stats.error);
  const byDay = new Map(
    (stats.data ?? []).map((row) => [String(row.date), row]),
  );

  const daily = days.map((date) => ({
    date,
    views: Number(byDay.get(date)?.views ?? 0),
  }));
  const counts = daily.map((d) => d.views);
  const reviewTaps = sum(
    days.map((date) => Number(byDay.get(date)?.review_taps ?? 0)),
  );

  // 30 days back from now is close enough to the IST window for a summary.
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const orders = await db
    .from("orders")
    .select("status, total, items")
    .eq("restaurant_id", restaurantId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(MAX_ORDERS_SCANNED);
  throwIfError(orders.error);

  let orderCount = 0;
  let revenue = 0;
  const byDish = new Map<string, number>();
  for (const order of orders.data ?? []) {
    if (order.status === "declined" || order.status === "cancelled") continue;
    orderCount += 1;
    revenue += Number(order.total ?? 0);
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items as Array<{ name?: unknown; quantity?: unknown }>) {
      const name = String(item?.name ?? "").trim();
      const qty = Number(item?.quantity ?? 0);
      if (!name || !Number.isFinite(qty) || qty <= 0) continue;
      byDish.set(name, (byDish.get(name) ?? 0) + qty);
    }
  }

  const topDishes: TopDish[] = [...byDish.entries()]
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, TOP_DISHES);

  return {
    daily,
    views: {
      today: counts[counts.length - 1] ?? 0,
      last7: sum(counts.slice(-7)),
      prev7: sum(counts.slice(-14, -7)),
      last30: sum(counts),
    },
    orders: { count: orderCount, revenue, currency },
    reviewTaps,
    topDishes,
  };
}
