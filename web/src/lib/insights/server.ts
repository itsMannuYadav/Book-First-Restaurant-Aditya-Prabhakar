import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS } from "@/lib/firebase/collections";
import { getAdminDb } from "@/lib/firebase/admin";
import { istDay, lastIstDays } from "@/lib/insights/dates";
import type { OwnerInsights, TopDish } from "@/lib/insights/types";

const DAYS = 30;
const TOP_DISHES = 5;
/** Safety cap on orders scanned for top dishes. */
const MAX_ORDERS_SCANNED = 2000;

const statId = (restaurantId: string, day: string) => `${restaurantId}_${day}`;

export type MenuEvent = "view" | "review";

/** Daily counter field for each guest event. */
const EVENT_FIELD: Record<MenuEvent, string> = {
  view: "views",
  review: "reviewTaps",
};

/**
 * Count one guest event on a live menu (a view, or a tap on the Google
 * review link). Ignores unknown, unpublished or menu-disabled restaurants
 * so junk ids can't create documents.
 */
export async function recordMenuView(
  restaurantId: string,
  event: MenuEvent = "view",
): Promise<boolean> {
  const db = getAdminDb();
  const snap = await db.collection(COLLECTIONS.restaurants).doc(restaurantId).get();
  const data = snap.data();
  if (!data || data.status !== "published" || data.menuPublicEnabled === false) {
    return false;
  }
  const day = istDay();
  await db
    .collection(COLLECTIONS.menuStats)
    .doc(statId(restaurantId, day))
    .set(
      { restaurantId, date: day, [EVENT_FIELD[event]]: FieldValue.increment(1) },
      { merge: true },
    );
  return true;
}

export async function getOwnerRestaurantId(uid: string): Promise<{
  id: string;
  currency: string;
} | null> {
  const snap = await getAdminDb()
    .collection(COLLECTIONS.restaurants)
    .where("ownerId", "==", uid)
    .limit(1)
    .get();
  const doc = snap.docs[0];
  if (!doc) return null;
  return { id: doc.id, currency: String(doc.data().currency ?? "₹") };
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export async function getOwnerInsights(
  restaurantId: string,
  currency: string,
): Promise<OwnerInsights> {
  const db = getAdminDb();
  const days = lastIstDays(DAYS);

  const statRefs = days.map((day) =>
    db.collection(COLLECTIONS.menuStats).doc(statId(restaurantId, day)),
  );
  const statSnaps = await db.getAll(...statRefs);
  const daily = days.map((date, i) => ({
    date,
    views: Number(statSnaps[i]?.data()?.views ?? 0),
  }));
  const counts = daily.map((d) => d.views);
  const reviewTaps = sum(
    statSnaps.map((snap) => Number(snap?.data()?.reviewTaps ?? 0)),
  );

  // Orders store ISO timestamps; 30 days back from now is close enough to
  // the IST window for a dashboard summary.
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const orderSnap = await db
    .collection(COLLECTIONS.orders)
    .where("restaurantId", "==", restaurantId)
    .where("createdAt", ">=", since)
    .orderBy("createdAt", "desc")
    .limit(MAX_ORDERS_SCANNED)
    .get();

  let orderCount = 0;
  let revenue = 0;
  const byDish = new Map<string, number>();
  for (const doc of orderSnap.docs) {
    const order = doc.data();
    if (order.status === "declined" || order.status === "cancelled") continue;
    orderCount += 1;
    revenue += Number(order.total ?? 0);
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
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
