import type { GuestOrderView, OrderStatus } from "@/types";

/**
 * The sample menu has no kitchen. An order there is played out on the phone
 * only, so visitors can feel the whole trip; nothing is sent or stored.
 */
export const DEMO_RESTAURANT_ID = "demo";

/** When each status arrives, in ms after ordering. */
export const DEMO_TIMELINE: Array<{ after: number; status: OrderStatus }> = [
  { after: 3200, status: "confirmed" },
  { after: 8000, status: "ready" },
  { after: 12800, status: "completed" },
];

export function createDemoOrder(
  order: Pick<GuestOrderView, "tableLabel" | "items" | "currency" | "total">,
): GuestOrderView {
  const now = new Date().toISOString();
  return { ...order, id: "demo-order", shortCode: "DEMO", status: "pending", createdAt: now, updatedAt: now };
}
