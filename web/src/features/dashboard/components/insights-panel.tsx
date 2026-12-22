"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Eye, Star } from "lucide-react";
import { ROUTES } from "@/constants/routes";
import { Skeleton } from "@/components/ui/skeleton";
import { ownerFetch } from "@/lib/owner/api-client";
import type { DailyViews, OwnerInsights } from "@/lib/insights/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

/** Validated: >= 3:1 on the white card, inside the lightness band. */
const BAR_COLOR = "#9a7631";

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });

const formatNumber = (n: number) => n.toLocaleString("en-IN");

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-muted px-3.5 py-3 sm:px-4 sm:py-3.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </p>
      {sub ? <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

function Trend({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    return <span>{current > 0 ? t("First week of views") : t("vs previous 7 days")}</span>;
  }
  const change = Math.round(((current - previous) / previous) * 100);
  const up = change >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5">
      <Icon className="size-3.5 text-foreground" aria-hidden />
      <span className="font-medium text-foreground">
        {up ? "+" : ""}
        {change}%
      </span>
      &nbsp;{t("vs previous 7 days")}
    </span>
  );
}

function ViewsChart({ daily }: { daily: DailyViews[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.views));
  const activeDay = active !== null ? daily[active] : null;

  return (
    <figure className="mt-6">
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-foreground">
          {t("Menu views · last 30 days")}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {activeDay
            ? `${dayLabel(activeDay.date)}: ${activeDay.views === 1 ? t("1 view") : t("{n} views", { n: formatNumber(activeDay.views) })}`
            : t("Peak {n} / day", { n: formatNumber(max) })}
        </span>
      </figcaption>

      <div
        className="relative mt-3 flex h-32 items-end gap-[2px] border-b border-border"
        onMouseLeave={() => setActive(null)}
        aria-hidden
      >
        {daily.map((d, i) => {
          const pct = (d.views / max) * 100;
          return (
            <div
              key={d.date}
              className="group relative flex h-full flex-1 items-end"
              onMouseEnter={() => setActive(i)}
            >
              <div
                className={cn(
                  "w-full rounded-t-[4px] transition-opacity",
                  active !== null && active !== i && "opacity-45",
                )}
                style={{
                  height: d.views > 0 ? `max(${pct}%, 3px)` : "0px",
                  backgroundColor: BAR_COLOR,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground" aria-hidden>
        <span>{dayLabel(daily[0]!.date)}</span>
        <span>{dayLabel(daily[Math.floor(daily.length / 2)]!.date)}</span>
        <span>{t("Today")}</span>
      </div>

      {/* A table ignores sr-only's 1px height, so hide a wrapper instead —
          otherwise its 30 rows stretch the page with empty space. */}
      <div className="sr-only">
        <table>
          <caption>{t("Menu views per day, last 30 days")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Date")}</th>
              <th scope="col">{t("Views")}</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.date}>
                <td>{dayLabel(d.date)}</td>
                <td>{d.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export function InsightsPanel({
  restaurantId,
  showOrders,
  isLive,
}: {
  restaurantId: string;
  showOrders: boolean;
  isLive: boolean;
}) {
  const [data, setData] = useState<OwnerInsights | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ownerFetch<OwnerInsights>(`/api/owner/insights?restaurantId=${encodeURIComponent(restaurantId)}`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  if (failed) return null;

  return (
    <section
      aria-labelledby="insights-title"
      className="mt-6 rounded-2xl border border-border bg-white p-4 shadow-sm sm:mt-8 sm:p-7"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="insights-title"
          className="font-heading text-xl font-bold text-foreground sm:text-2xl"
        >
          {t("Insights")}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Eye className="size-3.5" aria-hidden />
          {t("Unique guests per day")}
        </span>
      </div>

      {!data ? (
        <div className="mt-5 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
          <Skeleton className="h-32" />
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:grid-cols-3 sm:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
            <StatTile
              label={t("Views · last 7 days")}
              value={formatNumber(data.views.last7)}
              sub={<Trend current={data.views.last7} previous={data.views.prev7} />}
            />
            <StatTile label={t("Views today")} value={formatNumber(data.views.today)} />
            {showOrders ? (
              <StatTile
                label={t("Orders · last 30 days")}
                value={formatNumber(data.orders.count)}
                sub={t("{amount} in orders", { amount: `${data.orders.currency}${formatNumber(Math.round(data.orders.revenue))}` })}
              />
            ) : (
              <StatTile
                label={t("Views · last 30 days")}
                value={formatNumber(data.views.last30)}
              />
            )}
          </div>

          {data.reviewTaps > 0 ? (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Star className="size-4 fill-brand-ink text-brand-ink" aria-hidden />
              {data.reviewTaps === 1
                ? t("1 guest opened your Google review link in the last 30 days.")
                : t("{n} guests opened your Google review link in the last 30 days.", { n: formatNumber(data.reviewTaps) })}
            </p>
          ) : null}

          {data.views.last30 > 0 ? (
            <ViewsChart daily={data.daily} />
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-border px-5 py-8 text-center">
              <p className="font-medium text-foreground">{t("No guest views yet")}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {isLive
                  ? t("Views appear here as soon as guests scan your QR code.")
                  : t("Publish your menu and place your QR code on tables — views will show up here.")}
              </p>
              <Link
                href={ROUTES.qr}
                className="mt-3 inline-block text-sm font-medium text-foreground underline underline-offset-4"
              >
                {t("Get your QR code")}
              </Link>
            </div>
          )}

          {showOrders && data.topDishes.length ? (
            <div className="mt-7">
              <h3 className="text-sm font-medium text-foreground">
                {t("Most ordered · last 30 days")}
              </h3>
              <ol className="mt-3 space-y-2.5">
                {data.topDishes.map((dish, i) => {
                  const top = data.topDishes[0]!.quantity;
                  return (
                    <li key={dish.name} className="flex items-center gap-3 text-sm">
                      <span className="w-4 text-right text-xs text-muted-foreground tabular-nums">
                        {i + 1}
                      </span>
                      <span className="w-40 shrink-0 truncate text-foreground sm:w-56">
                        {dish.name}
                      </span>
                      <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-foreground/6">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full"
                          style={{
                            width: `${(dish.quantity / top) * 100}%`,
                            backgroundColor: BAR_COLOR,
                          }}
                        />
                      </span>
                      <span className="w-10 text-right text-muted-foreground tabular-nums">
                        {formatNumber(dish.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
