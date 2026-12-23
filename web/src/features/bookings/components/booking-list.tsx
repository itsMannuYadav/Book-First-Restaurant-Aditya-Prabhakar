"use client";

import { useState } from "react";
import { CalendarPlus, MessageCircle, Pencil, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BookingForm } from "@/features/bookings/components/booking-form";
import { bookedList, bookedSoon, clock, messageUrl, minutesTo, waitingList, type Booking, type Bookings } from "@/features/bookings/lib/bookings";
import { istDay } from "@/features/reports/lib/days";
import { dayText } from "@/features/reports/lib/report";
import { getErrorMessage } from "@/lib/supabase/errors";
import { t } from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";
import type { Restaurant, RestaurantTable } from "@/types";

const people = (n: number) => (n === 1 ? t("1 person") : t("{n} people", { n }));
const SHOWN = 4;

/** Who is waiting, who is coming, and one tap to seat them. */
export function BookingList({
  bookings,
  restaurant,
  tables,
  free,
  now,
  onSeated,
}: {
  bookings: Bookings;
  restaurant: Restaurant;
  tables: RestaurantTable[];
  /** Nobody sits there now. */
  free: ReadonlySet<string>;
  now: number;
  onSeated: (tableId: string) => void;
}) {
  const [form, setForm] = useState<{ booking: Booking | null; waiting: boolean } | null>(null);
  const [seating, setSeating] = useState<Booking | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const waiting = waitingList(bookings.list);
  const booked = bookedList(bookings.list);
  const today = istDay(new Date(now).toISOString());
  const rows = [...waiting, ...(all ? booked : booked.slice(0, SHOWN))];
  const hidden = booked.length - SHOWN;

  function when(b: Booking): { text: string; late: boolean } {
    if (!b.at) return { text: t("Waiting {n} min", { n: Math.max(0, -minutesTo(b.createdAt, now)) }), late: false };
    const left = minutesTo(b.at, now);
    if (left < -5) return { text: t("{n} min late", { n: -left }), late: true };
    const day = istDay(b.at);
    return { text: day === today ? clock(b.at) : `${dayText(day)}, ${clock(b.at)}`, late: false };
  }

  async function seat(booking: Booking, tableId: string) {
    setBusy(true);
    try {
      await bookings.end(booking.id, "seated");
      setSeating(null);
      onSeated(tableId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const choices = seating
    ? tables.filter((x) => free.has(x.id)).sort((a, b) => Number(b.id === seating.tableId) - Number(a.id === seating.tableId))
    : [];

  return (
    <section aria-label={t("Bookings and waiting list")} className="space-y-3">
      {rows.length ? (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {rows.map((b) => {
            const at = when(b);
            const message = messageUrl(b, restaurant.name);
            const table = tables.find((x) => x.id === b.tableId);
            return (
              <li key={b.id} className="flex items-center gap-1.5 py-2 pr-2 pl-4">
                <p className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">
                    {b.name} <span className="font-normal text-muted-foreground">· {people(b.guests)}{table ? ` · ${table.label}` : ""}</span>
                  </span>
                  <span className={cn("block text-sm", at.late ? "font-semibold text-destructive" : b.at ? "text-muted-foreground" : "font-semibold text-amber-800")}>
                    {at.text}
                    {b.note ? <span className="font-normal text-muted-foreground"> · {b.note}</span> : null}
                  </span>
                </p>
                {message ? (
                  <a href={message} target="_blank" rel="noreferrer" aria-label={t("Message {name} on WhatsApp", { name: b.name })} className={buttonVariants({ variant: "ghost", size: "icon" })}>
                    <MessageCircle aria-hidden />
                  </a>
                ) : null}
                <Button size="icon" variant="ghost" aria-label={t("Change {name}", { name: b.name })} onClick={() => setForm({ booking: b, waiting: !b.at })}>
                  <Pencil aria-hidden />
                </Button>
                <Button variant="outline" onClick={() => setSeating(b)}>{t("Seat")}</Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setForm({ booking: null, waiting: false })}>
          <CalendarPlus aria-hidden />
          {t("Book a table")}
        </Button>
        <Button variant="outline" onClick={() => setForm({ booking: null, waiting: true })}>
          <UserPlus aria-hidden />
          {t("Add to waiting list")}
        </Button>
        {hidden > 0 ? (
          <Button variant="ghost" onClick={() => setAll(!all)}>{all ? t("Show less") : t("{n} more bookings", { n: hidden })}</Button>
        ) : null}
      </div>
      {form ? <BookingForm {...form} bookings={bookings} tables={tables} onClose={() => setForm(null)} /> : null}
      {seating ? (
        <Dialog open onOpenChange={(open) => !open && !busy && setSeating(null)}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("Where does {name} sit?", { name: seating.name })}</DialogTitle>
              <DialogDescription>{choices.length ? people(seating.guests) : t("No table is free right now.")}</DialogDescription>
            </DialogHeader>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {choices.map((table) => {
                const taken = bookedSoon(bookings.list.filter((b) => b.id !== seating.id), table.id, now);
                const theirs = table.id === seating.tableId;
                return (
                  <li key={table.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void seat(seating, table.id)}
                      className={cn(
                        "flex min-h-16 w-full flex-col justify-center rounded-xl border-2 px-3 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                        theirs ? "border-brand bg-brand-tint" : "border-border hover:border-foreground/30",
                      )}
                    >
                      <span className="font-semibold break-words">{table.label}</span>
                      {theirs || taken ? (
                        <span className={cn("text-sm", theirs ? "text-brand-ink" : "text-amber-800")}>
                          {theirs ? t("Booked for them") : t("Booked {time}", { time: clock(taken!.at!) })}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}
