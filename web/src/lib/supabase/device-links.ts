import { requireSupabase } from "@/lib/supabase/require";
import type { Unsubscribe } from "@/lib/supabase/realtime";
import { throwIfError } from "@/lib/supabase/rows";

export type Note = { id: number; from: string; to: string; kind: "hello" | "offer" | "answer"; body: string; billing: boolean };

export async function say(restaurantId: string, from: string, to: string, kind: Note["kind"], body = ""): Promise<void> {
  const { error } = await requireSupabase().rpc("device_say", { p_restaurant: restaurantId, p_from: from, p_to: to, p_kind: kind, p_body: body });
  throwIfError(error);
}

/** The newest note's number, to start listening from. Throws until 20270109000000_device_links.sql has run. */
export async function lastNote(restaurantId: string): Promise<number> {
  const { data, error } = await requireSupabase().from("device_links").select("id").eq("restaurant_id", restaurantId).order("id", { ascending: false }).limit(1);
  throwIfError(error);
  return Number(data?.[0]?.id ?? 0);
}

export async function notesAfter(restaurantId: string, after: number, me: string): Promise<Note[]> {
  const { data, error } = await requireSupabase()
    .from("device_links")
    .select("id, from_id, to_id, kind, body, billing")
    .eq("restaurant_id", restaurantId)
    .gt("id", after)
    .neq("from_id", me)
    .in("to_id", ["", me])
    .order("id", { ascending: true })
    .limit(100);
  throwIfError(error);
  return (data ?? []).map((row) => ({
    id: Number(row.id),
    from: String(row.from_id),
    to: String(row.to_id),
    kind: row.kind as Note["kind"],
    body: String(row.body),
    billing: Boolean(row.billing),
  }));
}

export function onNote(restaurantId: string, heard: () => void): Unsubscribe {
  const supabase = requireSupabase();
  const channel = supabase
    .channel(`device_links:${restaurantId}:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "device_links", filter: `restaurant_id=eq.${restaurantId}` }, heard)
    .subscribe();
  return () => void supabase.removeChannel(channel);
}

/**
 * Which of these orders and offline bills the server has. Someone who may not
 * see bills is told by the orders: they carry the bill they are on.
 */
export async function savedAlready(orderIds: string[], bills: Array<{ id: string; orderIds: string[]; hidden: boolean }>): Promise<Set<string>> {
  const db = requireSupabase();
  const seen = bills.filter((b) => !b.hidden).map((b) => b.id);
  const hidden = bills.filter((b) => b.hidden);
  const asked = [...new Set([...orderIds, ...hidden.flatMap((b) => b.orderIds)])];
  const [orders, found] = await Promise.all([
    asked.length ? db.from("orders").select("id, bill_id").in("id", asked) : null,
    seen.length ? db.from("bills").select("client_key").in("client_key", seen) : null,
  ]);
  throwIfError(orders?.error ?? found?.error ?? null);
  const billed = new Set((orders?.data ?? []).flatMap((x) => (x.bill_id ? [String(x.id)] : [])));
  return new Set([
    ...(orders?.data ?? []).map((x) => String(x.id)),
    ...(found?.data ?? []).map((x) => String(x.client_key)),
    ...hidden.filter((b) => b.orderIds.every((id) => billed.has(id))).map((b) => b.id),
  ]);
}
