import { money } from "@/features/pos/lib/pos";
import { modesOf, MODE_LABEL, dayText, type SalesReport } from "@/features/reports/lib/report";
import { channelName } from "@/lib/channels/names";
import type { Restaurant } from "@/types";

export const daysText = (from: string, to: string) => (from === to ? dayText(from) : `${dayText(from)} to ${dayText(to)}`);

/** Day-end slip for the counter's thermal printer, to keep with the cash. */
export function ReportSlip({ report, days, restaurant }: { report: SalesReport; days: string; restaurant: Pick<Restaurant, "name" | "currency"> }) {
  const m = (n: number) => money(restaurant.currency, n);
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-2 ${strong ? "font-bold" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
  return (
    <article className="w-full space-y-2 bg-white font-mono text-[12px] leading-snug text-black">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-base font-bold">{restaurant.name}</p>
        <p>DAY-END REPORT</p>
        <p>{days}</p>
      </header>
      <div className="border-b border-dashed border-black pb-2">
        {row("SALES", m(report.sales), true)}
        {row("Bills", String(report.bills))}
        {row("Average bill", m(report.average))}
      </div>
      <div className="border-b border-dashed border-black pb-2">
        {modesOf(report).map((mode) => <div key={mode}>{row(MODE_LABEL[mode], m(report.byMode[mode]))}</div>)}
        {report.paidBack > 0 ? row("Old khata paid back", m(report.paidBack)) : null}
      </div>
      {report.apps.length ? (
        <div className="border-b border-dashed border-black pb-2">
          <p className="font-bold">APP ORDERS, NOT IN SALES</p>
          {report.apps.map((app) => <div key={app.channel}>{row(`${channelName(app.channel)} (${app.count})`, m(app.amount))}</div>)}
        </div>
      ) : null}
      <div className="border-b border-dashed border-black pb-2">
        {row("Discounts", m(report.discounts))}
        {row("CGST", m(report.cgst))}
        {row("SGST", m(report.sgst))}
      </div>
      <div className="border-b border-dashed border-black pb-2">
        {row(`Unpaid bills (${report.unpaid.count})`, m(report.unpaid.amount))}
        {row(`Voided (${report.voided.count})`, m(report.voided.amount))}
        {row(`Cancelled (${report.cancelled.count})`, m(report.cancelled.amount))}
        {row(`Closed, no bill (${report.unbilled.count})`, m(report.unbilled.amount))}
      </div>
      <div>
        <p className="font-bold">TOP DISHES</p>
        {report.dishes.slice(0, 10).map((d) => <div key={d.name}>{row(`${d.quantity} × ${d.name}`, m(d.amount))}</div>)}
      </div>
      <p className="pt-6">Signature: ________________</p>
    </article>
  );
}
