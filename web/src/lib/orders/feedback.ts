import { tokensMatch } from "@/lib/orders/tokens";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";

/** 20270108000000_feedback_tips.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "PGRST205"]);

/** undefined: guests aren't asked here. */
export async function feedbackState(orderId: string): Promise<"open" | "sent" | undefined> {
  const { data, error } = await getServiceClient().from("guest_feedback").select("id").eq("order_id", orderId).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return undefined;
  throwIfError(error);
  return data ? "sent" : "open";
}

/** false: not their order, or the meal isn't over. Sent twice, the first stays. */
export async function saveFeedback(orderId: string, token: string, rating: number, note: string): Promise<boolean> {
  const db = getServiceClient();
  const { data, error } = await db.from("orders").select("restaurant_id, table_label, status, access_token_hash").eq("id", orderId).maybeSingle();
  throwIfError(error);
  if (!data || data.status !== "completed" || !tokensMatch(token, String(data.access_token_hash ?? ""))) return false;
  const saved = await db
    .from("guest_feedback")
    .upsert({ restaurant_id: data.restaurant_id, order_id: orderId, table_label: data.table_label ?? "", rating, note }, { onConflict: "order_id", ignoreDuplicates: true });
  throwIfError(saved.error);
  return true;
}
