import type { CashCount, CashState } from "@/features/cash/lib/cash";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";

/** A phone on bad signal can wait for minutes without this. */
const WAIT_MS = 15_000;

/** Function not there yet: 20270101000000_cash_count.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
export const cashNotSetUp = (err: unknown) => NOT_RUN.has(String((err as { code?: unknown } | null)?.code ?? ""));

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const signal = AbortSignal.timeout(WAIT_MS);
  const { data, error } = await requireSupabase().rpc(name, args).abortSignal(signal);
  if (error && signal.aborted) throw new Error("Network error. Check your connection and try again.");
  throwIfError(error);
  return data as T;
}

export const loadCash = (restaurantId: string) => call<CashState>("cash_state", { p_restaurant: restaurantId });

export const openCash = (restaurantId: string, opening: number) =>
  call<CashState>("cash_open", { p_restaurant: restaurantId, p_opening: opening });

export const moveCash = (restaurantId: string, move: { id: string; kind: "in" | "out"; amount: number; reason: string }) =>
  call<CashState>("cash_move", { p_restaurant: restaurantId, p_id: move.id, p_kind: move.kind, p_amount: move.amount, p_reason: move.reason });

export const undoCashMove = (restaurantId: string, id: string) =>
  call<CashState>("cash_move_undo", { p_restaurant: restaurantId, p_id: id });

export const closeCash = (restaurantId: string, countId: string, close: { counted: number; left: number; pieces: Record<string, number>; note: string }) =>
  call<CashCount>("cash_close", {
    p_restaurant: restaurantId, p_count: countId, p_counted: close.counted, p_left: close.left, p_pieces: close.pieces, p_note: close.note,
  });

export const countCashAgain = (restaurantId: string, countId: string) =>
  call<CashState>("cash_reopen", { p_restaurant: restaurantId, p_count: countId });
