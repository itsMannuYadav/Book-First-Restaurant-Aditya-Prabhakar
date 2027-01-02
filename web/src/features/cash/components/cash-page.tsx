"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CloseDialog } from "@/features/cash/components/close-dialog";
import { CashSums, CashWarnings, gapColor, gapText, MoveList, personName, timeText } from "@/features/cash/components/count-details";
import { CountInput, NOTHING } from "@/features/cash/components/count-input";
import { MoveDialog } from "@/features/cash/components/move-dialog";
import { cashCsv, type CashCount, type CashMove, type CashState } from "@/features/cash/lib/cash";
import { money } from "@/features/pos/lib/pos";
import { printSlip } from "@/features/printing/lib/printer";
import { istDay } from "@/features/reports/lib/days";
import { saveCsv } from "@/features/reports/lib/report";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { toNumber } from "@/features/stock/components/fields";
import { cashNotSetUp, countCashAgain, loadCash, openCash, undoCashMove } from "@/lib/supabase/cash";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/types";
import { useRetry } from "@/lib/hooks/use-retry";

export function CashPage() {
  const { restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;
  const [state, setState] = useState<CashState | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!restaurantId) return;
    try {
      setState(await loadCash(restaurantId));
      setError("");
    } catch (err) {
      setError(cashNotSetUp(err) ? t("The cash count isn’t switched on yet. Run 20270101000000_cash_count.sql in Supabase first, then refresh.") : getErrorMessage(err));
    }
  }, [restaurantId]);
  useRetry(!state && error !== "", load);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the load
    void load();
    // Bills are being paid, and someone else may close the count meanwhile.
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("Cash count")} description={t("Count the drawer when you open and when you close, and see at once if money is missing.")} />
      {error ? <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {!state || !restaurant ? (
        error ? null : <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <Loaded state={state} restaurant={restaurant} onState={setState} reload={load} />
      )}
    </div>
  );
}

function Loaded({ state, restaurant, onState, reload }: { state: CashState; restaurant: Restaurant; onState: (state: CashState) => void; reload: () => Promise<void> }) {
  const [opening, setOpening] = useState(NOTHING);
  const [moving, setMoving] = useState<CashMove["kind"] | null>(null);
  const [undoing, setUndoing] = useState<CashMove | null>(null);
  const [closing, setClosing] = useState(false);
  const [result, setResult] = useState<CashCount | null>(null);
  const [again, setAgain] = useState<CashCount | null>(null);
  const [busy, setBusy] = useState(false);
  const { open, days } = state;
  const { currency } = restaurant;

  /** Shows the new state, or what went wrong and what is true now. */
  async function run(work: () => Promise<CashState>, done: string): Promise<boolean> {
    setBusy(true);
    try {
      onState(await work());
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      await reload();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    const amount = toNumber(opening.text);
    if (amount === null) return void toast.error(t("Check the cash amount."));
    if (await run(() => openCash(restaurant.id, amount), t("Cash count started"))) setOpening(NOTHING);
  }

  return (
    <>
      {open ? (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="font-heading text-lg font-semibold">{t("Open since {time}", { time: timeText(open.openedAt) })}</h2>
            <p className="text-sm text-muted-foreground">
              {t("Opened by {name} with {amount}", { name: personName(open.openedBy), amount: money(currency, open.opening) })}
            </p>
          </div>
          {state.full ? <CashSums count={open} currency={currency} /> : null}
          <CashWarnings count={open} currency={currency} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" onClick={() => setMoving("out")}>
              <ArrowUpRight aria-hidden />
              {t("Take cash out")}
            </Button>
            <Button variant="outline" size="lg" onClick={() => setMoving("in")}>
              <ArrowDownLeft aria-hidden />
              {t("Put cash in")}
            </Button>
          </div>
          <MoveList moves={open.moves} currency={currency} onUndo={setUndoing} />
          <Button size="lg" className="w-full" onClick={() => setClosing(true)}>{t("Count and close")}</Button>
        </section>
      ) : (
        <section className="rounded-2xl border border-border bg-card p-5">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
          >
            <CountInput id="cash-opening" label={t("Cash in the drawer before you open")} currency={currency} value={opening} onChange={setOpening} />
            {state.openingExpected !== null ? (
              <p className="text-sm text-muted-foreground">{t("Should be there from last time: {amount}", { amount: money(currency, state.openingExpected) })}</p>
            ) : null}
            <Button type="submit" size="lg" className="w-full" disabled={busy || !opening.text.trim()}>{busy ? t("Saving…") : t("Start the cash count")}</Button>
          </form>
        </section>
      )}

      {days.length ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-xl font-semibold">{t("Earlier counts")}</h2>
            <Button
              variant="outline"
              onClick={() => saveCsv("cash", istDay(days[days.length - 1].openedAt), istDay(days[0].closedAt), cashCsv(days))}
            >
              <Download aria-hidden />
              {t("Download for Excel")}
            </Button>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {days.map((day, i) => (
              <li key={day.id}>
                <details className="group">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{timeText(day.closedAt)}</span>
                      <span className="block text-sm text-muted-foreground">{t("Counted {amount} · {name}", { amount: money(currency, day.counted), name: personName(day.closedBy) })}</span>
                    </span>
                    <span className={cn("shrink-0 text-right font-semibold tabular-nums", gapColor(day))}>{gapText(day, currency)}</span>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="space-y-4 border-t border-border px-4 py-4">
                    <CashSums count={day} currency={currency} />
                    <CashWarnings count={day} currency={currency} />
                    <MoveList moves={day.moves} currency={currency} />
                    {day.note ? <p className="text-sm">{t("Note:")} {day.note}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => void printSlip({ kind: "cash", count: day }, restaurant)}>
                        <Printer aria-hidden />
                        {t("Print")}
                      </Button>
                      {i === 0 && !open ? <Button variant="outline" onClick={() => setAgain(day)}>{t("Count again")}</Button> : null}
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {moving ? <MoveDialog restaurantId={restaurant.id} currency={currency} kind={moving} onClose={() => setMoving(null)} onSaved={onState} /> : null}
      {closing && open ? (
        <CloseDialog
          restaurantId={restaurant.id}
          currency={currency}
          open={open}
          onClose={() => {
            setClosing(false);
            // It may have failed because someone else closed it.
            void reload();
          }}
          onClosed={(count) => {
            setClosing(false);
            setResult(count);
            void reload();
          }}
        />
      ) : null}
      {result ? (
        <Dialog open onOpenChange={(next) => !next && setResult(null)}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className={cn("text-2xl", gapColor(result))}>{gapText(result, currency)}</DialogTitle>
            </DialogHeader>
            <CashSums count={result} currency={currency} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="lg" onClick={() => void printSlip({ kind: "cash", count: result }, restaurant)}>
                <Printer aria-hidden />
                {t("Print")}
              </Button>
              <Button size="lg" onClick={() => setResult(null)}>{t("Done")}</Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(next) => !next && setUndoing(null)}
        title={t("Take this entry back?")}
        description={undoing ? `${undoing.reason}, ${money(currency, undoing.amount)}. ${t("It stays in the list, crossed out.")}` : undefined}
        confirmLabel={t("Take back")}
        busy={busy}
        onConfirm={async () => {
          if (undoing) await run(() => undoCashMove(restaurant.id, undoing.id), t("Taken back"));
          setUndoing(null);
        }}
      />
      <ConfirmDialog
        open={again !== null}
        onOpenChange={(next) => !next && setAgain(null)}
        title={t("Count again?")}
        description={t("The count opens again, and the first result stays visible.")}
        confirmLabel={t("Count again")}
        busy={busy}
        onConfirm={async () => {
          if (again) await run(() => countCashAgain(restaurant.id, again.id), t("Open again"));
          setAgain(null);
        }}
      />
    </>
  );
}
