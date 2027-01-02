import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "@/constants/site";
import type { Notice } from "@/lib/reminders/whatsapp-notices";

/** How the site reaches an owner outside the app. */

export const remindersByEmail = () => Boolean(process.env.RESEND_API_KEY && process.env.REPORT_EMAIL_FROM && process.env.CRON_SECRET);
export const remindersByWhatsApp = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.CRON_SECRET);

export type Mail = { subject: string; html: string; text: string };

/** The same `key` twice sends one email. */
export async function sendEmail(to: string, mail: Mail, key: string, headers?: Record<string, string>): Promise<void> {
  const response = await fetch(process.env.RESEND_BASE_URL || "https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify({ from: process.env.REPORT_EMAIL_FROM, to: [to], ...mail, ...(headers ? { headers } : {}) }),
  });
  if (!response.ok) throw new Error(`Email service answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** WhatsApp said no, so nothing was sent. */
export class WhatsAppRefused extends Error {}

/**
 * One of our approved WhatsApp templates. The words live in Meta's WhatsApp
 * Manager (see docs/whatsapp-reminders.md). It is refused unless it has exactly
 * the blanks, and the picture or none, that Meta approved.
 */
export async function sendWhatsApp(to: string, { template, values, banner, link }: Notice, guest?: { from?: string; ref: string }): Promise<void> {
  const version = process.env.WHATSAPP_API_VERSION || "v26.0";
  const response = await fetch(`https://graph.facebook.com/${version}/${guest?.from ?? process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      // Comes back with the delivery report.
      ...(guest ? { biz_opaque_callback_data: guest.ref } : {}),
      template: {
        name: template,
        language: { code: "en" },
        components: [
          ...(banner ? [{ type: "header", parameters: [{ type: "image", image: { link: `${SITE_URL}/whatsapp/${banner}.png` } }] }] : []),
          { type: "body", parameters: values.map((text) => ({ type: "text", text })) },
          ...(link ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: link }] }] : []),
        ],
      },
    }),
  });
  if (!response.ok) throw new WhatsAppRefused(`WhatsApp answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** Signs the "stop these emails" link, so it works without signing in and only for its owner. */
export const stopSignature = (uid: string) => createHmac("sha256", process.env.CRON_SECRET ?? "").update(`stop-reminders|${uid}`).digest("hex");

export function validStop(uid: string, given: string): boolean {
  if (!process.env.CRON_SECRET) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(stopSignature(uid));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Vercel sends CRON_SECRET along when it starts a scheduled job. */
export function fromCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === wanted.length && timingSafeEqual(given, wanted);
}
