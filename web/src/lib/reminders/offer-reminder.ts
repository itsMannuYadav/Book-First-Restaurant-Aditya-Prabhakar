import { GRACE_DAYS, type Offer } from "@/constants/offers";
import { ADD_ONS, ADD_ON_KEYS, TRIAL_DAYS } from "@/constants/plan";
import type { Mail } from "@/lib/reminders/channels";
import type { AddOnStates } from "@/types";

const HOUR = 3_600_000;
/** How close to its end an offer is mentioned. The job runs once a day, so a little over a day. */
const LEAD: Record<Offer["kind"], number> = { launch: 26 * HOUR, trial: 50 * HOUR, grace: GRACE_DAYS * 24 * HOUR };

/** Each offer is mentioned once, near its end. */
export function reminderDue(offer: Offer | null, sent: readonly string[], nowMs: number): offer is Offer & { endsAt: string } {
  if (!offer?.endsAt || sent.includes(offer.kind)) return false;
  const left = Date.parse(offer.endsAt) - nowMs;
  // With under an hour left the message could arrive too late to be true.
  return left > HOUR && left <= LEAD[offer.kind];
}

/** "3 Jan, 4:30 pm" in India, rounded down so nobody is told a later time than the real one. */
export const endText = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).format(new Date(iso));

export const dealText = (offer: Offer) => (offer.bonusMonths ? "pay for 1 month, get 2" : `${offer.percent}% off your first month`);

const LINES: Record<Offer["kind"], string> = {
  launch: "Your menu is live, and your launch offer is still open. Pick the extras you need, like table ordering or GST billing.",
  trial: `Your ${TRIAL_DAYS}-day free trial is about to end. Pay before it does and your first month costs less. You keep every free day that is left.`,
  grace: "Your free trial has ended, so the extras are switched off. Your QR menu is still live and free. To switch them back on for less, pay before the offer ends.",
};

/** Paid extras that end in the next three days, grouped by when. `key` is noted so each goes out once. */
export function planEndings(states: AddOnStates, sent: readonly string[], nowMs: number): Array<{ key: string; at: string; names: string }> {
  const groups = new Map<string, string[]>();
  for (const key of ADD_ON_KEYS) {
    const at = states[key]?.paidUntil;
    if (!at || states[key]?.manual) continue;
    const left = Date.parse(at) - nowMs;
    if (left > HOUR && left <= 3 * 24 * HOUR) groups.set(at, [...(groups.get(at) ?? []), ADD_ONS[key].name]);
  }
  return [...groups].map(([at, names]) => ({ key: `plan-email:${at}`, at, names: names.length > 4 ? `${names.length} extras` : new Intl.ListFormat("en-IN").format(names) })).filter(({ key }) => !sent.includes(key));
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function reminderEmail(input: { name: string; offer: Offer & { endsAt: string }; link: string; stopLink: string }): Mail {
  const deal = dealText(input.offer);
  return mail({ ...input, title: deal[0].toUpperCase() + deal.slice(1), ends: `Ends ${endText(input.offer.endsAt)}`, body: LINES[input.offer.kind] });
}

export function planEndingEmail(input: { name: string; names: string; at: string; link: string; stopLink: string }): Mail {
  return mail({
    ...input,
    title: `Your ${input.names} plan is ending`,
    ends: `Paid till ${endText(input.at)}`,
    body: `To keep using ${input.names}, pay before then. The new time starts when the old one ends, so paying early loses you nothing. Pay for 5 months at once and you get 6.`,
  });
}

function mail(input: { name: string; title: string; ends: string; body: string; link: string; stopLink: string }): Mail {
  const { title, ends, body } = input;
  const hello = input.name ? `Hi ${input.name},` : "Hi,";
  const foot = "Nothing renews on its own, and your QR menu stays free either way.";
  return {
    subject: `${title}. ${ends}`,
    text: [hello, "", body, "", `${title}. ${ends}.`, `Open your plan: ${input.link}`, "", foot, `Stop these reminders: ${input.stopLink}`].join("\n"),
    html: `<!doctype html><html><body style="margin:0;background:#f8f8f7;font-family:Arial,Helvetica,sans-serif;color:#1c1917">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<div style="background:#fff;border-radius:16px;padding:24px">
<p style="margin:0 0 12px">${escape(hello)}</p>
<p style="margin:0 0 20px;line-height:1.5">${escape(body)}</p>
<div style="background:#fff1e8;border-radius:12px;padding:16px;margin-bottom:20px"><p style="margin:0;font-size:22px;font-weight:bold;color:#a8380a">${escape(title)}</p><p style="margin:4px 0 0">${escape(ends)}</p></div>
<a href="${escape(input.link)}" style="display:inline-block;background:#cf4308;color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:bold">Open my plan</a>
<p style="margin:20px 0 0;font-size:14px;color:#68625c">${escape(foot)}</p>
</div>
<p style="font-size:13px;color:#68625c;margin:16px 0 0"><a href="${escape(input.stopLink)}" style="color:#68625c">Stop these reminders</a></p>
</div></body></html>`,
  };
}
