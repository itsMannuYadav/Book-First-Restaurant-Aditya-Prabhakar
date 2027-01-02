import { BUSY_DAY, MESSAGE_COST, type MessageUse } from "@/constants/guest-messages";
import { ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";
import { istDay } from "@/features/reports/lib/days";
import { getAdminEmails } from "@/lib/admin/emails";
import { remindersByEmail, sendEmail, type Mail } from "@/lib/reminders/channels";
import { guestMessagesOn, messageUse } from "@/lib/whatsapp/guest-server";

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** null when nobody was very busy yesterday. */
export function busyEmail(owners: MessageUse[]): Mail | null {
  const busy = owners.filter((owner) => owner.yesterday >= BUSY_DAY).sort((a, b) => b.yesterday - a.yesterday);
  if (!busy.length) return null;
  const lines = busy.map((o) => `${o.name || o.email || o.owner_uid}: ${o.yesterday} yesterday, ${o.month} this month (about ₹${(o.month * MESSAGE_COST).toFixed(2)} to us)`);
  const link = `${SITE_URL}${ROUTES.admin}`;
  return {
    subject: `WhatsApp bills: ${busy.length} very busy yesterday`,
    text: [`Sent ${BUSY_DAY} or more bills on WhatsApp yesterday:`, "", ...lines, "", link].join("\n"),
    html: `<p>Sent ${BUSY_DAY} or more bills on WhatsApp yesterday:</p><ul>${lines.map((line) => `<li>${escape(line)}</li>`).join("")}</ul><p><a href="${link}">Open the team console</a></p>`,
  };
}

/** With the morning run. */
export async function tellTeamWhoIsBusy(): Promise<void> {
  if (!guestMessagesOn() || !remindersByEmail()) return;
  const mail = busyEmail((await messageUse()) ?? []);
  if (!mail) return;
  const day = istDay(new Date());
  await Promise.all(getAdminEmails().map((to) => sendEmail(to, mail, `busy-${day}-${to}`)));
}
