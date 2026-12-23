import { requireSupabase } from "@/lib/supabase/require";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";

export type ExtraPayment = { id: string; billLabel: string; amount: number; paymentId: string };

export async function listExtraPayments(restaurantId: string): Promise<ExtraPayment[]> {
  const { data, error } = await requireSupabase()
    .from("online_payments")
    .select("id, bill_label, amount, payment_id")
    .eq("restaurant_id", restaurantId)
    .eq("status", "extra")
    .is("refunded_at", null)
    .order("paid_at", { ascending: true })
    .limit(20);
  throwIfError(error);
  return (data ?? []).map((row) => ({ id: String(row.id), billLabel: String(row.bill_label), amount: Number(row.amount), paymentId: String(row.payment_id) }));
}

export async function markRefunded(id: string): Promise<void> {
  expectAffected(await requireSupabase().from("online_payments").update({ refunded_at: nowIso() }).eq("id", id).select("id"));
}
