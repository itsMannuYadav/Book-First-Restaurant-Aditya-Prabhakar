import { requireSupabase } from "@/lib/supabase/require";
import { fromRow, throwIfError } from "@/lib/supabase/rows";
import type { MoneyLogEntry } from "@/types";

/** Table not there yet: 20270102000000_reasons.sql wasn't run. */
export const LOG_NOT_RUN = new Set(["42P01", "PGRST205"]);

export function mapLogRow(row: unknown): MoneyLogEntry {
  const data = fromRow(row);
  return {
    id: String(data.id),
    kind: data.kind as MoneyLogEntry["kind"],
    label: String(data.label ?? ""),
    amount: Number(data.amount ?? 0),
    reason: String(data.reason ?? ""),
    madeBy: String(data.madeBy ?? ""),
    madeAt: String(data.madeAt ?? ""),
  };
}

/** The most a cashier may take off, in percent. Null: no limit. Undefined: not set up. */
export async function getDiscountLimit(restaurantId: string): Promise<number | null | undefined> {
  const { data, error } = await requireSupabase().from("staff_limits").select("cashier_discount").eq("restaurant_id", restaurantId).maybeSingle();
  if (error?.code && LOG_NOT_RUN.has(error.code)) return undefined;
  throwIfError(error);
  return data ? Number(data.cashier_discount) : null;
}

export async function saveDiscountLimit(restaurantId: string, percent: number | null): Promise<void> {
  const table = requireSupabase().from("staff_limits");
  const { error } = percent === null
    ? await table.delete().eq("restaurant_id", restaurantId)
    : await table.upsert({ restaurant_id: restaurantId, cashier_discount: percent, updated_at: new Date().toISOString() });
  throwIfError(error);
}
