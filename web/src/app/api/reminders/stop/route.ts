import { validStop } from "@/lib/reminders/channels";
import { isServerConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

const UID = /^[0-9a-f-]{36}$/;

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;background:#f8f8f7;color:#1c1917;font-family:system-ui,sans-serif"><main style="max-width:420px;margin:15vh auto;padding:0 20px;text-align:center"><h1 style="font-size:24px">${title}</h1>${body}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

function ownerIn(request: Request): string | null {
  const params = new URL(request.url).searchParams;
  const uid = params.get("u") ?? "";
  return isServerConfigured() && UID.test(uid) && validStop(uid, params.get("s") ?? "") ? uid : null;
}

const BROKEN = () => page("This link doesn’t work", "<p>Open the Plan page in My Menu to turn reminders off.</p>", 400);

/** Only asks: mail scanners open links by themselves, and must not switch anything off. */
export function GET(request: Request) {
  if (!ownerIn(request)) return BROKEN();
  return page(
    "Stop offer reminders?",
    `<p>You won’t get emails about your offer or trial ending.</p><form method="post"><button style="border:0;border-radius:12px;background:#cf4308;color:#fff;font-size:16px;font-weight:600;padding:14px 22px">Stop reminders</button></form>`,
  );
}

/** The button above, and the unsubscribe button mail apps show. */
export async function POST(request: Request) {
  const uid = ownerIn(request);
  if (!uid) return BROKEN();
  const { stopReminderEmails } = await import("@/lib/owner/offers-server");
  await stopReminderEmails(uid);
  return page("Done", "<p>No more reminder emails. You can turn them back on from the Plan page.</p>");
}
