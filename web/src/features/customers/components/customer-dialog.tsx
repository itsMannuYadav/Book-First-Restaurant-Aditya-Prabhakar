"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SwitchRow } from "@/components/ui/switch";
import { helloUrl, rewardReady, rewardText, type Customer, type CustomerDetail, type Loyalty } from "@/features/customers/lib/customers";
import { money } from "@/features/pos/lib/pos";
import { dayText } from "@/features/reports/components/report-view";
import { Field } from "@/features/stock/components/fields";
import { ROUTES } from "@/constants/routes";
import { getErrorMessage } from "@/lib/supabase/errors";
import { forgetCustomer, getCustomer, saveCustomer } from "@/lib/supabase/customers";
import { formatWhatsApp } from "@/lib/menu/whatsapp";
import { t } from "@/lib/i18n/owner";

const istDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function CustomerDialog({
  person, restaurant, loyalty, onClose, onChanged,
}: {
  person: Customer;
  restaurant: { id: string; name: string; currency: string };
  loyalty: Loyalty | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [name, setName] = useState(person.name);
  const [note, setNote] = useState(person.note);
  const [offers, setOffers] = useState(person.offers);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const { currency } = restaurant;

  useEffect(() => {
    let stale = false;
    getCustomer(restaurant.id, person.phone)
      .then((next) => !stale && setDetail(next))
      .catch((err) => !stale && toast.error(getErrorMessage(err)));
    return () => {
      stale = true;
    };
  }, [restaurant.id, person.phone]);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      await onChanged();
      toast.success(message);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const changed = name.trim() !== person.name || note.trim() !== person.note || offers !== person.offers;
  const ready = rewardReady(person.stamps, loyalty);
  const fact = (label: string, value: string) => (
    <div className="rounded-xl bg-muted px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{person.name || formatWhatsApp(person.phone)}</DialogTitle>
            {person.name ? <DialogDescription>{formatWhatsApp(person.phone)}</DialogDescription> : null}
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {fact(t("Visits"), String(person.visits))}
            {fact(t("Spent"), money(currency, person.spent))}
            {fact(t("First visit"), dayText(person.firstDay))}
            {fact(t("Last visit"), dayText(person.lastDay))}
          </dl>
          {loyalty?.active ? (
            <p className={ready ? "rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900" : "text-sm text-muted-foreground"}>
              {ready
                ? t("Reward ready: {reward}", { reward: rewardText(loyalty, currency) })
                : t("Loyalty card: {n} of {total} visits", { n: person.stamps, total: loyalty.visits })}
            </p>
          ) : null}

          {!detail ? (
            <Skeleton className="h-20 rounded-xl" />
          ) : (
            <>
              {detail.dishes.length ? (
                <section>
                  <h3 className="mb-1 font-semibold">{t("Orders most")}</h3>
                  <p className="text-sm break-words text-muted-foreground">{detail.dishes.map((dish) => `${dish.name} (${dish.count})`).join(", ")}</p>
                </section>
              ) : null}
              <section>
                <h3 className="mb-1 font-semibold">{t("Latest bills")}</h3>
                <ul className="max-h-48 divide-y divide-border overflow-y-auto text-sm">
                  {detail.bills.map((bill) => (
                    <li key={bill.id}>
                      <Link href={ROUTES.bill(bill.id)} className="flex min-h-11 items-center justify-between gap-3 rounded-lg outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40">
                        <span>
                          {dayText(istDay(bill.at))}
                          <span className="text-muted-foreground"> · {bill.label}{bill.reward ? ` · ${t("Reward used")}` : ""}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{money(currency, bill.total)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          <form
            className="space-y-4 border-t border-border pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => saveCustomer(restaurant.id, person.phone, { name, note, offers }), t("Saved"));
            }}
          >
            <Field id="customer-name" label={t("Name")}>
              <Input id="customer-name" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field id="customer-note" label={t("Note for your staff (optional)")}>
              <Input id="customer-note" maxLength={300} autoComplete="off" placeholder={t("e.g. no onion, likes the window table")} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <SwitchRow
              id="customer-offers"
              title={t("Said yes to offers on WhatsApp")}
              hint={t("Only switch this on if the guest agreed.")}
              checked={offers}
              onCheckedChange={setOffers}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="flex-1" disabled={busy || !changed}>{busy ? t("Saving…") : t("Save changes")}</Button>
              {person.offers && offers ? (
                <a href={helloUrl(person, restaurant.name, loyalty, currency)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", className: "flex-1" })}>
                  <MessageCircle aria-hidden />
                  {t("Write on WhatsApp")}
                </a>
              ) : null}
            </div>
            <Button type="button" variant="ghost" className="w-full text-destructive" disabled={busy} onClick={() => setDeleting(true)}>
              {t("Delete this person’s details")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        destructive
        busy={busy}
        title={t("Delete {name}’s details?", { name: person.name || formatWhatsApp(person.phone) })}
        description={t("Their number and name leave this list, your old bills and orders, and their loyalty visits are lost. The bills and amounts stay. This can’t be undone.")}
        confirmLabel={t("Delete details")}
        onConfirm={() => run(() => forgetCustomer(restaurant.id, person.phone), t("Details deleted"))}
      />
    </>
  );
}
