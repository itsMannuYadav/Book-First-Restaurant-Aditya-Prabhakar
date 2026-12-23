import { normalizeWhatsApp, whatsappLink } from "@/lib/menu/whatsapp";

export type Booking = {
  id: string;
  /** When they come. null: they are here now, waiting for a table. */
  at: string | null;
  name: string;
  phone: string;
  guests: number;
  tableId: string | null;
  note: string;
  createdAt: string;
};

export type BookingEnd = "seated" | "cancelled" | "no_show";

export type Bookings = {
  list: Booking[];
  add: (booking: Booking) => Promise<void>;
  change: (booking: Booking) => Promise<void>;
  end: (id: string, how: BookingEnd) => Promise<void>;
};

const MIN = 60_000;
/** How long a table is taken by one party, when checking for two at once. */
export const SITTING_MIN = 90;
/** A table is marked as booked from this long before. */
const SOON_MIN = 120;
/** Later than this, they are not coming, and the table is anyone's. */
const LATE_MIN = 60;

export const waitingList = (list: Booking[]) =>
  list.filter((b) => !b.at).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const bookedList = (list: Booking[]) =>
  list.filter((b) => b.at).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!));

/** Minutes until they come; negative when they are late. */
export const minutesTo = (at: string, now: number) => Math.round((Date.parse(at) - now) / MIN);

/** Who has this table soon. */
export function bookedSoon(list: Booking[], tableId: string, now: number): Booking | undefined {
  return bookedList(list).find((b) => {
    const left = minutesTo(b.at!, now);
    return b.tableId === tableId && left <= SOON_MIN && left >= -LATE_MIN;
  });
}

/** Another party at the same table around the same time. */
export function clash(list: Booking[], booking: Pick<Booking, "id" | "at" | "tableId">): Booking | undefined {
  if (!booking.at || !booking.tableId) return undefined;
  const at = Date.parse(booking.at);
  return list.find((b) => b.id !== booking.id && b.at && b.tableId === booking.tableId && Math.abs(Date.parse(b.at) - at) < SITTING_MIN * MIN);
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();

/** For <input type="date"> and <input type="time">, in this device's time. */
export function toInputs(date: Date): { day: string; time: string } {
  const two = (n: number) => String(n).padStart(2, "0");
  return {
    day: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
    time: `${two(date.getHours())}:${two(date.getMinutes())}`,
  };
}

/** null while something is missing. */
export function fromInputs(day: string, time: string): string | null {
  const date = new Date(`${day}T${time}`);
  return day && time && Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

/** Opens WhatsApp with the message written; the person sends it. */
export function messageUrl(booking: Booking, restaurant: string): string {
  const number = normalizeWhatsApp(booking.phone);
  if (!number) return "";
  const text = booking.at
    ? `Hello ${booking.name}, your table for ${booking.guests} at ${restaurant} is booked for ${new Date(booking.at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, ${clock(booking.at)}. See you soon!`
    : `Hello ${booking.name}, your table at ${restaurant} is ready. Please come to the front.`;
  return whatsappLink(number, text);
}
