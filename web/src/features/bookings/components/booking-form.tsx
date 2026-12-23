"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { clash, clock, fromInputs, toInputs, type Booking, type Bookings } from "@/features/bookings/lib/bookings";
import { Field } from "@/features/stock/components/fields";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import type { RestaurantTable } from "@/types";

const NO_TABLE = "none";

/** The next half hour that is at least 30 minutes away. */
function soon(): Date {
  const half = 30 * 60_000;
  return new Date(Math.ceil((Date.now() + half) / half) * half);
}

const isPast = (at: string) => Date.parse(at) < Date.now() - 5 * 60_000;

/** A new booking, a guest who waits, or a change to either. */
export function BookingForm({
  booking,
  waiting,
  bookings,
  tables,
  onClose,
}: {
  /** null: a new one. */
  booking: Booking | null;
  waiting: boolean;
  bookings: Bookings;
  tables: RestaurantTable[];
  onClose: () => void;
}) {
  const [first] = useState(() => ({ id: booking?.id ?? crypto.randomUUID(), ...toInputs(booking?.at ? new Date(booking.at) : soon()) }));
  const [name, setName] = useState(booking?.name ?? "");
  const [phone, setPhone] = useState(booking?.phone ?? "");
  const [guests, setGuests] = useState(String(booking?.guests ?? 2));
  const [day, setDay] = useState(first.day);
  const [time, setTime] = useState(first.time);
  const [tableId, setTableId] = useState(booking?.tableId ?? NO_TABLE);
  const [note, setNote] = useState(booking?.note ?? "");
  const [busy, setBusy] = useState(false);

  const at = waiting ? null : fromInputs(day, time);
  const people = Number(guests);
  const draft: Booking = {
    id: first.id,
    at,
    name,
    phone,
    guests: people,
    tableId: waiting || tableId === NO_TABLE ? null : tableId,
    note,
    createdAt: booking?.createdAt ?? "",
  };
  const other = clash(bookings.list, draft);
  const ready = Boolean(name.trim()) && Number.isInteger(people) && people >= 1 && people <= 500 && (waiting || Boolean(at));

  async function run(work: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  }

  function save() {
    if (at && (!booking || at !== booking.at) && isPast(at)) return void toast.error(t("That time has already passed"));
    const full = { ...draft, createdAt: booking?.createdAt ?? new Date().toISOString() };
    void run(() => (booking ? bookings.change(full) : bookings.add(full)), booking ? t("Saved") : waiting ? t("Added to the waiting list") : t("Table booked"));
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{booking ? t("Change booking") : waiting ? t("Add to waiting list") : t("Book a table")}</DialogTitle>
          <DialogDescription>{waiting ? t("For guests who are here now and need a table.") : t("For guests who call ahead.")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) save();
          }}
        >
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <Field id="booking-name" label={t("Name")}>
              <Input id="booking-name" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field id="booking-guests" label={t("People")}>
              <Input id="booking-guests" type="number" inputMode="numeric" min={1} max={500} value={guests} onChange={(e) => setGuests(e.target.value)} />
            </Field>
          </div>
          {waiting ? null : (
            <div className="grid grid-cols-2 gap-3">
              <Field id="booking-day" label={t("Day")}>
                <Input id="booking-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              </Field>
              <Field id="booking-time" label={t("Time")}>
                <Input id="booking-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
            </div>
          )}
          <Field id="booking-phone" label={t("Phone (optional)")} hint={t("To message them on WhatsApp.")}>
            <Input id="booking-phone" type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          {waiting ? null : (
            <Field id="booking-table" label={t("Table (optional)")}>
              <AppSelect
                id="booking-table"
                value={tableId}
                onValueChange={setTableId}
                options={[{ value: NO_TABLE, label: t("Decide when they come") }, ...tables.map((x) => ({ value: x.id, label: x.area ? `${x.label} · ${x.area}` : x.label }))]}
              />
            </Field>
          )}
          {other ? (
            <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
              {t("{name} has this table at {time}.", { name: other.name, time: clock(other.at!) })}
            </p>
          ) : null}
          <Field id="booking-note" label={t("Note (optional)")}>
            <Input id="booking-note" autoComplete="off" maxLength={200} placeholder={t("e.g. birthday, high chair")} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={!ready || busy}>
            {busy ? t("Saving…") : booking ? t("Save") : waiting ? t("Add to waiting list") : t("Book")}
          </Button>
          {booking ? (
            <div className="flex gap-2">
              {booking.at ? (
                <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => void run(() => bookings.end(booking.id, "no_show"), t("Taken off the list"))}>
                  {t("They didn’t come")}
                </Button>
              ) : null}
              <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={() => void run(() => bookings.end(booking.id, "cancelled"), t("Taken off the list"))}>
                {booking.at ? t("Cancel booking") : t("They left")}
              </Button>
            </div>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}
