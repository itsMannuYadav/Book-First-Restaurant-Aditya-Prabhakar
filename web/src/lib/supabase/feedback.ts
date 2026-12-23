import { istBounds } from "@/features/reports/lib/days";
import { requireSupabase } from "@/lib/supabase/require";
import { allRows, expectAffected, isoOrEmpty, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";

export type Feedback = { id: string; tableLabel: string; rating: number; note: string; at: string };
export type Tip = { mode: string; amount: number; takenBy: string };
export type TipMode = "cash" | "upi" | "card";

const FIELDS = "id, table_label, rating, note, created_at";
const toFeedback = (row: Record<string, unknown>): Feedback => ({
  id: String(row.id),
  tableLabel: String(row.table_label ?? ""),
  rating: Number(row.rating),
  note: String(row.note ?? ""),
  at: isoOrEmpty(row.created_at),
});

/** Not read yet, newest first. */
export async function newFeedback(restaurantId: string): Promise<Feedback[]> {
  const { data, error } = await requireSupabase().from("guest_feedback").select(FIELDS).eq("restaurant_id", restaurantId).is("seen_at", null).order("created_at", { ascending: false }).limit(50);
  throwIfError(error);
  return (data ?? []).map(toFeedback);
}

export async function markSeen(ids: string[]): Promise<void> {
  expectAffected(await requireSupabase().from("guest_feedback").update({ seen_at: nowIso() }).in("id", ids).select("id"));
}

export async function feedbackBetween(restaurantId: string, from: string, to: string): Promise<Feedback[]> {
  const { start, end } = istBounds(from, to);
  const rows = await allRows((a, b) =>
    requireSupabase().from("guest_feedback").select(FIELDS).eq("restaurant_id", restaurantId).gte("created_at", start).lt("created_at", end)
      .order("created_at", { ascending: false }).order("id", { ascending: true }).range(a, b),
  );
  return rows.map((row) => toFeedback(row as Record<string, unknown>));
}

export async function tipsBetween(restaurantId: string, from: string, to: string): Promise<Tip[]> {
  const { start, end } = istBounds(from, to);
  const rows = await allRows((a, b) =>
    requireSupabase().from("tips").select("mode, amount, taken_by").eq("restaurant_id", restaurantId).gte("made_at", start).lt("made_at", end)
      .order("bill_id", { ascending: true }).range(a, b),
  );
  return rows.map((raw) => {
    const row = raw as Record<string, unknown>;
    return { mode: String(row.mode), amount: Number(row.amount), takenBy: String(row.taken_by ?? "") };
  });
}

/** False until 20270108000000_feedback_tips.sql has run. */
export async function tipsReady(): Promise<boolean> {
  const { error } = await requireSupabase().from("tips").select("bill_id").limit(1);
  return !error;
}

/** Said again, it corrects the amount. */
export async function saveTip(billId: string, amount: number, mode: TipMode): Promise<void> {
  const { error } = await requireSupabase().rpc("tip_save", { p_bill: billId, p_amount: amount, p_mode: mode });
  throwIfError(error);
}
