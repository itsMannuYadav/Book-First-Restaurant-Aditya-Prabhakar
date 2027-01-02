import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { loadAccount } from "@/lib/owner/auth";
import { tokensMatch } from "@/lib/orders/tokens";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";

const ASKABLE = ["pending", "confirmed", "ready", "completed"];

/** Indian numbers the way staff type them. null: not a phone number. */
export function tidyPhone(phone: string): string | null {
  const digits = normalizeWhatsApp(phone);
  return digits && (/^91\d{10}$/.test(digits) ? digits.slice(2) : `+${digits}`);
}

/** Whether this restaurant makes bills, so a guest's number is of use. */
export async function makesBills(restaurantId: string): Promise<boolean> {
  const { data, error } = await getServiceClient().from("restaurants").select("owner_id").eq("id", restaurantId).maybeSingle();
  throwIfError(error);
  if (!data) return false;
  const account = await loadAccount(String(data.owner_id));
  return !account.suspended && account.modules.billing;
}

/**
 * The last digits of the number this guest gave for their bill, "" before they
 * give one. null: not their order, the table is closed, or no bills are made here.
 */
export async function billPhone(orderId: string, token: string): Promise<string | null> {
  const { data, error } = await getServiceClient().from("orders").select("*").eq("id", orderId).maybeSingle();
  throwIfError(error);
  if (!data || !tokensMatch(token, String(data.access_token_hash ?? ""))) return null;
  // Orders taken by staff or from apps can hold a number the guest didn't give here.
  if (data.closed_at || !ASKABLE.includes(data.status) || (data.source ?? "guest") !== "guest") return null;
  if (!(await makesBills(String(data.restaurant_id)))) return null;
  return String(data.customer_phone ?? "").slice(-4);
}

/** Empty takes the number off again. null: nothing was saved. */
export async function saveBillPhone(orderId: string, token: string, phone: string): Promise<string | null> {
  const kept = phone ? tidyPhone(phone) : "";
  if (kept === null || (await billPhone(orderId, token)) === null) return null;
  const { data, error } = await getServiceClient().from("orders").update({ customer_phone: kept }).eq("id", orderId).is("closed_at", null).select("id");
  throwIfError(error);
  return data?.length ? kept.slice(-4) : null;
}
