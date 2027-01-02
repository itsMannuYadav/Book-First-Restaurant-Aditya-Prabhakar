import { ownerOffer, type Offer } from "@/constants/offers";
import { normalizeWhatsApp } from "@/lib/menu/whatsapp";
import { OwnerAuthError } from "@/lib/owner/auth";
import { tellUpdatesOn } from "@/lib/reminders/whatsapp-server";
import { remindersByEmail, remindersByWhatsApp } from "@/lib/reminders/channels";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import type { AddOnStates, OwnerModules } from "@/types";

/** Table not there yet: 20270111000000_owner_offers.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "PGRST205"]);

export type OfferRow = { live_at: string | null; whatsapp: string | null; email_off: boolean; sent: string[] };

/** undefined: the table isn't there. null: nothing noted for this owner. */
async function loadRow(uid: string): Promise<OfferRow | null | undefined> {
  const { data, error } = await getServiceClient().from("owner_offers").select("live_at, whatsapp, email_off, sent").eq("owner_uid", uid).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return undefined;
  throwIfError(error);
  return data as OfferRow | null;
}

async function paidBefore(uid: string): Promise<boolean> {
  const { data, error } = await getServiceClient().from("platform_payments").select("id").eq("owner_uid", uid).eq("status", "paid").limit(1);
  throwIfError(error);
  return Boolean(data?.length);
}

/** What this owner's first payment gets right now. */
export async function currentOffer(uid: string, addOns: AddOnStates, modules: OwnerModules): Promise<Offer | null> {
  const [row, hasPaid] = await Promise.all([loadRow(uid), paidBefore(uid)]);
  return ownerOffer({ addOns, modules, liveAt: row?.live_at, hasPaid });
}

export type ReminderSettings = {
  /** null: this way of reminding isn't set up on the server. */
  email: boolean | null;
  whatsapp: { number: string | null } | null;
};

export async function reminderSettings(uid: string): Promise<ReminderSettings | null> {
  const byEmail = remindersByEmail();
  const byWhatsApp = remindersByWhatsApp();
  if (!byEmail && !byWhatsApp) return null;
  const row = await loadRow(uid);
  if (row === undefined) return null;
  return { email: byEmail ? !row?.email_off : null, whatsapp: byWhatsApp ? { number: row?.whatsapp ?? null } : null };
}

export async function saveReminders(uid: string, wanted: { email: boolean; whatsapp: string | null }): Promise<void> {
  const whatsapp = wanted.whatsapp ? normalizeWhatsApp(wanted.whatsapp) : null;
  if (wanted.whatsapp && !whatsapp) throw new OwnerAuthError("Enter a 10-digit WhatsApp number.", 422);
  const before = await loadRow(uid);
  const { error } = await getServiceClient().from("owner_offers").upsert({ owner_uid: uid, whatsapp, email_off: !wanted.email }, { onConflict: "owner_uid" });
  throwIfError(error);
  // Shows them at once that the number is right.
  if (whatsapp && whatsapp !== before?.whatsapp) await tellUpdatesOn(uid);
}

export async function stopReminderEmails(uid: string): Promise<void> {
  const { error } = await getServiceClient().from("owner_offers").upsert({ owner_uid: uid, email_off: true }, { onConflict: "owner_uid" });
  throwIfError(error);
}
