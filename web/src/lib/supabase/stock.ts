import type { MoveKind, StockItem, StockMove, StockTotals, StockUse, Unit } from "@/features/stock/lib/stock";
import { requireSupabase } from "@/lib/supabase/require";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";

type Row = Record<string, unknown>;
const num = (value: unknown) => Number(value ?? 0);

/** A phone on bad signal can wait for minutes without this. */
const WAIT_MS = 15_000;

/** Table or function not there yet: 20261228000000_stock.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
export const stockNotSetUp = (err: unknown) => NOT_RUN.has(String((err as { code?: unknown } | null)?.code ?? ""));

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const signal = AbortSignal.timeout(WAIT_MS);
  const { data, error } = await requireSupabase().rpc(name, args).abortSignal(signal);
  // Trying again is safe: the same tap is counted once.
  if (error && signal.aborted) throw new Error("Network error. Check your connection and try again.");
  throwIfError(error);
  return data as T;
}

export async function listStockItems(restaurantId: string): Promise<StockItem[]> {
  const { data, error } = await requireSupabase().from("stock_items").select("*").eq("restaurant_id", restaurantId).order("name").limit(500);
  throwIfError(error);
  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    unit: row.unit as Unit,
    quantity: num(row.quantity),
    lowAt: num(row.low_at),
    cost: num(row.cost),
    stopsSale: row.stops_sale === true,
    countedAt: String(row.counted_at ?? ""),
  }));
}

export async function listStockUses(restaurantId: string): Promise<StockUse[]> {
  const uses: StockUse[] = [];
  // At most 1,000 rows come back at a time.
  for (;;) {
    const { data, error } = await requireSupabase()
      .from("stock_uses")
      .select("menu_item_id, choice_id, stock_item_id, quantity")
      .eq("restaurant_id", restaurantId)
      .order("menu_item_id").order("choice_id").order("stock_item_id")
      .range(uses.length, uses.length + 999);
    throwIfError(error);
    const rows = (data ?? []) as Row[];
    uses.push(...rows.map((row) => ({
      dishId: String(row.menu_item_id), choiceId: String(row.choice_id), itemId: String(row.stock_item_id), quantity: num(row.quantity),
    })));
    if (rows.length < 1000) return uses;
  }
}

export async function listStockMoves(itemId: string): Promise<StockMove[]> {
  const { data, error } = await requireSupabase().from("stock_moves").select("*").eq("stock_item_id", itemId).order("at", { ascending: false }).limit(30);
  throwIfError(error);
  return ((data ?? []) as Row[]).map((row) => ({
    id: num(row.id),
    kind: row.kind as MoveKind,
    day: String(row.day),
    change: num(row.change),
    leftAfter: num(row.left_after),
    value: num(row.value),
    note: String(row.note ?? ""),
    byName: String(row.by_name ?? ""),
  }));
}

export async function stockTotals(restaurantId: string, from: string, to: string): Promise<StockTotals[]> {
  const rows = await call<Row[]>("stock_summary", { p_restaurant: restaurantId, p_from: from, p_to: to });
  return rows.map((row) => ({
    itemId: String(row.stock_item_id),
    bought: num(row.bought), boughtValue: num(row.bought_value),
    sold: num(row.sold), soldValue: num(row.sold_value),
    wasted: num(row.wasted), wastedValue: num(row.wasted_value),
    missing: num(row.missing), missingValue: num(row.missing_value),
  }));
}

export type NewStockItem = { name: string; unit: Unit; quantity: number; cost: number; lowAt: number; dishId?: string };

export const addStockItem = (restaurantId: string, item: NewStockItem) =>
  call<string>("stock_add", {
    p_restaurant: restaurantId, p_name: item.name, p_unit: item.unit, p_quantity: item.quantity,
    p_cost: item.cost, p_low_at: item.lowAt, p_dish: item.dishId ?? null,
  });

/** `amount`: how much was bought or thrown away, or how much there is now. */
export const moveStock = (
  itemId: string, kind: "bought" | "wasted" | "counted", amount: number, key: string, more: { paid?: number; note?: string } = {},
) => call<{ change: number; value: number; left: number }>("stock_move", {
  p_item: itemId, p_kind: kind, p_amount: amount, p_key: key, p_paid: more.paid ?? 0, p_note: more.note ?? "",
});

export const undoStockMove = (id: number) => call<void>("stock_undo", { p_move: id });

export const saveRecipe = (dishId: string, uses: Array<Omit<StockUse, "dishId">>) =>
  call<void>("stock_set_recipe", { p_dish: dishId, p_lines: uses.map((u) => ({ item: u.itemId, choice: u.choiceId, quantity: u.quantity })) });

export async function updateStockItem(id: string, change: Pick<StockItem, "name" | "lowAt" | "stopsSale">): Promise<void> {
  expectAffected(
    await requireSupabase().from("stock_items").update({ name: change.name, low_at: change.lowAt, stops_sale: change.stopsSale }).eq("id", id).select("id"),
  );
}

export async function deleteStockItem(id: string): Promise<void> {
  expectAffected(await requireSupabase().from("stock_items").delete().eq("id", id).select("id"));
}

export type DishLeft = { dishId: string; left: number; onSale: boolean };

/** Portions left of the dishes that are counted. */
export async function listDishesLeft(restaurantId: string): Promise<DishLeft[]> {
  const rows = await call<Row[]>("stock_left", { p_restaurant: restaurantId });
  return rows.map((row) => ({ dishId: String(row.menu_item_id), left: num(row.portions), onSale: row.is_available === true }));
}
