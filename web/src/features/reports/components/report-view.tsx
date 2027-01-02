"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { BillChecks } from "@/features/billing/components/bill-checks";
import { money } from "@/features/pos/lib/pos";
import { TallyDialog } from "@/features/reports/components/tally-dialog";
import type { CreditPaid } from "@/features/khata/lib/khata";
import { modesOf, MODE_LABEL, appOrdersCsv, billsCsv, dayText, saveCsv, type SalesReport } from "@/features/reports/lib/report";
import { printSlip, usePrinterSetup } from "@/features/printing/lib/printer";
import { daysText } from "@/features/reports/components/report-slip";
import { channelName } from "@/lib/channels/names";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import { MoneyLog } from "@/features/reports/components/money-log";
import type { MoneyLogEntry, Restaurant, Bill, OwnerOrderView } from "@/types";

const hourText = (hour: number) =>
  new Date(Date.UTC(2026, 0, 1, hour)).toLocaleTimeString("en-IN", { hour: "numeric", timeZone: "UTC" });

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border bg-card p-5", className)}>
      <h2 className="mb-3 font-heading text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Lines({ rows }: { rows: Array<[label: string, value: string, strong?: boolean]> }) {
  return (
    <dl className="space-y-2">
      {rows.map(([label, value, strong]) => (
        <div key={label} className={cn("flex justify-between gap-4", strong && "border-t border-border pt-2 font-bold")}>
          <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Label, bar and amount: readable as a list, comparable at a glance. */
function Bars({ rows }: { rows: Array<{ key: string; label: string; note?: string; value: number; text: string }> }) {
  const most = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">
              {row.label}
              {row.note ? <span className="text-sm text-muted-foreground"> · {row.note}</span> : null}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{row.text}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-brand" style={{ width: `${(row.value / most) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ReportView({
  report,
  bills,
  appOrders,
  currency,
  from,
  to,
  printHref,
  restaurant,
  log = [],
  paidBack = [],
  full = true,
}: {
  /** False with billing alone: what came in, what to check, GST and Excel. */
  full?: boolean;
  report: SalesReport;
  bills: Bill[];
  appOrders: OwnerOrderView[];
  currency: string;
  from: string;
  to: string;
  /** Missing in the demo. */
  printHref?: string;
  restaurant?: Restaurant;
  log?: MoneyLogEntry[];
  /** Khata payments, for Tally. */
  paidBack?: (CreditPaid & { id: string })[];
}) {
  const m = (n: number) => money(currency, n);
  const { mode } = usePrinterSetup();
  const [tally, setTally] = useState(false);

  const download = (kind: string, text: string) => saveCsv(kind, from, to, text);

  return (
    <div className="space-y-6">
      {tally ? <TallyDialog bills={bills} paidBack={paidBack} from={from} to={to} onClose={() => setTally(false)} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-card p-5">
        <div>
          <p className="text-sm text-muted-foreground">{report.byMode.credit ? t("Sales") : t("Money received")}</p>
          <p className="font-heading text-4xl font-bold tabular-nums">{m(report.sales)}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("Bills: {n} · Average: {amount}", { n: report.bills, amount: m(report.average) })}
          </p>
          {report.byMode.credit ? <p className="text-sm font-medium text-amber-800">{t("{amount} of this is on khata, not received yet.", { amount: m(report.byMode.credit) })}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {printHref ? (
            <a
              href={printHref}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline" })}
              onClick={(e) => {
                if (mode === "window" || !restaurant) return;
                e.preventDefault();
                void printSlip({ kind: "report", report, days: daysText(from, to) }, restaurant);
              }}
            >
              <Printer aria-hidden />
              {t("Print day-end slip")}
            </a>
          ) : null}
          <Button variant="outline" disabled={!bills.length} onClick={() => download("bills", billsCsv(bills))}>
            <Download aria-hidden />
            {t("Download for Excel")}
          </Button>
          {full ? (
            <Button variant="outline" onClick={() => setTally(true)}>
              <Download aria-hidden />
              {t("For Tally")}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title={t("How guests paid")}>
          <Lines
            rows={[
              ...modesOf(report).map((mode): [string, string] => [t(MODE_LABEL[mode]), m(report.byMode[mode])]),
              [t("Total"), m(report.sales), true],
            ]}
          />
          {report.paidBack ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("Also received for old khata: {amount}. It was counted as a sale on the day they ate.", { amount: m(report.paidBack) })}</p>
          ) : null}
        </Panel>
        <Panel title={t("Check these")}>
          <Lines
            rows={[
              [`${t("Bills not paid yet")} (${report.unpaid.count})`, m(report.unpaid.amount)],
              [`${t("Voided bills")} (${report.voided.count})`, m(report.voided.amount)],
              [`${t("Closed without a bill")} (${report.unbilled.count})`, m(report.unbilled.amount)],
              [`${t("Cancelled orders")} (${report.cancelled.count})`, m(report.cancelled.amount)],
              [t("Discounts given"), m(report.discounts)],
            ]}
          />
          {report.toCheck.length ? (
            <div className="mt-4 border-t border-border pt-3">
              <p className="font-semibold">{t("Billed without internet")}</p>
              <ul className="mt-2 space-y-2.5">
                {report.toCheck.map((bill) => (
                  <li key={bill.id} className="text-sm">
                    <Link href={ROUTES.bill(bill.id)} className="font-semibold underline underline-offset-2">
                      {bill.billLabel} · {m(bill.total)}
                    </Link>
                    <BillChecks bill={bill} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      </div>

      {full && report.people.some((person) => person.name) ? (
        <Panel title={t("Orders taken by")}>
          <Bars
            rows={report.people.map((person) => ({
              key: person.name ?? "guest",
              label: person.name === null ? t("Guests, on their own phone") : person.name || t("Owner"),
              note: `× ${person.orders}`,
              value: person.amount,
              text: m(person.amount),
            }))}
          />
          <p className="mt-3 text-sm text-muted-foreground">
            {t("Orders that were billed, before discount and GST. One table can have orders from several people.")}
          </p>
        </Panel>
      ) : null}

      {full && log.length ? (
        <Panel title={t("Who took money off, and why")}>
          <MoneyLog entries={log} currency={currency} />
        </Panel>
      ) : null}

      {report.apps.length ? (
        <Panel title={t("Orders from food apps")}>
          <Lines rows={report.apps.map((app): [string, string] => [`${channelName(app.channel)} (${app.count})`, m(app.amount)])} />
          <p className="mt-3 text-sm text-muted-foreground">
            {t("Order totals before the app takes its share. Not part of the money received or the GST on this page: the app pays you later, and pays that GST itself.")}
          </p>
          <Button variant="outline" className="mt-3" onClick={() => download("app-orders", appOrdersCsv(appOrders))}>
            <Download aria-hidden />
            {t("Download to check payouts")}
          </Button>
        </Panel>
      ) : null}

      {report.bills ? (
        <div className="grid items-start gap-6 md:grid-cols-2">
          {full ? (
            <Panel title={t("What sold most")}>
              <Bars
                rows={report.dishes.slice(0, 10).map((d) => ({ key: d.name, label: d.name, note: `× ${d.quantity}`, value: d.amount, text: m(d.amount) }))}
              />
            </Panel>
          ) : null}
          <div className="space-y-6">
            {full && report.byDay.length > 1 ? (
              <Panel title={t("Day by day")}>
                <Bars rows={report.byDay.map((d) => ({ key: d.day, label: dayText(d.day), note: `× ${d.bills}`, value: d.sales, text: m(d.sales) }))} />
              </Panel>
            ) : null}
            {full ? (
              <Panel title={t("Busiest hours")}>
                <Bars rows={report.byHour.map((h) => ({ key: String(h.hour), label: hourText(h.hour), value: h.sales, text: m(h.sales) }))} />
              </Panel>
            ) : null}
            <Panel title={t("For your GST return")}>
              <Lines
                rows={[
                  [t("Taxable sales"), m(report.taxable)],
                  ["CGST", m(report.cgst)],
                  ["SGST", m(report.sgst)],
                  [t("Round off"), `${report.roundOff < 0 ? "−" : ""}${m(Math.abs(report.roundOff))}`],
                  [t("Total"), m(report.sales), true],
                ]}
              />
            </Panel>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-input px-6 py-12 text-center text-sm text-muted-foreground">
          {t("No paid bills in these days.")}
        </p>
      )}
    </div>
  );
}
