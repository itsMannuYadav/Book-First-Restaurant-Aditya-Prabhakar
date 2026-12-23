import "server-only";
import { SITE_URL } from "@/constants/site";
import { ROUTES } from "@/constants/routes";
import { buildReport } from "@/features/reports/lib/report";
import { istBounds } from "@/features/reports/lib/days";
import { loadAccount, OwnerAuthError } from "@/lib/owner/auth";
import { dailyEmail, reportDay, worthSending, type CashClose } from "@/lib/reports/daily-email";
import { loadReportRows } from "@/lib/supabase/reports";
import { throwIfError } from "@/lib/supabase/rows";
import { getServiceClient } from "@/lib/supabase/server";
import { nowIso } from "@/lib/utils/string";

/** Table not there yet: 20270103000000_report_email.sql wasn't run. */
const NOT_RUN = new Set(["42P01", "PGRST205"]);

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.REPORT_EMAIL_FROM && process.env.CRON_SECRET);

type Place = { id: string; name: string; currency: string; ownerId: string };

async function placeOf(restaurantId: string): Promise<Place | null> {
  const { data, error } = await getServiceClient().from("restaurants").select("id, name, currency, owner_id").eq("id", restaurantId).maybeSingle();
  throwIfError(error);
  return data ? { id: String(data.id), name: String(data.name), currency: String(data.currency ?? "₹"), ownerId: String(data.owner_id) } : null;
}

async function ownPlace(ownerId: string, restaurantId: string): Promise<Place> {
  const place = await placeOf(restaurantId);
  if (!place || place.ownerId !== ownerId) throw new OwnerAuthError("Restaurant not found.", 404);
  return place;
}

/** Always the owner's own login address. */
async function addressOf(ownerId: string): Promise<string> {
  const { data, error } = await getServiceClient().from("users").select("email").eq("uid", ownerId).maybeSingle();
  throwIfError(error);
  return String(data?.email ?? "").trim();
}

/** Null: not available here yet, so the page shows nothing. */
export async function emailSetting(ownerId: string, restaurantId: string): Promise<{ on: boolean; email: string } | null> {
  if (!emailConfigured()) return null;
  await ownPlace(ownerId, restaurantId);
  const { data, error } = await getServiceClient().from("report_emails").select("restaurant_id").eq("restaurant_id", restaurantId).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  return { on: Boolean(data), email: await addressOf(ownerId) };
}

export async function setEmail(ownerId: string, restaurantId: string, on: boolean): Promise<void> {
  await ownPlace(ownerId, restaurantId);
  const table = getServiceClient().from("report_emails");
  const { error } = on
    ? await table.upsert({ restaurant_id: restaurantId, updated_at: nowIso() }, { onConflict: "restaurant_id" })
    : await table.delete().eq("restaurant_id", restaurantId);
  throwIfError(error);
}

async function cashClosed(restaurantId: string, day: string): Promise<CashClose[]> {
  const { start, end } = istBounds(day, day);
  const { data, error } = await getServiceClient()
    .from("cash_counts")
    .select("counted, expected, closed_by")
    .eq("restaurant_id", restaurantId)
    .gte("closed_at", start)
    .lt("closed_at", end)
    .order("closed_at", { ascending: true });
  if (error?.code && NOT_RUN.has(error.code)) return [];
  throwIfError(error);
  return (data ?? []).map((row) => ({ counted: Number(row.counted), expected: Number(row.expected), closedBy: String(row.closed_by ?? "") }));
}

async function post(to: string, mail: { subject: string; html: string; text: string }, key: string): Promise<void> {
  const response = await fetch(process.env.RESEND_BASE_URL || "https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify({ from: process.env.REPORT_EMAIL_FROM, to: [to], ...mail }),
  });
  if (!response.ok) throw new Error(`Email service answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** Sends one day. False when there was nothing to report. */
export async function sendReport(place: Place, day: string, options: { always?: boolean; key: string }): Promise<boolean> {
  const to = await addressOf(place.ownerId);
  if (!to) return false;
  const [rows, cash] = await Promise.all([loadReportRows(place.id, day, day, getServiceClient()), cashClosed(place.id, day)]);
  const report = buildReport(rows.bills, rows.closed, rows.cancelled, rows.appOrders, rows.served, rows.paidBack);
  if (!options.always && !worthSending(report, cash)) return false;
  await post(to, dailyEmail({ restaurant: place.name, currency: place.currency, day, report, log: rows.log, cash, link: `${SITE_URL}${ROUTES.reports}` }), options.key);
  return true;
}

/** The owner asked to see one now. */
export async function sendNow(ownerId: string, restaurantId: string): Promise<void> {
  const place = await ownPlace(ownerId, restaurantId);
  await sendReport(place, reportDay(new Date()), { always: true, key: crypto.randomUUID() });
}

/** The nightly run. One restaurant's trouble must not stop the others'. */
export async function sendAll(now = new Date()): Promise<{ day: string; sent: number; quiet: number; failed: number }> {
  const db = getServiceClient();
  const day = reportDay(now);
  const result = { day, sent: 0, quiet: 0, failed: 0 };
  const { data, error } = await db.from("report_emails").select("restaurant_id, sent_for").or(`sent_for.is.null,sent_for.lt.${day}`).order("restaurant_id").limit(500);
  if (error?.code && NOT_RUN.has(error.code)) return result;
  throwIfError(error);

  const one = async (restaurantId: string, before: string | null) => {
    // Taken first, so two runs at once don't both send.
    const claim = db.from("report_emails").update({ sent_for: day }).eq("restaurant_id", restaurantId);
    const { data: mine } = await (before === null ? claim.is("sent_for", null) : claim.eq("sent_for", before)).select("restaurant_id");
    if (!mine?.length) return;
    try {
      const place = await placeOf(restaurantId);
      const account = place && (await loadAccount(place.ownerId));
      if (!place || !account || account.suspended || !account.modules.billing) {
        result.quiet += 1;
        return;
      }
      result[(await sendReport(place, day, { key: `day-${restaurantId}-${day}` })) ? "sent" : "quiet"] += 1;
    } catch (err) {
      result.failed += 1;
      console.error("[daily report]", restaurantId, err instanceof Error ? err.message : err);
      await db.from("report_emails").update({ sent_for: before }).eq("restaurant_id", restaurantId);
    }
  };
  const rows = [...((data ?? []) as Array<{ restaurant_id: string; sent_for: string | null }>)];
  // Two at a time: that is what the email service takes per second.
  await Promise.all([0, 1].map(async () => {
    for (let row = rows.shift(); row; row = rows.shift()) await one(row.restaurant_id, row.sent_for);
  }));
  return result;
}
