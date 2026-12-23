import { beforeAll, describe, expect, it } from "vitest";
import { bookedList, bookedSoon, clash, fromInputs, messageUrl, minutesTo, toInputs, waitingList, type Booking } from "@/features/bookings/lib/bookings";
import { createDb, OWNER, RIVAL, WAITER } from "./db";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const booking = (id: string, change: Partial<Booking> = {}): Booking => ({ id, at: at(60), name: "Asha", phone: "", guests: 4, tableId: "t1", note: "", createdAt: at(-10), ...change });

describe("bookings", () => {
  it("keeps the queue in the order people came, and bookings by time", () => {
    const list = [booking("late", { at: at(90) }), booking("w2", { at: null, createdAt: at(-3) }), booking("early"), booking("w1", { at: null, createdAt: at(-20) })];
    expect(waitingList(list).map((b) => b.id)).toEqual(["w1", "w2"]);
    expect(bookedList(list).map((b) => b.id)).toEqual(["early", "late"]);
  });

  it("marks a table from two hours before until an hour after", () => {
    const soon = (minutes: number) => Boolean(bookedSoon([booking("a", { at: at(minutes) })], "t1", NOW));
    expect([121, 120, 0, -60, -61].map(soon)).toEqual([false, true, true, true, false]);
    expect(bookedSoon([booking("a")], "t2", NOW)).toBeUndefined();
    expect(minutesTo(at(-7), NOW)).toBe(-7);
  });

  it("notices two parties at one table", () => {
    const list = [booking("a")];
    expect(clash(list, booking("b", { at: at(149) }))?.id).toBe("a");
    expect(clash(list, booking("b", { at: at(150) }))).toBeUndefined();
    expect(clash(list, booking("b", { tableId: "t2" }))).toBeUndefined();
    expect(clash(list, booking("b", { tableId: null }))).toBeUndefined();
    expect(clash(list, booking("a"))).toBeUndefined();
  });

  it("reads the date and time boxes, and writes the message", () => {
    const { day, time } = toInputs(new Date(at(60)));
    expect(fromInputs(day, time)).toBe(at(60));
    expect(fromInputs("", time)).toBeNull();
    expect(decodeURIComponent(messageUrl(booking("a", { at: null, phone: "98765 43210" }), "Spice"))).toMatch(/wa\.me\/919876543210.*Asha, your table at Spice is ready/);
    expect(messageUrl(booking("a"), "Spice")).toBe("");
  });
});

describe("bookings in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const A = "30000000-0000-4000-8000-000000000001";
  const owner = { uid: OWNER };
  const waiter = { uid: WAITER, staff: true };
  const add = (who: Parameters<typeof db.as>[0], id = A, place = "r1", guests = 4) =>
    db.as(who, "insert into public.bookings (id, restaurant_id, at, name, guests, table_id) values ($1, $2, now(), 'Asha', $3, 't1')", [id, place, guests]);
  beforeAll(async () => {
    db = await createDb();
  });

  it("lets the owner and their waiter work the list, and nobody else see it", async () => {
    await add(waiter);
    await expect(add(waiter)).rejects.toThrow(/duplicate/);
    expect(await db.as(owner, "select name from public.bookings")).toEqual([{ name: "Asha" }]);
    expect(await db.as({ uid: RIVAL }, "select name from public.bookings")).toEqual([]);
    expect(await db.as({ uid: RIVAL }, "update public.bookings set status = 'cancelled' returning id")).toEqual([]);
    await expect(db.as("anon", "select name from public.bookings")).rejects.toThrow(/denied/);
    await expect(add({ uid: RIVAL }, "30000000-0000-4000-8000-000000000002")).rejects.toThrow(/row-level/);
    expect(await db.as(waiter, "update public.bookings set status = 'seated', done_at = now() returning status")).toEqual([{ status: "seated" }]);
  });

  it("refuses to move a booking to another restaurant, or delete it", async () => {
    await expect(db.as(owner, "update public.bookings set restaurant_id = 'r2'")).rejects.toThrow(/denied/);
    await expect(db.as(owner, "delete from public.bookings")).rejects.toThrow(/denied/);
    await expect(add(owner, "30000000-0000-4000-8000-000000000003", "r1", 0)).rejects.toThrow(/guests/);
  });
});
