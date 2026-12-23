import { loadAccount } from "@/lib/owner/auth";
import { tableBill, visitOrders } from "@/lib/orders/table-bill";
import { tokensMatch } from "@/lib/orders/tokens";
import { mapBillRow } from "@/lib/supabase/bills";
import { isServerConfigured } from "@/lib/supabase/env";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import type { GuestTableBill } from "@/types";

const VISIT_MS = 16 * 60 * 60 * 1000;

/**
 * The bill of the table this guest ordered from. Their order's own secret is
 * the key, and only once the restaurant accepted it: picking a table number
 * from outside shows nothing. null: nothing to show.
 */
export async function getTableBill(orderId: string, token: string): Promise<GuestTableBill | null> {
  if (!isServerConfigured() || !orderId || !token) return null;
  const { getServiceClient } = await import("@/lib/supabase/server");
  const db = getServiceClient();
  const found = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  throwIfError(found.error);
  if (!found.data || !tokensMatch(token, String(found.data.access_token_hash ?? ""))) return null;
  const own = mapOwnerOrderRow(found.data);
  if (own.orderType !== "dine_in" || !["confirmed", "ready", "completed"].includes(own.status)) return null;

  const place = await db.from("restaurants").select("owner_id, gstin, tax_rate").eq("id", own.restaurantId).maybeSingle();
  throwIfError(place.error);
  if (!place.data) return null;
  // Without billing nobody closes a table, so earlier guests' food would be on it.
  const account = await loadAccount(String(place.data.owner_id));
  if (account.suspended || !account.modules.billing) return null;

  const now = Date.now();
  const others = own.closedAt
    ? []
    : await db
        .from("orders")
        .select("*")
        .eq("restaurant_id", own.restaurantId)
        .eq("table_id", own.tableId)
        .is("closed_at", null)
        .gte("created_at", new Date(now - VISIT_MS).toISOString())
        .limit(100)
        .then(({ data, error }) => {
          throwIfError(error);
          return (data ?? []).map(mapOwnerOrderRow);
        });
  const visit = visitOrders(own, others, now);

  const ids = [...new Set(visit.flatMap((o) => (o.billId ? [o.billId] : [])))];
  let bills = ids.length ? await load("id", ids) : [];
  const splits = [...new Set(bills.flatMap((b) => (b.splitKey ? [b.splitKey] : [])))];
  if (splits.length) bills = [...bills.filter((b) => !b.splitKey), ...(await load("split_key", splits))];

  async function load(column: "id" | "split_key", values: string[]) {
    const { data, error } = await db.from("bills").select("*").eq("restaurant_id", own.restaurantId).in(column, values);
    throwIfError(error);
    return (data ?? []).map(mapBillRow);
  }
  const taxRate = place.data.gstin ? Number(place.data.tax_rate ?? 0) : 0;
  const result = tableBill(own, visit, bills, taxRate);
  if (own.currency === "₹" && result.bills.some((b) => b.id && !b.paid && b.total > 0)) {
    const { paymentKeys } = await import("@/lib/payments/online");
    result.online = Boolean(await paymentKeys(own.restaurantId));
  }
  return result;
}

/** After getTableBill said this guest may see it. */
export async function payableBill(billId: string) {
  const { getServiceClient } = await import("@/lib/supabase/server");
  const { data, error } = await getServiceClient().from("bills").select("id, restaurant_id, bill_label, total").eq("id", billId).single();
  throwIfError(error);
  return { id: String(data!.id), restaurantId: String(data!.restaurant_id), label: String(data!.bill_label), total: Number(data!.total) };
}
