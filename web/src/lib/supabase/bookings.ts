import type { Booking, BookingEnd } from "@/features/bookings/lib/bookings";
import { requireSupabase } from "@/lib/supabase/require";
import { subscribeRestaurantTable, type Unsubscribe } from "@/lib/supabase/realtime";
import { expectAffected, fromRow, isoOrEmpty, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";

const HOUR = 3_600_000;
const FIELDS = "id, at, name, phone, guests, table_id, note, created_at";

/** Yesterday's forgotten entries drop off by themselves. */
export async function listBookings(restaurantId: string): Promise<Booking[]> {
  const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
  const { data, error } = await requireSupabase()
    .from("bookings")
    .select(FIELDS)
    .eq("restaurant_id", restaurantId)
    .eq("status", "open")
    .or(`at.gte.${ago(6)},and(at.is.null,created_at.gte.${ago(12)})`)
    .order("at", { ascending: true, nullsFirst: true })
    .limit(300);
  throwIfError(error);
  return (data ?? []).map((raw) => {
    const row = fromRow(raw);
    return {
      id: String(row.id),
      at: row.at ? isoOrEmpty(row.at) : null,
      name: String(row.name),
      phone: String(row.phone ?? ""),
      guests: Number(row.guests),
      tableId: row.tableId ? String(row.tableId) : null,
      note: String(row.note ?? ""),
      createdAt: isoOrEmpty(row.createdAt),
    };
  });
}

/** Never calls back until 20270106000000_bookings.sql has run, so nothing shows. */
export function subscribeBookings(restaurantId: string, onRows: (list: Booking[]) => void): Unsubscribe {
  let stopped = false;
  let stop: Unsubscribe | undefined;
  listBookings(restaurantId)
    .then((first) => {
      if (stopped) return;
      onRows(first);
      stop = subscribeRestaurantTable({
        table: "bookings",
        restaurantId,
        load: () => listBookings(restaurantId),
        onRows,
        errorText: "Failed to load bookings",
      });
    })
    .catch(() => {
      // Not set up, or no internet: orders matter more.
    });
  return () => {
    stopped = true;
    stop?.();
  };
}

const columns = ({ at, name, phone, guests, tableId, note }: Booking) => ({ at, name: name.trim(), phone: phone.trim(), guests, table_id: tableId, note: note.trim() });

/** The same id twice is a retry, not a second booking. */
export async function addBooking(restaurantId: string, booking: Booking): Promise<void> {
  const { error } = await requireSupabase().from("bookings").insert({ id: booking.id, restaurant_id: restaurantId, ...columns(booking) });
  if (error?.code !== "23505") throwIfError(error);
}

export async function changeBooking(booking: Booking): Promise<void> {
  expectAffected(await requireSupabase().from("bookings").update(columns(booking)).eq("id", booking.id).select("id"));
}

export async function endBooking(id: string, how: BookingEnd): Promise<void> {
  expectAffected(await requireSupabase().from("bookings").update({ status: how, done_at: nowIso() }).eq("id", id).select("id"));
}
