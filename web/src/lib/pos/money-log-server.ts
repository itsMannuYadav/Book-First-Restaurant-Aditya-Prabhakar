import { discountPercent, overLimit } from "@/lib/pos/reasons";
import { OwnerAuthError, type OwnerActor } from "@/lib/owner/auth";
import { LOG_NOT_RUN } from "@/lib/supabase/money-log";
import { getServiceClient } from "@/lib/supabase/server";
import type { PosReasonKind } from "@/types";

type Entry = { kind: PosReasonKind; refId: string; label: string; amount: number; reason?: string; at?: string };

/** Never stops the work itself: the bill or order has already changed. */
export async function logMoney(actor: OwnerActor, restaurantId: string, entries: Entry[]): Promise<void> {
  if (!entries.length) return;
  const { error } = await getServiceClient().from("money_log").upsert(
    entries.map((entry) => ({
      restaurant_id: restaurantId,
      kind: entry.kind,
      ref_id: entry.refId,
      label: entry.label.slice(0, 120),
      amount: entry.amount,
      reason: entry.reason ?? "",
      made_by: actor.staff ? actor.staff.name || "Staff" : "",
      ...(entry.at ? { made_at: entry.at } : {}),
    })),
    { onConflict: "kind,ref_id", ignoreDuplicates: true },
  );
  if (error && !LOG_NOT_RUN.has(error.code)) console.error("[money log] write failed", error);
}

/** The most this person may take off a bill, in percent; null when nothing stops them. */
export async function discountLimit(actor: OwnerActor, restaurantId: string): Promise<number | null> {
  if (actor.staff?.role !== "cashier") return null;
  const { data, error } = await getServiceClient().from("staff_limits").select("cashier_discount").eq("restaurant_id", restaurantId).maybeSingle();
  if (error && LOG_NOT_RUN.has(error.code)) return null;
  if (error) throw new Error(error.message);
  return data ? Number(data.cashier_discount) : null;
}

export async function assertDiscount(
  actor: OwnerActor,
  restaurantId: string,
  given: Array<{ discount: { type: "amount" | "percent"; value: number }; subtotal: number }>,
): Promise<void> {
  if (!given.some(({ discount }) => discount.value > 0)) return;
  const limit = await discountLimit(actor, restaurantId);
  if (limit !== null && given.some(({ discount, subtotal }) => overLimit(discountPercent(discount, subtotal), limit))) {
    throw new OwnerAuthError("This discount is over your limit. Ask a manager or the owner.", 403);
  }
}
