import { requireSupabase } from "@/lib/supabase/require";
import { allRows, expectAffected, fromRow, throwIfError } from "@/lib/supabase/rows";
import { istBounds, istDay } from "@/features/reports/lib/days";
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
import type { Bill, BillDraftInput, BillStatus, Restaurant } from "@/types";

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

/** What the owner asked to see on the Billing page. */
export interface BillFilter {
  status?: BillStatus;
  /** India calendar days, both included. */
  from?: string;
  to?: string;
  /** Bill number, guest's name or phone. */
  search?: string;
}

/** Only what is safe inside a PostgREST filter: a comma or bracket would end it. */
export function searchPattern(text: string): string {
  return text.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\s+./&'-]/gu, " ").trim().replace(/\s+/g, " ").slice(0, 60);
}

/** The newest bills that match, one more than `limit` when there are more. */
export async function listOwnerBills(restaurantId: string, filter: BillFilter, limit: number): Promise<Bill[]> {
  const find = searchPattern(filter.search ?? "");
  const rows = await allRows((a, b) => {
    let query = requireSupabase().from("bills").select("*").eq("restaurant_id", restaurantId);
    if (filter.status) query = query.eq("status", filter.status);
    if (filter.from) query = query.gte("created_at", istBounds(filter.from, filter.from).start);
    if (filter.to) query = query.lt("created_at", istBounds(filter.to, filter.to).end);
    if (find) query = query.or(["bill_label", "customer_name", "customer_phone"].map((c) => `${c}.ilike."%${find}%"`).join(","));
    return query.order("created_at", { ascending: false }).order("id", { ascending: true }).range(a, b);
  }, limit + 1);
  return rows.map(mapBillRow);
}

export function subscribeOwnerBills(
  restaurantId: string,
  filter: BillFilter,
  limit: number,
  onBills: (bills: Bill[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  return subscribeRestaurantTable({
    table: "bills",
    restaurantId,
    load: () => listOwnerBills(restaurantId, filter, limit),
    onRows: onBills,
    onError,
    errorText: "Failed to load bills",
  });
}

const SUM_COLUMNS = "id, status, total, payment_mode, payments, finalized_at, paid_at, created_at";

/** Every bill the totals above the list are made of: this month's, and any not paid or not finished. */
export async function listBillsForTotals(restaurantId: string, today: string): Promise<Bill[]> {
  const month = istBounds(`${today.slice(0, 7)}-01`, today).start;
  const rows = await allRows((a, b) =>
    requireSupabase()
      .from("bills")
      .select(SUM_COLUMNS)
      .eq("restaurant_id", restaurantId)
      .or(`status.in.(draft,finalized),and(status.eq.paid,paid_at.gte.${month}),and(status.eq.paid,finalized_at.gte.${month})`)
      .order("id", { ascending: true })
      .range(a, b),
  );
  return rows.map(mapBillRow);
}

/** Live totals. A busy month is thousands of bills, so they are only read again when one changed. */
export function subscribeBillTotals(restaurantId: string, onBills: (bills: Bill[]) => void, onError?: (message: string) => void): Unsubscribe {
  let last = 0;
  let kept: Bill[] = [];
  let newest = "";
  return subscribeRestaurantTable({
    table: "bills",
    restaurantId,
    load: async () => {
      // The 30-second safety reload only looks whether anything changed.
      const { data, count } = await requireSupabase().from("bills").select("updated_at", { count: "exact" }).eq("restaurant_id", restaurantId).order("updated_at", { ascending: false }).limit(1);
      const latest = `${istDay(new Date())} ${count} ${String((data as { updated_at: string }[] | null)?.[0]?.updated_at ?? "")}`;
      if (latest === newest && Date.now() - last < 5 * 60_000) return kept;
      kept = await listBillsForTotals(restaurantId, istDay(new Date()));
      last = Date.now();
      newest = latest;
      return kept;
    },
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
export async function hasAnyBill(restaurantId: string): Promise<boolean> {
  const { data, error } = await requireSupabase().from("bills").select("id").eq("restaurant_id", restaurantId).limit(1);
  throwIfError(error);
  return Boolean(data?.length);
}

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
