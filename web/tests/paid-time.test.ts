import { beforeEach, describe, expect, it, vi } from "vitest";
import { paidTime, trialUnused } from "@/constants/plan";

let row: Record<string, unknown>;
vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => Object.assign(Promise.resolve({ data: [], error: null }), { maybeSingle: async () => ({ data: row, error: null }), order: async () => ({ data: [], error: null }) }),
      }),
      update: (patch: object) => {
        if (table === "users") row = { ...row, ...patch };
        const done: object = Object.assign(Promise.resolve({ error: null }), { eq: () => done, select: async () => ({ data: [{}], error: null }) });
        return done;
      },
    }),
  }),
}));
const { markAddOnPaid } = await import("@/lib/owner/entitlements-server");

const DAY = 86_400_000;
const now = Date.parse("2027-01-02T06:00:00.000Z");
const at = (days: number) => new Date(now + days * DAY).toISOString();
const days = (iso: string) => Math.round((Date.parse(iso) - now) / DAY);

describe("when paid time starts", () => {
  it("is after the free days, used or not, and after time already paid for", () => {
    expect(days(paidTime(undefined, false, 1, now).from)).toBe(14);
    expect(days(paidTime({ trialEndsAt: at(5) }, true, 1, now).from)).toBe(5);
    expect(days(paidTime({ trialEndsAt: at(-5) }, false, 1, now).from)).toBe(0);
    expect(days(paidTime({ trialEndsAt: at(-50), paidUntil: at(3) }, true, 1, now).from)).toBe(3);
  });

  it("gives the free days only once", () => {
    expect(trialUnused(undefined, false)).toBe(true);
    for (const state of [{ trialEndsAt: at(-1) }, { paidUntil: at(-1) }, { manual: true }]) expect(trialUnused(state, false)).toBe(false);
    expect(trialUnused(undefined, true)).toBe(false);
  });

  it("ends a month from the 31st on the month's last day", () => {
    const from = Date.parse("2027-01-31T06:00:00.000Z");
    expect(paidTime({ trialEndsAt: at(-1) }, false, 1, from).until).toBe("2027-02-28T06:00:00.000Z");
  });
});

describe("a payment the team records by hand", () => {
  const until = (iso: unknown) => (Date.parse(String(iso)) - Date.now()) / DAY;
  const staff = () => (row.add_ons as Record<string, { trialEndsAt?: string; paidUntil?: string }>).staff;
  beforeEach(() => {
    row = { modules: { menu: true, orders: false, billing: false, staff: false }, add_ons: {}, account_status: "active", updated_at: "x" };
  });

  it("keeps the free days left, and gives them to someone who never tried", async () => {
    row.add_ons = { staff: { trialEndsAt: new Date(Date.now() + 10 * DAY).toISOString() } };
    await markAddOnPaid("u", "staff", 1);
    expect(until(staff().paidUntil)).toBeGreaterThan(37);
    row = { ...row, modules: { menu: true }, add_ons: {} };
    await markAddOnPaid("u", "staff", 1);
    expect(until(staff().trialEndsAt)).toBeCloseTo(14, 1);
    expect(until(staff().paidUntil)).toBeGreaterThan(41);
    // Again: the free days don't come twice.
    const first = until(staff().paidUntil);
    await markAddOnPaid("u", "staff", 1);
    expect(until(staff().paidUntil) - first).toBeLessThan(32);
  });
});
