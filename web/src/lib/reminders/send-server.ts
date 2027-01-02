import "server-only";
import { normalizeModules } from "@/constants/modules";
import { ownerOffer } from "@/constants/offers";
import { parseAddOns } from "@/constants/plan";
import { ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";
import type { OfferRow } from "@/lib/owner/offers-server";
import { platformKeys } from "@/lib/payments/platform";
import { remindersByEmail, remindersByWhatsApp, sendEmail, sendWhatsApp, stopSignature, type Mail } from "@/lib/reminders/channels";
import { planEndingEmail, planEndings, reminderDue, reminderEmail } from "@/lib/reminders/offer-reminder";
import { endingNotices } from "@/lib/reminders/whatsapp-notices";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import type { OwnerModules } from "@/types";

const PAGE = 500;
const NOT_RUN = new Set(["42P01", "PGRST205"]);

type OwnerRow = { uid: string; email: string; display_name: string; add_ons: unknown; modules: unknown };

/** The morning run: tells each owner once when an offer, a trial or paid time is about to end. */
export async function sendOwnerReminders(now = Date.now()): Promise<{ sent: number; failed: number }> {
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
      const name = owner.display_name.trim();
      const addOns = parseAddOns(owner.add_ons);
      let sent = row?.sent ?? [];

      /** Noted first, so two runs at once can't both send. */
      const once = async (key: string, send: () => Promise<void>) => {
        const made = await db.from("owner_offers").upsert({ owner_uid: owner.uid }, { onConflict: "owner_uid", ignoreDuplicates: true });
        throwIfError(made.error);
        const before = sent;
        const claim = await db.from("owner_offers").update({ sent: [...before, key] }).eq("owner_uid", owner.uid).not("sent", "cs", `{"${key}"}`).select("owner_uid");
        throwIfError(claim.error);
        if (!claim.data?.length) return;
        sent = [...before, key];
        try {
          await send();
          result.sent += 1;
        } catch (err) {
          console.error("[owner reminder]", owner.uid, key, err instanceof Error ? err.message : err);
          result.failed += 1;
          sent = before;
          await db.from("owner_offers").update({ sent: before }).eq("owner_uid", owner.uid);
        }
      };

      // Offers go by email only: on WhatsApp they would count as marketing.
      const offer = ownerOffer({ addOns, modules: normalizeModules(owner.modules as Partial<OwnerModules> | null), liveAt: row?.live_at, hasPaid: paid.has(owner.uid) }, now);
      if (byEmail && !row?.email_off && owner.email && platformKeys(owner.email)) {
        const stopLink = `${SITE_URL}/api/reminders/stop?u=${owner.uid}&s=${stopSignature(owner.uid)}`;
        const link = `${SITE_URL}${ROUTES.plan}`;
        const email = (key: string, mail: Mail) =>
          once(key, () =>
            sendEmail(owner.email, mail, `offer-${owner.uid}-${key}`, {
              "List-Unsubscribe": `<${stopLink}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            }),
          );
        if (reminderDue(offer, sent, now)) await email(offer.kind, reminderEmail({ name, offer, link, stopLink }));
        for (const { key, at, names } of planEndings(addOns, sent, now)) await email(key, planEndingEmail({ name, names, at, link, stopLink }));
      }

      const number = byWhatsApp && row?.whatsapp;
      if (number) for (const notice of endingNotices(name, addOns, sent, now)) await once(notice.key, () => sendWhatsApp(number, notice));
    }
    if (owners.length < PAGE) return result;
  }
}
