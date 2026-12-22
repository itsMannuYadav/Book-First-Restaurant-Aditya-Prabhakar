import type { CustomerDetail, CustomerList, GuestCard, Loyalty } from "@/features/customers/lib/customers";
import { ownerFetch } from "@/lib/owner/api-client";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";

/** A phone on bad signal can wait for minutes without this. */
const WAIT_MS = 15_000;

/** Table or function not there yet: 20261229000000_customers.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
export const customersNotSetUp = (err: unknown) => NOT_RUN.has(String((err as { code?: unknown } | null)?.code ?? ""));

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const signal = AbortSignal.timeout(WAIT_MS);
  const { data, error } = await requireSupabase().rpc(name, args).abortSignal(signal);
  if (error && signal.aborted) throw new Error("Network error. Check your connection and try again.");
  throwIfError(error);
  return data as T;
}

export const listCustomers = (restaurantId: string) => call<CustomerList>("customer_list", { p_restaurant: restaurantId });

export const getCustomer = (restaurantId: string, phone: string) =>
  call<CustomerDetail>("customer_detail", { p_restaurant: restaurantId, p_phone: phone });

/** Null when it isn't a whole phone number. */
export const getGuestCard = (restaurantId: string, phone: string) =>
  call<GuestCard | null>("customer_card", { p_restaurant: restaurantId, p_phone: phone });

export const saveCustomer = (restaurantId: string, phone: string, change: { name: string; note: string; offers: boolean }) =>
  call<void>("customer_save", { p_restaurant: restaurantId, p_phone: phone, p_name: change.name, p_note: change.note, p_offers: change.offers });

export const saveOffers = (restaurantId: string, phone: string, offers: boolean) =>
  call<void>("customer_offers", { p_restaurant: restaurantId, p_phone: phone, p_offers: offers });

export const saveLoyalty = (restaurantId: string, loyalty: Loyalty) =>
  call<Loyalty>("loyalty_save", {
    p_restaurant: restaurantId, p_active: loyalty.active, p_visits: loyalty.visits,
    p_kind: loyalty.kind, p_value: loyalty.value, p_min_bill: loyalty.minBill,
  });

/** Through the server: a browser may not touch finished bills. */
export const forgetCustomer = (restaurantId: string, phone: string) =>
  ownerFetch<{ ok: true }>("/api/customers/forget", { method: "POST", body: JSON.stringify({ restaurantId, phone }) });
