import "server-only";
import { normalizeModules } from "@/constants/modules";
import { ownerOffer } from "@/constants/offers";
import { parseAddOns } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";
import type { OfferRow } from "@/lib/owner/offers-server";
import { platformKeys } from "@/lib/payments/platform";
import { remindersByEmail, remindersByWhatsApp, sendEmail, sendWhatsApp, stopSignature } from "@/lib/reminders/channels";
import { dealText, endText, reminderDue, reminderEmail } from "@/lib/reminders/offer-reminder";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import type { OwnerModules } from "@/types";

const PAGE = 500;
const NOT_RUN = new Set(["42P01", "PGRST205"]);

type OwnerRow = { uid: string; email: string; display_name: string; add_ons: unknown; modules: unknown };

/** The morning run: tells each owner once, near the end of their offer. */
export async function sendOfferReminders(now = Date.now()): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  const db = getServiceClient();
  const byEmail = remindersByEmail();
  const byWhatsApp = remindersByWhatsApp();

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("users")
      .select("uid, email, display_name, add_ons, modules")
      .eq("role", "owner")
      .eq("account_status", "active")
      .order("uid")
      .range(from, from + PAGE - 1);
    throwIfError(error);
    const owners = (data ?? []) as OwnerRow[];
    const ids = owners.map((o) => o.uid);
    if (!ids.length) return result;
    const [notes, payments] = await Promise.all([
      db.from("owner_offers").select("owner_uid, live_at, whatsapp, email_off, sent").in("owner_uid", ids),
      db.from("platform_payments").select("owner_uid").eq("status", "paid").in("owner_uid", ids),
    ]);
    if (notes.error?.code && NOT_RUN.has(notes.error.code)) return result;
    throwIfError(notes.error);
    throwIfError(payments.error);
    const rows = new Map((notes.data as Array<OfferRow & { owner_uid: string }>).map((row) => [row.owner_uid, row]));
    const paid = new Set((payments.data ?? []).map((row) => String(row.owner_uid)));

    for (const owner of owners) {
      const row = rows.get(owner.uid);
      const sent = row?.sent ?? [];
      const offer = ownerOffer(
        { addOns: parseAddOns(owner.add_ons), modules: normalizeModules(owner.modules as Partial<OwnerModules> | null), liveAt: row?.live_at, hasPaid: paid.has(owner.uid) },
        now,
      );
      if (!reminderDue(offer, sent, now) || !platformKeys(owner.email)) continue;
      const mail = byEmail && !row?.email_off && owner.email;
      const number = byWhatsApp && row?.whatsapp;
      if (!mail && !number) continue;

      // Noted first, so two runs at once can't both send.
      const made = await db.from("owner_offers").upsert({ owner_uid: owner.uid }, { onConflict: "owner_uid", ignoreDuplicates: true });
      throwIfError(made.error);
      const claim = await db.from("owner_offers").update({ sent: [...sent, offer.kind] }).eq("owner_uid", owner.uid).not("sent", "cs", `{${offer.kind}}`).select("owner_uid");
      throwIfError(claim.error);
      if (!claim.data?.length) continue;

      const name = owner.display_name.trim();
      const stopLink = `${SITE_URL}/api/reminders/stop?u=${owner.uid}&s=${stopSignature(owner.uid)}`;
      const tries = await Promise.allSettled([
        ...(mail
          ? [
              sendEmail(owner.email, reminderEmail({ name, offer, link: `${SITE_URL}${ROUTES.plan}`, stopLink }), `offer-${owner.uid}-${offer.kind}`, {
                "List-Unsubscribe": `<${stopLink}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              }),
            ]
          : []),
        ...(number ? [sendWhatsApp(number, process.env.WHATSAPP_OFFER_TEMPLATE || "offer_ending", [name || "there", dealText(offer), endText(offer.endsAt)])] : []),
      ]);
      for (const one of tries) if (one.status === "rejected") console.error("[offer reminder]", owner.uid, one.reason instanceof Error ? one.reason.message : one.reason);
      if (tries.some((one) => one.status === "fulfilled")) result.sent += 1;
      else {
        result.failed += 1;
        await db.from("owner_offers").update({ sent }).eq("owner_uid", owner.uid);
      }
    }
    if (owners.length < PAGE) return result;
  }
}
