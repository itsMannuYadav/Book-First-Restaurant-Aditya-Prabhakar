import { beforeAll, describe, expect, it } from "vitest";
import { BUSY_DAY, MESSAGE_COST, MESSAGE_PACKS, messagesIncluded, trialSince, type MessageUse } from "@/constants/guest-messages";
import { busyEmail } from "@/lib/whatsapp/team-alert";
import { createDb, OWNER, RIVAL } from "./db";

const now = Date.parse("2027-02-05T06:00:00.000Z");
const at = (days: number) => new Date(now + days * 86_400_000).toISOString();

describe("who gets to send bills on WhatsApp", () => {
  it("has it in a trial, loses it when the trial ends, and has it again once paid", () => {
    expect(messagesIncluded({}, now)).toBe(false);
    expect(messagesIncluded({ orders: { trialEndsAt: at(3) } }, now)).toBe(true);
    expect(messagesIncluded({ orders: { trialEndsAt: at(-1) } }, now)).toBe(false);
    expect(messagesIncluded({ orders: { trialEndsAt: at(-1), paidUntil: at(20) } }, now)).toBe(true);
    expect(messagesIncluded({ staff: { paidUntil: at(20) } }, now)).toBe(false);
  });

  it("counts a trial's messages from its first day, a paid plan's by month", () => {
    expect(trialSince({ orders: { trialEndsAt: at(3) }, billing: { trialEndsAt: at(9) } }, now)).toBe(at(-11));
    expect(trialSince({ orders: { trialEndsAt: at(-1), paidUntil: at(20) } }, now)).toBeNull();
  });

  it("never sells a message for less than it costs", () => {
    for (const { messages, price } of MESSAGE_PACKS) expect(price / messages).toBeGreaterThan(MESSAGE_COST * 1.5);
  });
});

it("tells the team only about very busy restaurants, with names made safe", () => {
  const use = (over: Partial<MessageUse>): MessageUse => ({ owner_uid: "u", email: "a@x", name: "", today: 0, yesterday: 0, month: 0, free: 0, pack: 0, failed: 0, bought: 0, ...over });
  expect(busyEmail([use({ yesterday: BUSY_DAY - 1 })])).toBeNull();
  const mail = busyEmail([use({ name: "Quiet" }), use({ name: "<b>Spice", yesterday: BUSY_DAY, month: 300 })])!;
  expect(mail.text).toContain("about ₹42.00 to us");
  expect(mail.text).not.toContain("Quiet");
  expect(mail.html).toContain("&lt;b&gt;Spice");
});

describe("the message balance in the database", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  let n = 0;
  const take = async (free: number, phone = `9198${String(++n).padStart(8, "0")}`, since: string | null = null) =>
    (await db.as("service", "select public.whatsapp_take($1, 'r1', 'b1', $2, $3, $4, $5) as r", [OWNER, phone, `link${++n}`, free, since]))[0].r as { result: string; id: string; left: number };
  const left = async (free: number, since: string | null = null) =>
    (await db.as("service", "select public.whatsapp_left($1, $2, $3) as r", [OWNER, free, since]))[0].r as Record<string, number>;
  const mark = (id: string, state: string, ago = "0 days") =>
    db.as("service", "update public.whatsapp_messages set state = $2, created_at = now() - $3::interval where id = $1", [id, state, ago]);

  beforeAll(async () => {
    db = await createDb();
  });

  it("uses free messages first, then the pack, then stops", async () => {
    expect((await take(1)).left).toBe(0);
    expect((await take(1)).result).toBe("empty");
    await db.as("service", "insert into public.whatsapp_packs (id, owner_uid, messages, amount) values ('order_p', $1, 2, 250)", [OWNER]);
    expect((await take(1)).result).toBe("empty");
    const paid = async (amount: number) => (await db.as("service", "select public.whatsapp_pack_paid('order_p', 'pay_p', $1) as r", [amount]))[0].r;
    expect(await paid(1)).toBe("mismatch");
    expect(await paid(250)).toBe("paid");
    expect(await paid(250)).toBe("already");
    expect((await take(1)).left).toBe(1);
    expect(await left(1)).toMatchObject({ free: 0, pack: 1, month: 2, spent: 250 });
  });

  it("gives a failed message back", async () => {
    const last = await take(1);
    expect((await take(1)).result).toBe("empty");
    await mark(last.id, "failed");
    expect(await left(1)).toMatchObject({ pack: 1 });
  });

  it("refuses guests who said stop, and the same bill twice in a row", async () => {
    await db.as("service", "insert into public.whatsapp_stops (phone) values ('919811112222')");
    expect((await take(9, "919811112222")).result).toBe("stopped");
    expect((await take(9, "919811113333")).result).toBe("taken");
    expect((await take(9, "919811113333")).result).toBe("repeat");
  });

  it("gives a trial its free messages once, even over two months", async () => {
    await db.as("service", "delete from public.whatsapp_messages");
    const old = await take(5);
    await mark(old.id, "delivered", "32 days");
    expect((await left(5)).free).toBe(5);
    expect((await left(5, new Date(Date.now() - 40 * 86_400_000).toISOString())).free).toBe(4);
  });

  it("returns what never arrived, but only when delivery reports are coming in", async () => {
    await db.as("service", "delete from public.whatsapp_messages");
    const lost = await take(0);
    await mark(lost.id, "sent", "3 days");
    expect((await left(0)).pack).toBe(1);
    const fine = await take(0);
    await mark(fine.id, "delivered");
    expect((await left(0)).pack).toBe(1);
    expect((await db.as("service", "select state from public.whatsapp_messages where id = $1", [lost.id]))[0].state).toBe("failed");
  });

  it("shows the team who sends how much", async () => {
    const [row] = await db.as("service", "select * from public.whatsapp_use()");
    expect(row).toMatchObject({ owner_uid: OWNER, email: "o@x", today: 1, pack: 1, free: 0 });
    expect(Number(row.bought)).toBe(250);
  });

  it("is closed to owners and guests", async () => {
    for (const who of ["anon", { uid: OWNER }, { uid: RIVAL }] as const) {
      for (const table of ["whatsapp_packs", "whatsapp_messages", "whatsapp_stops"]) await expect(db.as(who, `select * from public.${table}`)).rejects.toThrow();
      for (const call of ["whatsapp_use()", `whatsapp_left('${OWNER}', 100, null)`, "whatsapp_pack_paid('order_p', 'x', 250)", `whatsapp_take('${OWNER}', 'r1', 'b', '91', 'l', 100, null)`])
        await expect(db.as(who, `select * from public.${call}`)).rejects.toThrow();
    }
  });
});
