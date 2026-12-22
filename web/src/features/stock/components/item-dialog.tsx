"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { money } from "@/features/pos/lib/pos";
import { dayText } from "@/features/reports/components/report-view";
import { AmountInput, amountOf, Field, noAmount, toAmount, toNumber, useTapKey } from "@/features/stock/components/fields";
import { amountText, oneUnit, type MoveKind, type StockItem, type StockMove } from "@/features/stock/lib/stock";
import { getErrorMessage } from "@/lib/supabase/errors";
import { deleteStockItem, listStockMoves, moveStock, undoStockMove, updateStockItem } from "@/lib/supabase/stock";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

type Action = "bought" | "wasted" | "counted";
const ACTIONS: Array<[Action, string]> = [["bought", "Add stock"], ["wasted", "Thrown away"], ["counted", "Count"]];
const KIND: Record<MoveKind, string> = { opening: "First count", bought: "Added", sold: "Sold", wasted: "Thrown away", counted: "Counted" };

/** What a count found, in words. */
export function countResult(item: StockItem, change: number, value: number, currency: string): string {
  if (!change) return t("{name}: nothing missing", { name: item.name });
  const amount = amountText(Math.abs(change), item.unit);
  if (change > 0) return t("{name}: {amount} more than expected", { name: item.name, amount });
  return value
    ? t("{name}: {amount} missing, worth {money}", { name: item.name, amount, money: money(currency, Math.abs(value)) })
    : t("{name}: {amount} missing", { name: item.name, amount });
}

export function ItemDialog({
  item, currency, usedIn, onClose, onChanged,
}: {
  item: StockItem;
  currency: string;
  /** Names of the dishes that use it. */
  usedIn: string[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [action, setAction] = useState<Action>("bought");
  const [amount, setAmount] = useState(noAmount);
  const [paid, setPaid] = useState("");
  const [note, setNote] = useState("");
  const [name, setName] = useState(item.name);
  const [low, setLow] = useState(() => (item.lowAt ? toAmount(item.lowAt, item.unit) : noAmount));
  const [stops, setStops] = useState(item.stopsSale);
  const [moves, setMoves] = useState<StockMove[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const keyFor = useTapKey();

  const loadMoves = useCallback(
    () => listStockMoves(item.id).then(setMoves).catch((err) => toast.error(getErrorMessage(err))),
    [item.id],
  );
  useEffect(() => {
    void loadMoves();
  }, [loadMoves]);

  async function run(work: () => Promise<string>, then?: () => void) {
    setBusy(true);
    try {
      toast.success(await work());
      then?.();
      await Promise.all([onChanged(), then === onClose ? null : loadMoves()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function saveMove() {
    const n = amountOf(amount, item.unit);
    const cost = paid.trim() ? toNumber(paid) : 0;
    if (n === null || (n === 0 && action !== "counted")) return void toast.error(t("Type how much."));
    if (cost === null) return void toast.error(t("Use numbers only."));
    void run(
      async () => {
        const key = keyFor([action, n, paid, note, item.quantity].join("|"));
        const done = await moveStock(item.id, action, n, key, action === "bought" ? { paid: cost } : { note });
        return action === "counted" ? countResult(item, done.change, done.value, currency) : t("Saved. {amount} left.", { amount: amountText(done.left, item.unit) });
      },
      () => {
        setAmount(noAmount);
        setPaid("");
        setNote("");
      },
    );
  }

  function saveDetails() {
    const lowAt = low.text.trim() ? amountOf(low, item.unit) : 0;
    if (!name.trim() || lowAt === null) return void toast.error(t("Check the name and the amount."));
    void run(async () => {
      await updateStockItem(item.id, { name: name.trim(), lowAt, stopsSale: stops });
      return t("Saved");
    });
  }

  const lastCount = moves?.find((move) => move.kind === "counted")?.id ?? 0;
  const changed = name.trim() !== item.name || stops !== item.stopsSale || (low.text.trim() ? amountOf(low, item.unit) : 0) !== item.lowAt;

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{item.name}</DialogTitle>
          </DialogHeader>
          <div>
            <p className={cn("font-heading text-3xl font-bold tabular-nums", item.quantity <= 0 && "text-destructive")}>{amountText(item.quantity, item.unit)}</p>
            {item.quantity < 0 ? (
              <p className="text-sm text-destructive">{t("More was sold than you had. Count it again.")}</p>
            ) : item.cost ? (
              <p className="text-sm text-muted-foreground">
                {t("Last bought at {price} for 1 {unit}", { price: money(currency, item.cost), unit: oneUnit(item.unit) })}
              </p>
            ) : null}
          </div>

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMove();
            }}
          >
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="group" aria-label={t("What happened?")}>
              {ACTIONS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={action === key}
                  onClick={() => setAction(key)}
                  className={cn(
                    "min-h-10 rounded-lg px-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    action === key ? "bg-card shadow-sm" : "text-muted-foreground",
                  )}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <Field
              id="move-amount"
              label={action === "bought" ? t("How much came in?") : action === "wasted" ? t("How much was thrown away?") : t("How much is there now?")}
            >
              <AmountInput id="move-amount" unit={item.unit} value={amount} onChange={setAmount} />
            </Field>
            {action === "bought" ? (
              <Field id="move-paid" label={t("Total paid (optional)")}>
                <Input id="move-paid" inputMode="decimal" autoComplete="off" placeholder={currency} value={paid} onChange={(e) => setPaid(e.target.value)} />
              </Field>
            ) : (
              <Field id="move-note" label={t("Note (optional)")}>
                <Input id="move-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? t("Saving…") : t("Save")}</Button>
          </form>

          <section className="border-t border-border pt-4">
            <h3 className="mb-2 font-semibold">{t("What happened")}</h3>
            {!moves ? (
              <Skeleton className="h-16 rounded-xl" />
            ) : (
              <ul className="divide-y divide-border text-sm">
                {moves.map((move) => (
                  <li key={move.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p>
                        {t(KIND[move.kind])}
                        <span className="text-muted-foreground"> · {dayText(move.day)}{move.byName ? ` · ${move.byName}` : ""}</span>
                      </p>
                      {move.note ? <p className="break-words text-muted-foreground">{move.note}</p> : null}
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-semibold">{move.change > 0 ? "+" : ""}{amountText(move.change, item.unit)}</p>
                      <p className="text-muted-foreground">{t("{amount} left", { amount: amountText(move.leftAfter, item.unit) })}</p>
                    </div>
                    {(move.kind === "bought" || move.kind === "wasted") && move.id > lastCount ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        aria-label={t("Take back")}
                        title={t("Take back")}
                        onClick={() => void run(async () => {
                          await undoStockMove(move.id);
                          return t("Taken back");
                        })}
                      >
                        <Undo2 aria-hidden />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-4 border-t border-border pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="item-rename" label={t("Name")}>
                <Input id="item-rename" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field id="item-low" label={t("Warn me at (optional)")}>
                <AmountInput id="item-low" unit={item.unit} value={low} onChange={setLow} />
              </Field>
            </div>
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block font-medium">{t("Mark dishes sold out when it runs out")}</span>
                <span className="text-sm text-muted-foreground">
                  {usedIn.length ? t("Used in: {dishes}", { dishes: usedIn.join(", ") }) : t("No dish uses it yet. Add it to a recipe.")}
                </span>
              </span>
              <Switch checked={stops} onCheckedChange={setStops} />
            </label>
            <div className="flex flex-wrap justify-between gap-2">
              <Button type="button" variant="outline" disabled={busy || !changed} onClick={saveDetails}>{t("Save changes")}</Button>
              <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => setDeleting(true)}>{t("Stop counting this")}</Button>
            </div>
          </section>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        destructive
        busy={busy}
        title={t("Stop counting {name}?", { name: item.name })}
        description={t("Its history is deleted and it leaves every recipe. This can’t be undone.")}
        confirmLabel={t("Stop counting this")}
        onConfirm={() => run(async () => {
          await deleteStockItem(item.id);
          return t("{name} is no longer counted", { name: item.name });
        }, onClose)}
      />
    </>
  );
}
