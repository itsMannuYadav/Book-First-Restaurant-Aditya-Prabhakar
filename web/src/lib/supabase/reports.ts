import type { SupabaseClient } from "@supabase/supabase-js";
import { istBounds } from "@/features/reports/lib/days";
import { mapBillRow } from "@/lib/supabase/bills";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { COLUMN_MISSING } from "@/lib/supabase/orders";
import { requireSupabase } from "@/lib/supabase/require";
import { allRows } from "@/lib/supabase/rows";
import { LOG_NOT_RUN, mapLogRow } from "@/lib/supabase/money-log";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { khataNotSetUp } from "@/lib/supabase/khata";
import type { Bill, PaymentMode, MoneyLogEntry, OwnerOrderView } from "@/types";

const ORDER_COLUMNS = "id, table_label, total, status, closed_at, closed_by, created_at, updated_at";

/**
 * Bills made between two days (India time), plus older ones paid in them, and
 * tables closed without a bill and orders cancelled after the kitchen had them.
 */
export async function loadReportRows(
  restaurantId: string,
  from: string,
  to: string,
  /** The server passes its own; pages use the signed-in person's. */
  db: SupabaseClient = requireSupabase(),
): Promise<{ bills: Bill[]; closed: OwnerOrderView[]; cancelled: OwnerOrderView[]; appOrders: OwnerOrderView[]; served: OwnerOrderView[]; log: MoneyLogEntry[]; paidBack: (CreditPaid & { id: string })[] }> {
  const { start, end } = istBounds(from, to);
  const [bills, closed, cancelled, appOrders, served, log, paidBack] = await Promise.all([
    allRows((a, b) =>
      db
        .from("bills")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .neq("status", "draft")
        .or(
          `and(status.eq.paid,paid_at.gte.${start},paid_at.lt.${end}),and(status.neq.paid,finalized_at.gte.${start},finalized_at.lt.${end})`,
        )
        .order("finalized_at", { ascending: true })
        .order("id", { ascending: true })
        .range(a, b),
    ),
    allRows((a, b) =>
      db
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("restaurant_id", restaurantId)
        .is("bill_id", null)
        .neq("closed_by", "")
        .gte("closed_at", start)
        .lt("closed_at", end)
        .order("id", { ascending: true })
        .range(a, b),
    ),
    allRows((a, b) =>
      db
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("restaurant_id", restaurantId)
        .eq("status", "cancelled")
        .gte("updated_at", start)
        .lt("updated_at", end)
        .order("id", { ascending: true })
        .range(a, b),
    ),
    allRows((a, b) =>
      db
        .from("orders")
        .select(`${ORDER_COLUMNS}, channel, channel_ref, items`)
        .eq("restaurant_id", restaurantId)
        .neq("channel", "")
        .neq("status", "pending")
        .gte("created_at", start)
        .lt("created_at", end)
        .order("id", { ascending: true })
        .range(a, b),
    ).catch((err) => {
      // The rest of the report doesn't wait for 20261227000000_app_orders.sql.
      if ((err as { code?: string }).code === COLUMN_MISSING) return [];
      throw err;
    }),
    allRows((a, b) =>
      db
        .from("orders")
        .select(`${ORDER_COLUMNS}, source, taken_by`)
        .eq("restaurant_id", restaurantId)
        .not("bill_id", "is", null)
        .neq("status", "cancelled")
        .gte("created_at", start)
        .lt("created_at", end)
        .order("id", { ascending: true })
        .range(a, b),
    ),
    allRows((a, b) =>
      db
        .from("money_log")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .gte("made_at", start)
        .lt("made_at", end)
        .order("made_at", { ascending: false })
        .order("id", { ascending: true })
        .range(a, b),
    ).catch((err) => {
      if (LOG_NOT_RUN.has((err as { code?: string }).code ?? "")) return [];
      throw err;
    }),
    allRows((a, b) =>
      db
        .from("credit_entries")
        .select("id, amount, mode, made_at")
        .eq("restaurant_id", restaurantId)
        .eq("kind", "payment")
        .is("undone_at", null)
        .gte("made_at", start)
        .lt("made_at", end)
        .order("id", { ascending: true })
        .range(a, b),
    ).catch((err) => {
      if (khataNotSetUp(err)) return [];
      throw err;
    }),
  ]);
  return { bills: bills.map(mapBillRow), closed: closed.map(mapOwnerOrderRow), cancelled: cancelled.map(mapOwnerOrderRow), appOrders: appOrders.map(mapOwnerOrderRow), served: served.map(mapOwnerOrderRow), log: log.map(mapLogRow), paidBack: (paidBack as { id: unknown; amount: unknown; mode: unknown; made_at: unknown }[]).map((p) => ({ id: String(p.id), amount: Number(p.amount), mode: p.mode as PaymentMode, at: String(p.made_at) })) };
}
