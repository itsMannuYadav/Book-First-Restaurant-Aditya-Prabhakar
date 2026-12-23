"use client";

import { useState } from "react";
import { BellRing, Check, GlassWater, HandHelping, Plus, ReceiptText, ShoppingBag, Bike } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bookedSoon, clock, type Booking } from "@/features/bookings/lib/bookings";
import { CALL_TEXT, money, type Pos } from "@/features/pos/lib/pos";
import { tabState, type Tab, type TabState } from "@/features/pos/lib/tabs";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { ServiceCall, ServiceCallKind } from "@/types";

const MAX_TABLES = 60;

/** One look per state, so the room can be read from across the counter. */
const LOOK: Record<TabState, { label: string; tile: string; tag: string }> = {
  free: { label: "Free", tile: "border-border bg-card hover:border-foreground/30", tag: "text-muted-foreground" },
  new: { label: "New order", tile: "border-red-500 bg-red-50 hover:bg-red-100/70", tag: "font-semibold text-red-800" },
  open: { label: "Eating", tile: "border-brand/60 bg-brand-tint hover:border-brand", tag: "font-semibold text-brand-ink" },
  ready: { label: "Food ready", tile: "border-emerald-600 bg-emerald-50 hover:bg-emerald-100/70", tag: "font-semibold text-emerald-900" },
  billed: { label: "Bill given", tile: "border-sky-600 bg-sky-50 hover:bg-sky-100/70", tag: "font-semibold text-sky-900" },
};

export function minutesSince(iso: string, now: number): string {
  const mins = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (mins < 60) return t("{n} min", { n: mins });
  return t("{h} h {m} min", { h: Math.floor(mins / 60), m: mins % 60 });
}

const CALL_ICON: Record<ServiceCallKind, typeof BellRing> = { waiter: HandHelping, water: GlassWater, bill: ReceiptText };

export function CallList({ calls, now, onDone }: { calls: ServiceCall[]; now: number; onDone: Pos["finishCall"] }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!calls.length) return null;
  return (
    <ul className="space-y-2" aria-label={t("Guests calling")}>
      {calls.map((call) => {
        const Icon = CALL_ICON[call.kind];
        return (
          <li key={call.id} className="flex items-center gap-3 rounded-2xl border border-amber-400 bg-amber-50 py-2 pr-2 pl-4 text-amber-950">
            <Icon className="size-5 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{t(CALL_TEXT[call.kind], { table: call.tableLabel })}</span>{" "}
              <span className="text-amber-900/80">{minutesSince(call.createdAt, now)}</span>
            </p>
            <Button
              variant="outline"
              disabled={busy === call.id}
              onClick={async () => {
                setBusy(call.id);
                try {
                  await onDone(call.id);
                } catch (err) {
                  toast.error(getErrorMessage(err));
                } finally {
                  setBusy(null);
                }
              }}
            >
              <Check aria-hidden />
              {t("Done")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function Tile({ tab, booked, currency, now, onOpen }: { tab: Tab; booked?: Booking; currency: string; now: number; onOpen: () => void }) {
  const state = tabState(tab);
  const look = LOOK[state];
  const order = tab.counter ? tab.orders[0] : undefined;
  const Kind = order?.orderType === "delivery" ? Bike : ShoppingBag;
  const paid = tab.counter && Boolean(order?.closedAt);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-h-28 w-full flex-col justify-between gap-2 rounded-2xl border-2 p-3.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        look.tile,
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span className="line-clamp-2 min-w-0 font-heading text-lg leading-tight font-semibold break-words text-foreground">{tab.label}</span>
        {tab.counter ? <Kind className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
      </span>
      <span className="w-full">
        {tab.orders.length ? (
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold tabular-nums">{money(currency, tab.total)}</span>
            {tab.since ? <span className="text-xs text-muted-foreground tabular-nums">{minutesSince(tab.since, now)}</span> : null}
          </span>
        ) : null}
        <span className={cn("block text-sm", look.tag)}>
          {state === "open" && tab.counter ? t("Cooking") : t(look.label)}
          {paid ? ` · ${t("Paid")}` : ""}
        </span>
        {booked ? <span className="block text-sm font-semibold text-violet-800">{t("Booked {time}", { time: clock(booked.at!) })}</span> : null}
      </span>
    </button>
  );
}

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

export function Floor({
  tables,
  counter,
  currency,
  now,
  bookings,
  onOpen,
  onCounterOrder,
  onAppOrder,
}: {
  tables: Tab[];
  counter: Tab[];
  currency: string;
  now: number;
  bookings?: Booking[];
  onOpen: (tab: Tab) => void;
  onCounterOrder: () => void;
  onAppOrder: () => void;
}) {
  const busy = tables.filter((tab) => tab.orders.length).length;
  return (
    <div className="space-y-8">
      {tables.length ? (
        <section aria-labelledby="floor-tables">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="floor-tables" className="font-heading text-lg font-semibold">{t("Tables")}</h2>
            <p className="text-sm text-muted-foreground">{t("{busy} of {total} in use", { busy, total: tables.length })}</p>
          </div>
          <div className="space-y-5">
            {[...new Set(["", ...tables.map((tab) => tab.area ?? "")])].map((area) => {
              const here = tables.filter((tab) => (tab.area ?? "") === area);
              if (!here.length) return null;
              return (
                <div key={area}>
                  {area ? <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{area}</h3> : null}
                  <ul className={GRID}>
                    {here.map((tab) => (
                      <li key={tab.id}><Tile tab={tab} booked={bookings && bookedSoon(bookings, tab.id, now)} currency={currency} now={now} onOpen={() => onOpen(tab)} /></li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
      <section aria-labelledby="floor-counter">
        <h2 id="floor-counter" className="mb-3 font-heading text-lg font-semibold">{t("Takeaway and delivery")}</h2>
        <ul className={GRID}>
          {counter.map((tab) => (
            <li key={tab.id}><Tile tab={tab} currency={currency} now={now} onOpen={() => onOpen(tab)} /></li>
          ))}
          {([[t("New takeaway"), onCounterOrder], [t("Zomato or Swiggy order"), onAppOrder]] as const).map(([label, start]) => (
            <li key={label}>
              <button
                type="button"
                onClick={start}
                className="flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-input p-3 text-sm font-semibold text-foreground transition-colors outline-none hover:border-brand hover:bg-brand-tint/60 focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <Plus className="size-5 text-primary" aria-hidden />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** First visit: a number is all we need to draw the room. */
export function TableSetup({ onAdd }: { onAdd: (count: number) => Promise<void> }) {
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const value = Number(count);
  const valid = Number.isInteger(value) && value >= 1 && value <= MAX_TABLES;
  return (
    <form
      className="rounded-2xl border border-border bg-card p-5 sm:p-7"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setBusy(true);
        try {
          await onAdd(value);
        } catch (err) {
          toast.error(getErrorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-heading text-xl font-semibold">{t("Set up your tables")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("We name them Table 1, Table 2 and so on. Rename them any time under Restaurant.")}</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="pos-table-count">{t("How many tables do you have?")}</Label>
          <Input
            id="pos-table-count"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_TABLES}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className="w-40"
          />
        </div>
        <Button type="submit" size="lg" disabled={!valid || busy}>{busy ? t("Saving…") : t("Add tables")}</Button>
      </div>
    </form>
  );
}
