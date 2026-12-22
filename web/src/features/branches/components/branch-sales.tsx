"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { money } from "@/features/pos/lib/pos";
import { branchTotals, type BranchReport } from "@/features/branches/lib/totals";
import { branchLabel, openBranch } from "@/features/restaurant/lib/branch";
import { billsCsv, buildReport, saveCsv } from "@/features/reports/lib/report";
import { channelName } from "@/lib/channels/names";
import { getErrorMessage } from "@/lib/supabase/errors";
import { loadReportRows } from "@/lib/supabase/reports";
import { t } from "@/lib/i18n/owner";
import type { Bill, Restaurant } from "@/types";

type Row = BranchReport & { bills: Bill[] };

/** Every branch side by side. Nothing for an owner with one. */
export function BranchSales({ title = t("All branches"), excel = false, branches, openId, from, to }: { title?: string; excel?: boolean; branches: Restaurant[]; openId: string; from: string; to: string }) {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState<{ key: string; rows: Row[] } | null>(null);
  const [error, setError] = useState<{ key: string; text: string } | null>(null);
  const key = `${branches.map((branch) => branch.id).join()}:${from}:${to}`;

  useEffect(() => {
    if (branches.length < 2) return;
    let stale = false;
    Promise.all(
      branches.map(async (branch): Promise<Row> => {
        const { bills, closed, cancelled, appOrders } = await loadReportRows(branch.id, from, to);
        return { branch, bills, report: buildReport(bills, closed, cancelled, appOrders) };
      }),
    )
      .then((rows) => !stale && setLoaded({ key, rows }))
      .catch((err) => !stale && setError({ key, text: getErrorMessage(err) }));
    return () => {
      stale = true;
    };
    // `key` stands for the branches: their list is a new array after every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (branches.length < 2) return null;
  const rows = loaded?.key === key ? loaded.rows : null;
  const total = rows ? branchTotals(rows) : null;
  const best = Math.max(1, ...(rows ?? []).map((row) => row.report.sales));

  return (
    <section aria-labelledby="branch-sales" className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="branch-sales" className="text-sm text-muted-foreground">{title}</h2>
          {total ? (
            <p className="font-heading text-3xl font-bold tabular-nums">
              {total.map((sum) => money(sum.currency, sum.sales)).join(" + ")}
            </p>
          ) : null}
        </div>
        {excel && rows?.some((row) => row.bills.length) ? (
          <Button
            variant="outline"
            onClick={() =>
              saveCsv(
                "all-branches",
                from,
                to,
                billsCsv(
                  rows.flatMap((row) => row.bills),
                  new Map(rows.map((row) => [row.branch.id, branchLabel(row.branch, branches)])),
                ),
              )
            }
          >
            <Download aria-hidden />
            {t("All bills for Excel")}
          </Button>
        ) : null}
      </div>
      {rows ? (
        <ul className="mt-3 divide-y divide-border">
          {rows.map(({ branch, report }) => {
            const m = (n: number) => money(branch.currency, n);
            const facts = [
              report.bills === 1 ? t("1 bill") : t("{n} bills", { n: report.bills }),
              report.bills ? t("average {amount}", { amount: m(report.average) }) : "",
              report.unpaid.count ? t("{amount} not paid yet", { amount: m(report.unpaid.amount) }) : "",
              ...report.apps.map((app) => `${channelName(app.channel)} ${m(app.amount)}`),
            ].filter(Boolean);
            return (
              <li key={branch.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold break-words">{branchLabel(branch, branches)}</p>
                  <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(report.sales / best) * 100}%` }} />
                  </div>
                </div>
                <p className="text-lg font-semibold tabular-nums">{m(report.sales)}</p>
                {branch.id === openId ? (
                  <span className="w-20 text-center text-sm text-muted-foreground">{t("Open now")}</span>
                ) : (
                  <Button
                    variant="outline"
                    className="w-20"
                    aria-label={t("Open {name}", { name: branchLabel(branch, branches) })}
                    onClick={() => user && openBranch(user.uid, branch.id)}
                  >
                    {t("Open")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : error?.key === key ? (
        <p role="alert" className="mt-3 text-sm text-destructive">{error.text}</p>
      ) : (
        <Skeleton className="mt-3 h-28 rounded-xl" />
      )}
    </section>
  );
}
