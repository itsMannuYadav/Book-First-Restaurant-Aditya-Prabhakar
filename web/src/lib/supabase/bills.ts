import { requireSupabase } from "@/lib/supabase/require";
import { expectAffected, fromRow, throwIfError } from "@/lib/supabase/rows";
import {
  subscribeRestaurantTable,
  type Unsubscribe,
} from "@/lib/supabase/realtime";
import { nowIso } from "@/lib/utils/string";
import {
  computeTotals,
  normalizeLineItems,
} from "@/features/billing/lib/bill-calcs";
import { billSnapshotFrom, mapBillData } from "@/features/billing/lib/map-bill";
import type { Bill, BillDraftInput, Restaurant } from "@/types";

export function mapBillRow(row: unknown): Bill {
  const data = fromRow(row);
  return mapBillData(String(data.id ?? ""), data);
}

function draftRow(
  restaurant: Restaurant,
  draft: BillDraftInput,
  timestamp: string,
) {
  const lineItems = normalizeLineItems(draft.lineItems);
  const totals = computeTotals(lineItems, draft.discount, draft.taxRate, restaurant.currency || "₹");
  return {
    restaurant_id: restaurant.id,
    owner_id: restaurant.ownerId,
    order_id: draft.orderId ?? null,
    status: "draft" as const,
    bill_number: null,
    bill_label: "",
    customer_name: draft.customerName?.trim() ?? "",
    customer_phone: draft.customerPhone?.trim() ?? "",
    customer_gstin: draft.customerGstin?.trim().toUpperCase() ?? "",
    line_items: lineItems,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    currency: restaurant.currency || "₹",
    notes: draft.notes?.trim() ?? "",
    restaurant_snapshot: billSnapshotFrom(restaurant),
    updated_at: timestamp,
  };
}

export async function listOwnerBills(restaurantId: string): Promise<Bill[]> {
  const { data, error } = await requireSupabase()
    .from("bills")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false });
  throwIfError(error);
  return (data ?? []).map(mapBillRow);
}

export function subscribeOwnerBills(
  restaurantId: string,
  onBills: (bills: Bill[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  return subscribeRestaurantTable({
    table: "bills",
    restaurantId,
    load: () => listOwnerBills(restaurantId),
    onRows: onBills,
    onError,
    errorText: "Failed to load bills",
  });
}

/** For staff who can't read bills: does someone here bill the tables? */
export async function billsTables(restaurantId: string): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc("bills_tables", { rid: restaurantId });
  throwIfError(error);
  return data === true;
}

/** Bills handed over and not paid yet: the tables still waiting to pay. */
export async function listOpenBills(restaurantId: string): Promise<Bill[]> {
  const { data, error } = await requireSupabase()
    .from("bills")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("status", "finalized")
    .order("created_at", { ascending: false })
    .limit(300);
  throwIfError(error);
  return (data ?? []).map(mapBillRow);
}

export function subscribeOpenBills(restaurantId: string, onBills: (bills: Bill[]) => void): Unsubscribe {
  return subscribeRestaurantTable({
    table: "bills",
    restaurantId,
    load: () => listOpenBills(restaurantId),
    onRows: onBills,
    errorText: "Failed to load bills",
  });
}

export async function getBill(billId: string): Promise<Bill | null> {
  const { data, error } = await requireSupabase()
    .from("bills")
    .select("*")
    .eq("id", billId)
    .maybeSingle();
  throwIfError(error);
  return data ? mapBillRow(data) : null;
}

export async function createDraftBill(
  restaurant: Restaurant,
  draft: BillDraftInput,
  createdByUid: string,
): Promise<string> {
  const timestamp = nowIso();
  const { data, error } = await requireSupabase()
    .from("bills")
    .insert({
      ...draftRow(restaurant, draft, timestamp),
      created_by_uid: createdByUid,
      created_at: timestamp,
    })
    .select("id")
    .single();
  throwIfError(error);
  return String((data as { id: string }).id);
}

export async function updateDraftBill(
  billId: string,
  restaurant: Restaurant,
  draft: BillDraftInput,
): Promise<void> {
  const timestamp = nowIso();
  const result = await requireSupabase()
    .from("bills")
    .update(draftRow(restaurant, draft, timestamp))
    .eq("id", billId)
    .select("id");
  expectAffected(result, "Only draft bills can be edited.");
}

export async function deleteDraftBill(billId: string): Promise<void> {
  const result = await requireSupabase()
    .from("bills")
    .delete()
    .eq("id", billId)
    .select("id");
  expectAffected(result, "Only draft bills can be deleted.");
}
