import { istDay } from "@/lib/insights/dates";

type MenuEvent = "view" | "review";

/**
 * Count a guest event once per guest, restaurant and day. Fire-and-forget:
 * never blocks the page and fails silently (private mode, offline, …).
 */
export function sendMenuEvent(restaurantId: string, event: MenuEvent): void {
  const key = `df:${event}:${restaurantId}:${istDay()}`;
  try {
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage unavailable — still count; at worst a reload counts twice.
  }
  const body = JSON.stringify({ restaurantId, event });
  const sent =
    typeof navigator.sendBeacon === "function" &&
    navigator.sendBeacon(
      "/api/menu-views",
      new Blob([body], { type: "application/json" }),
    );
  if (!sent) {
    void fetch("/api/menu-views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}
