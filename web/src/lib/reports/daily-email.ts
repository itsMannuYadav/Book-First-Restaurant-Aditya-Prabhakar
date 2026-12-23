import { round2 } from "@/features/billing/lib/bill-calcs";
import { money } from "@/features/pos/lib/pos";
import { modesOf, MODE_LABEL, dayText, type SalesReport } from "@/features/reports/lib/report";
import { addDays, istDay, istHour } from "@/features/reports/lib/days";
import { REASON_KIND_LABEL } from "@/lib/pos/reasons";
import type { MoneyLogEntry } from "@/types";

export type CashClose = { counted: number; expected: number; closedBy: string };

export type DailyEmail = { subject: string; text: string; html: string };

/** Which day a run reports on. After midnight that is the day that just ended. */
export const reportDay = (now: Date) => (istHour(now.toISOString()) < 12 ? addDays(istDay(now), -1) : istDay(now));

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A shut day has nothing to say. */
export const worthSending = (report: SalesReport, cash: CashClose[]) =>
  Boolean(report.bills || report.unpaid.count || report.voided.count || report.unbilled.count || report.cancelled.count || cash.length);

/** Plain words first: sales, does the cash add up, and who took money off. */
export function dailyEmail(input: {
  restaurant: string;
  currency: string;
  day: string;
  report: SalesReport;
  log: MoneyLogEntry[];
  cash: CashClose[];
  link: string;
}): DailyEmail {
  const { restaurant, currency, day, report, log, cash, link } = input;
  const m = (n: number) => money(currency, n);
  const gapText = (c: CashClose) => {
    const gap = round2(c.counted - c.expected);
    return gap === 0 ? "adds up" : `${m(Math.abs(gap))} ${gap < 0 ? "short" : "over"}`;
  };

  type Row = [label: string, value: string, alarm?: boolean];
  const sections: Array<{ title: string; rows: Row[] }> = [
    {
      title: "Sales",
      rows: [
        ["Bills", String(report.bills)],
        ["Average bill", m(report.average)],
        ...modesOf(report).filter((mode) => report.byMode[mode] > 0).map((mode): Row => [MODE_LABEL[mode], m(report.byMode[mode])]),
        ...(report.paidBack ? [["Old khata paid back", m(report.paidBack)] as Row] : []),
      ],
    },
    {
      title: "Cash count",
      rows: cash.length
        ? cash.map((c): Row => [`Counted by ${c.closedBy || "owner"}`, `${m(c.counted)}, ${gapText(c)}`, round2(c.counted - c.expected) < 0])
        : [["Not counted", "Nobody closed the cash count"]],
    },
  ];
  const checks: Row[] = [
    ["Bills not paid yet", report.unpaid],
    ["Voided bills", report.voided],
    ["Closed without a bill", report.unbilled],
    ["Cancelled orders", report.cancelled],
  ].flatMap(([label, row]) => {
    const { count, amount } = row as { count: number; amount: number };
    return count ? [[`${label as string} (${count})`, m(amount), true] as Row] : [];
  });
  if (report.discounts > 0) checks.push(["Discounts", m(report.discounts)]);
  if (checks.length) sections.push({ title: "Check these", rows: checks });
  if (log.length) {
    sections.push({
      title: "Who took money off, and why",
      rows: log.slice(0, 15).map((entry): Row => [
        `${REASON_KIND_LABEL[entry.kind]}: ${entry.label}. ${entry.reason || "No reason given"} (${entry.madeBy || "owner"})`,
        m(entry.amount),
      ]),
    });
  }
  if (report.dishes.length) sections.push({ title: "Sold most", rows: report.dishes.slice(0, 5).map((d): Row => [d.name, `× ${d.quantity}`]) });

  const short = cash.reduce((sum, c) => sum + Math.min(0, round2(c.counted - c.expected)), 0);
  const subject = `${m(report.sales)} on ${dayText(day)}${short < 0 ? `, cash ${m(Math.abs(short))} short` : ""} · ${restaurant}`;
  const text = [
    `${restaurant}, ${dayText(day)}`,
    `Money received: ${m(report.sales)}`,
    ...sections.flatMap((s) => ["", s.title.toUpperCase(), ...s.rows.map(([label, value]) => `${label}: ${value}`)]),
    "",
    `Full report: ${link}`,
    "To stop these emails, open Reports in My Menu and turn off Daily email.",
  ].join("\n");

  const cell = "padding:6px 0;border-bottom:1px solid #eee;font-size:15px;vertical-align:top";
  const html = `<!doctype html><html><body style="margin:0;background:#f7f4ef;font-family:Arial,Helvetica,sans-serif;color:#1c1917">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<p style="margin:0;color:#57534e">${escape(restaurant)}, ${escape(dayText(day))}</p>
<p style="margin:4px 0 0;font-size:34px;font-weight:bold">${escape(m(report.sales))}</p>
<p style="margin:0 0 16px;color:#57534e">Money received</p>
${sections
  .map(
    (s) => `<div style="background:#fff;border-radius:12px;padding:16px;margin-bottom:12px"><p style="margin:0 0 6px;font-weight:bold">${escape(s.title)}</p><table role="presentation" width="100%" style="border-collapse:collapse">${s.rows
      .map(([label, value, alarm]) => `<tr><td style="${cell}">${escape(label)}</td><td align="right" style="${cell};padding-left:12px;font-weight:bold${alarm ? ";color:#b91c1c" : ""}">${escape(value)}</td></tr>`)
      .join("")}</table></div>`,
  )
  .join("\n")}
<p style="margin:20px 0"><a href="${escape(link)}" style="background:#c2410c;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:bold">Open the full report</a></p>
<p style="font-size:13px;color:#57534e">To stop these emails, open Reports in My Menu and turn off Daily email.</p>
</div></body></html>`;
  return { subject, text, html };
}
