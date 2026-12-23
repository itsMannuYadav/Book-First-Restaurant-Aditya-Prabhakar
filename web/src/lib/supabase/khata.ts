import type { CreditEntry, CreditState } from "@/features/khata/lib/khata";
import { ownerFetch } from "@/lib/owner/api-client";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";
import type { Bill, PaymentMode } from "@/types";

const WAIT_MS = 15_000;
/** Table or function not there yet: 20270105000000_khata.sql wasn't run. */
export const KHATA_NOT_RUN = new Set(["42P01", "42703", "42883", "PGRST202", "PGRST205"]);
export const khataNotSetUp = (err: unknown) => KHATA_NOT_RUN.has(String((err as { code?: unknown } | null)?.code ?? ""));

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const signal = AbortSignal.timeout(WAIT_MS);
  const { data, error } = await requireSupabase().rpc(name, args).abortSignal(signal);
  if (error && signal.aborted) throw new Error("Network error. Check your connection and try again.");
  throwIfError(error);
  return data as T;
}

export const loadKhata = (restaurantId: string) => call<CreditState>("credit_state", { p_restaurant: restaurantId });
export const loadKhataEntries = (restaurantId: string, accountId: string) =>
  call<CreditEntry[]>("credit_history", { p_restaurant: restaurantId, p_account: accountId });

export const saveKhataAccount = (
  restaurantId: string,
  account: { id: string; name: string; phone: string; maxOwed: number | null; closed?: boolean },
) =>
  call<CreditState>("credit_save", {
    p_restaurant: restaurantId, p_id: account.id, p_name: account.name, p_phone: account.phone, p_max: account.maxOwed, p_closed: account.closed ?? false,
  });

/** `id` is kept for a retry, so nothing is written twice. */
export const addKhataEntry = (
  restaurantId: string,
  accountId: string,
  entry: { id: string; kind: "payment" | "old"; amount: number; mode?: PaymentMode; label?: string },
) =>
  call<CreditState>("credit_add", {
    p_restaurant: restaurantId, p_account: accountId, p_id: entry.id, p_kind: entry.kind, p_amount: entry.amount, p_mode: entry.mode ?? null, p_label: entry.label ?? "",
  });

export const undoKhataEntry = (restaurantId: string, id: string) => call<CreditState>("credit_undo", { p_restaurant: restaurantId, p_id: id });

/** The bill is settled; the amount goes on the account. */
export const chargeBill = (restaurantId: string, accountId: string, billId: string) =>
  ownerFetch<{ bill: Bill }>("/api/credit/charge", { method: "POST", body: JSON.stringify({ restaurantId, accountId, billId }) }).then((x) => x.bill);
