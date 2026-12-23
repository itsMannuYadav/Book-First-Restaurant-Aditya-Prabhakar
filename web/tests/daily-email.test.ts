import { beforeAll, describe, expect, it } from "vitest";
import { buildReport } from "@/features/reports/lib/report";
import { dailyEmail, reportDay, worthSending } from "@/lib/reports/daily-email";
import type { Bill, OwnerOrderView } from "@/types";
import { createDb, OWNER } from "./db";

const bill = (over: Partial<Bill>): Bill =>
  ({ id: "b", restaurantId: "r1", status: "paid", total: 500, subtotal: 500, roundOff: 0, paymentMode: "cash", lineItems: [{ id: "1", name: "Dal <b>", quantity: 2, unitPrice: 250, amount: 500 }], discount: { type: "amount", value: 0, amount: 0 }, tax: { rate: 5, mode: "cgst_sgst", cgstAmount: 0, sgstAmount: 0, amount: 0 }, paidAt: "2026-12-22T14:00:00Z", createdAt: "2026-12-22T14:00:00Z", ...over }) as Bill;
const order = (over: Partial<OwnerOrderView>) => ({ id: "o", total: 100, source: "staff", status: "completed", ...over }) as OwnerOrderView;

describe("orders per person", () => {
  it("keeps staff, the owner and guests' phones apart, most first", () => {
    const { people } = buildReport([], [], [], [], [order({ takenBy: "Ravi" }), order({ takenBy: "Ravi", total: 250.5 }), order({}), order({ source: "guest", total: 900 })]);
    expect(people).toEqual([{ name: null, orders: 1, amount: 900 }, { name: "Ravi", orders: 2, amount: 350.5 }, { name: "", orders: 1, amount: 100 }]);
  });
});

describe("daily email", () => {
  const input = { restaurant: "Tom & Jerry's", currency: "₹", day: "2026-12-22", log: [], link: "https://x.test/reports" };

  it("covers the day that just ended, whenever in the night it runs", () => {
    expect(reportDay(new Date("2026-12-22T19:05:00Z"))).toBe("2026-12-22"); // 00:35 in India
    expect(reportDay(new Date("2026-12-22T19:59:00Z"))).toBe("2026-12-22");
    expect(reportDay(new Date("2026-12-22T17:00:00Z"))).toBe("2026-12-22"); // 22:30
    expect(reportDay(new Date("2026-12-31T20:00:00Z"))).toBe("2026-12-31");
  });

  it("puts missing cash in the subject, and says when nobody counted", () => {
    const report = buildReport([bill({}), bill({ id: "v", status: "void", total: 80 })], []);
    const short = dailyEmail({ ...input, report, cash: [{ counted: 450, expected: 500, closedBy: "Kiran" }] });
    expect(short.subject).toContain("₹500 on");
    expect(short.subject).toContain("cash ₹50 short");
    expect(short.text).toContain("Counted by Kiran: ₹450, ₹50 short");
    expect(short.text).toContain("Voided bills (1): ₹80");
    expect(dailyEmail({ ...input, report, cash: [] }).text).toContain("Nobody closed the cash count");
  });

  it("can't be broken by a dish or restaurant name", () => {
    const { html } = dailyEmail({ ...input, report: buildReport([bill({})], []), cash: [], log: [{ id: "1", kind: "void", label: "INV-1", amount: 5, reason: "<script>", madeBy: "", madeAt: "" }] });
    expect(html).not.toMatch(/<b>|<script>|Tom & /);
  });

  it("stays quiet on a shut day", () => {
    expect(worthSending(buildReport([], []), [])).toBe(false);
    expect(worthSending(buildReport([], [], [order({ status: "cancelled" })]), [])).toBe(true);
  });
});

describe("who gets it", () => {
  let db: Awaited<ReturnType<typeof createDb>>;
  beforeAll(async () => {
    db = await createDb();
  });
  it("is reached only through the server", async () => {
    await expect(db.as({ uid: OWNER }, "select * from public.report_emails")).rejects.toThrow(/permission/);
    await expect(db.as({ uid: OWNER }, "insert into public.report_emails (restaurant_id) values ('r1')")).rejects.toThrow(/permission/);
    await db.as("service", "insert into public.report_emails (restaurant_id) values ('r1')");
  });
});
