import { beforeAll, describe, expect, it, vi } from "vitest";
import { offerFestival, ownerOffer, type Offer } from "@/constants/offers";
import { halfYearSaving, quoteBasket } from "@/constants/plan";
import { stopSignature, validStop } from "@/lib/reminders/channels";
import { planEndings, reminderDue, reminderEmail } from "@/lib/reminders/offer-reminder";
import { createDb, OWNER, RIVAL } from "./db";

const HOUR = 3_600_000;
const now = Date.parse("2027-01-10T06:00:00.000Z");
const at = (hours: number) => new Date(now + hours * HOUR).toISOString();
const OFF = { menu: true, orders: false, billing: false, staff: false };
const offer = (owner: Partial<Parameters<typeof ownerOffer>[0]>) => ownerOffer({ addOns: {}, modules: OFF, ...owner }, now);

describe("the offer on a first payment", () => {
  it("is a free month for 48 hours, then 20%, then 10%, then nothing", () => {
    expect(offer({ liveAt: at(-1) })).toMatchObject({ kind: "launch", endsAt: at(47), bonusMonths: 1 });
    expect(offer({ liveAt: at(-49) })).toMatchObject({ kind: "trial", endsAt: null, percent: 20 });
    expect(offer({ liveAt: at(-49), addOns: { orders: { trialEndsAt: at(5) } } })).toMatchObject({ kind: "trial", endsAt: at(5) });
    expect(offer({ addOns: { orders: { trialEndsAt: at(-5) } } })).toMatchObject({ kind: "grace", endsAt: at(67), percent: 10 });
    expect(offer({ addOns: { orders: { trialEndsAt: at(-73) } } })).toBeNull();
  });

  it("doesn't come back with a later trial, and is never for a second payment", () => {
    expect(offer({ addOns: { orders: { trialEndsAt: at(-100) }, billing: { trialEndsAt: at(200) } } })).toBeNull();
    expect(offer({ liveAt: at(-1), hasPaid: true })).toBeNull();
    expect(offer({ liveAt: at(-1), addOns: { staff: { paidUntil: at(-900) } } })).toBeNull();
    expect(offer({ modules: { menu: true, orders: true, billing: true, staff: true } })).toBeNull();
  });

  it("charges what we promised", () => {
    const all = ["orders", "billing", "staff"] as const;
    const launch = offer({ liveAt: at(-1) });
    expect(quoteBasket(all, "monthly", launch)).toMatchObject({ total: 478, months: 2 });
    expect(quoteBasket(all, "halfyear", launch)).toMatchObject({ total: 2388, months: 7, full: 4179, percentOff: 42 });
    expect(quoteBasket(all, "monthly", offer({}))).toMatchObject({ total: 382, months: 1 });
    expect(quoteBasket(all, "halfyear", offer({}))).toMatchObject({ total: 2388, offerDiscount: 0, months: 6 });
    expect(quoteBasket(all, "monthly", offer({ addOns: { orders: { trialEndsAt: at(-5) } } }))).toMatchObject({ total: 430 });
  });

  it("shows a saving that adds up", () => {
    const all = ["orders", "billing", "staff"] as const;
    expect(quoteBasket(all, "halfyear")).toMatchObject({ full: 3582, total: 2388, saved: 1194, percentOff: 33, freeMonths: 1 });
    expect(quoteBasket(["orders"], "halfyear")).toMatchObject({ full: 1794, total: 1495, percentOff: 16 });
    expect(quoteBasket(["orders"], "monthly")).toMatchObject({ full: 299, saved: 0, percentOff: 0 });
    for (const now of [null, offer({}), offer({ liveAt: at(-1) })])
      for (const cycle of ["monthly", "halfyear"] as const) {
        const q = quoteBasket(all, cycle, now);
        // The lines on the bill come to the total.
        expect(q.full - (q.full - q.subtotal) - q.discount - q.offerDiscount).toBe(q.total);
      }
    // Against six months paid one at a time, first-month offer included.
    expect(halfYearSaving(all)).toBe(6 * 478 - 2388);
    expect(halfYearSaving(all, offer({}))).toBe(382 + 5 * 478 - 2388);
  });

  it("takes a festival's name in the week before it", () => {
    expect(offerFestival("2027-01-07")).toBeNull();
    expect(offerFestival("2027-01-08")).toBe("Makar Sankranti");
    expect(offerFestival("2027-01-14")).toBe("Makar Sankranti");
    expect(offerFestival("2027-01-15")).toBeNull();
    expect(offerFestival("2027-02-10")).toBe("Valentine’s Day");
    expect(offerFestival("2027-08-15")).toBe("Independence Day");
    expect(offerFestival("2027-12-30")).toBe("New Year");
  });
});

describe("reminders", () => {
  const launch = (hours: number): Offer => ({ kind: "launch", endsAt: at(hours), bonusMonths: 1, percent: 0 });

  it("go out once, near the end, and not when it is as good as over", () => {
    expect(reminderDue(launch(40), [], now)).toBe(false);
    expect(reminderDue(launch(20), [], now)).toBe(true);
    expect(reminderDue(launch(20), ["launch"], now)).toBe(false);
    expect(reminderDue(launch(0.5), [], now)).toBe(false);
    expect(reminderDue(null, [], now)).toBe(false);
    // A daily run always catches a 48-hour offer.
    for (let live = 0; live < 24; live++) expect([48 - live, 24 - live].some((left) => reminderDue(launch(left), [], now))).toBe(true);
  });

  it("say the deal and the end in India's time, and keep names harmless", () => {
    const mail = reminderEmail({ name: "<b>Ravi", offer: launch(20) as Offer & { endsAt: string }, link: "https://x/plan", stopLink: "https://x/stop?u=1&s=2" });
    expect(mail.subject).toMatch(/^Pay for 1 month, get 2\. Ends 11 Jan, 7:30/);
    expect(mail.html).toContain("&lt;b&gt;Ravi");
    expect(mail.text).toContain("https://x/stop?u=1&s=2");
  });

  it("go out once before paid time ends, one for extras that end together", () => {
    const states = { orders: { paidUntil: at(60) }, billing: { paidUntil: at(60) }, staff: { paidUntil: at(200) } };
    const [one, ...rest] = planEndings(states, [], now);
    expect(one.names).toBe("Table ordering and GST billing");
    expect(rest).toEqual([]);
    expect(planEndings(states, [one.key], now)).toEqual([]);
    // Renewed: nothing to say until the new end.
    expect(planEndings({ orders: { paidUntil: at(4000) } }, [], now)).toEqual([]);
  });

  it("stop only for the owner the link was made for", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(validStop("a", stopSignature("a"))).toBe(false);
    vi.stubEnv("CRON_SECRET", "long-secret");
    expect(validStop("a", stopSignature("a"))).toBe(true);
    expect(validStop("b", stopSignature("a"))).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe("when a menu first goes live", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  const live = async (uid: string) => (await db.as<{ live_at: Date | null }>("service", "select live_at from public.owner_offers where owner_uid = $1", [uid]))[0]?.live_at;
  beforeAll(async () => {
    db = await createDb();
  });

  it("is noted once, and hiding the menu or publishing another doesn't restart it", async () => {
    await db.as("service", "update public.owner_offers set live_at = null where owner_uid = $1", [OWNER]);
    await db.as({ uid: OWNER }, "update public.restaurants set status = 'draft' where id = 'r1'");
    expect(await live(OWNER)).toBeNull();
    await db.as({ uid: OWNER }, "update public.restaurants set status = 'published' where id = 'r1'");
    expect(await live(OWNER)).not.toBeNull();
    await db.as("service", "update public.owner_offers set live_at = now() - interval '9 days' where owner_uid = $1", [OWNER]);
    const first = await live(OWNER);
    await db.as({ uid: OWNER }, "update public.restaurants set status = 'draft' where id = 'r1'");
    await db.as({ uid: OWNER }, "update public.restaurants set status = 'published' where id = 'r1'");
    expect(await live(OWNER)).toEqual(first);
  });

  it("can't be read or changed by owners or guests", async () => {
    for (const who of [{ uid: OWNER }, { uid: RIVAL }, "anon"] as const) {
      await expect(db.as(who, "select * from public.owner_offers")).rejects.toThrow();
      await expect(db.as(who, "update public.owner_offers set live_at = now()")).rejects.toThrow();
    }
  });
});
