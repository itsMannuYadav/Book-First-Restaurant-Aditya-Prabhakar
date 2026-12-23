"use client";

import { useEffect, useState } from "react";
import { FeedbackList } from "@/features/feedback/components/feedback-list";
import { byPerson } from "@/features/feedback/lib/tips";
import { money } from "@/features/pos/lib/pos";
import { feedbackBetween, tipsBetween, type Feedback, type Tip } from "@/lib/supabase/feedback";
import { t } from "@/lib/i18n/owner";

const SHOWN = 8;

/** Tips and guests' opinions for the days picked. Give it a `key` per restaurant and days. */
export function ServiceReport({ restaurantId, currency, from, to }: { restaurantId: string; currency: string; from: string; to: string }) {
  const [tips, setTips] = useState<Tip[]>([]);
  const [list, setList] = useState<Feedback[]>([]);
  useEffect(() => {
    let stale = false;
    // Neither shows until its SQL ran; the sales report doesn't wait for them.
    tipsBetween(restaurantId, from, to).then((next) => !stale && setTips(next), () => {});
    feedbackBetween(restaurantId, from, to).then((next) => !stale && setList(next), () => {});
    return () => {
      stale = true;
    };
  }, [restaurantId, from, to]);
  if (!tips.length && !list.length) return null;
  const average = list.reduce((sum, f) => sum + f.rating, 0) / list.length;
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      {tips.length ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-heading text-lg font-semibold">{t("Tips")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("Not part of your sales, and no GST. By who took them.")}</p>
          <dl className="mt-2 divide-y divide-border">
            {byPerson(tips).map(({ name, cash, other }) => (
              <div key={name} className="flex justify-between gap-4 py-2.5">
                <dt className="min-w-0 break-words">
                  {name || t("Owner")}
                  <span className="block text-sm text-muted-foreground">{t("Cash {cash}, UPI and card {other}", { cash: money(currency, cash), other: money(currency, other) })}</span>
                </dt>
                <dd className="font-semibold tabular-nums">{money(currency, cash + other)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {list.length ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-heading text-lg font-semibold">{t("What guests said")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("Average {average} out of 5. Answers: {n}", { average: average.toFixed(1), n: list.length })}</p>
          <FeedbackList list={list.slice(0, SHOWN)} />
          {list.length > SHOWN ? (
            <details>
              <summary className="cursor-pointer py-2 text-sm font-semibold">{t("Show {n} more", { n: list.length - SHOWN })}</summary>
              <FeedbackList list={list.slice(SHOWN)} />
            </details>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
