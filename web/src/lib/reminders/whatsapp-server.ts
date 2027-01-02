import { remindersByWhatsApp, sendWhatsApp } from "@/lib/reminders/channels";
import { packNotice, paymentNotice, updatesOnNotice, type Notice } from "@/lib/reminders/whatsapp-notices";
import { parseAddOns } from "@/constants/plan";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import type { AddOnKey, AddOnStates } from "@/types";

/** Only to owners who gave their number. A message that fails never stops what it is about. */
async function tell(uid: string, write: (owner: { name: string; addOns: AddOnStates }) => Notice): Promise<void> {
  if (!remindersByWhatsApp()) return;
  try {
    const db = getServiceClient();
    const [note, user] = await Promise.all([
      db.from("owner_offers").select("whatsapp").eq("owner_uid", uid).maybeSingle(),
      db.from("users").select("display_name, add_ons").eq("uid", uid).maybeSingle(),
    ]);
    throwIfError(note.error);
    throwIfError(user.error);
    if (!note.data?.whatsapp || !user.data) return;
    const notice = write({ name: String(user.data.display_name ?? ""), addOns: parseAddOns(user.data.add_ons) });
    await sendWhatsApp(String(note.data.whatsapp), notice);
  } catch (err) {
    console.error("[whatsapp notice]", uid, err instanceof Error ? err.message : err);
  }
}

export const tellUpdatesOn = (uid: string) => tell(uid, ({ name }) => updatesOnNotice(name));

export const tellPaid = (uid: string, payment: { amount: number; id: string; addOns: AddOnKey[] }) => tell(uid, ({ name, addOns }) => paymentNotice(name, payment, addOns));

export const tellPackPaid = (uid: string, payment: { amount: number; id: string; messages: number }) => tell(uid, ({ name }) => packNotice(name, payment));
