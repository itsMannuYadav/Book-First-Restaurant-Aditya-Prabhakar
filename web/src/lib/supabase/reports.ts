import { istBounds } from "@/features/reports/lib/days";
import { mapBillRow } from "@/lib/supabase/bills";
import { mapOwnerOrderRow } from "@/lib/supabase/mappers";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";
import type { Bill, OwnerOrderView } from "@/types";

const PAGE = 1000;
const ORDER_COLUMNS = "id, table_label, total, status, closed_at, closed_by, created_at, updated_at";

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;

/** The database returns at most 1,000 rows at a time; a busy month has more. */
async function all(page: (from: number, to: number) => Page): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    throwIfError(error);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

/**
 * Bills made between two days (India time), plus older ones paid in them, and
 * tables closed without a bill and orders cancelled after the kitchen had them.
 */
export async function loadReportRows(
  restaurantId: string,
  from: string,
  to: string,
): Promise<{ bills: Bill[]; closed: OwnerOrderView[]; cancelled: OwnerOrderView[] }> {
  const { start, end } = istBounds(from, to);
  const db = requireSupabase();
  const [bills, closed, cancelled] = await Promise.all([
    all((a, b) =>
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
    all((a, b) =>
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
    all((a, b) =>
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
  ]);
  return { bills: bills.map(mapBillRow), closed: closed.map(mapOwnerOrderRow), cancelled: cancelled.map(mapOwnerOrderRow) };
}
