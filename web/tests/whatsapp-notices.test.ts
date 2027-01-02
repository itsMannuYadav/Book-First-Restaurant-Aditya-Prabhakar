import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWhatsApp } from "@/lib/reminders/channels";
import { endingNotices, paymentNotice, updatesOnNotice } from "@/lib/reminders/whatsapp-notices";

const now = Date.parse("2027-01-10T06:00:00.000Z");
const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

afterEach(() => vi.unstubAllGlobals());

describe("WhatsApp notices", () => {
  it("send the banner only with the messages that have one", async () => {
    const fetched = vi.fn(async (...sent: [string, RequestInit]) => new Response(sent.length ? "{}" : ""));
    vi.stubGlobal("fetch", fetched);
    const notices = [updatesOnNotice("Ravi"), ...endingNotices("Ravi", { staff: { paidUntil: at(30) } }, [], now)];
    for (const notice of notices) await sendWhatsApp("910000000000", notice);
    const [first, second] = fetched.mock.calls.map(([, init]) => JSON.parse(String(init.body)).template.components);
    expect(first.map((c: { type: string }) => c.type)).toEqual(["header", "body"]);
    expect(first[0].parameters[0].image.link).toMatch(/\/whatsapp\/updates-on\.png$/);
    expect(existsSync("public/whatsapp/updates-on.png") && existsSync("public/whatsapp/payment-received.png")).toBe(true);
    expect(second.map((c: { type: string }) => c.type)).toEqual(["body"]);
  });

  it("say once that a trial is about to end, for everything that ends together", () => {
    const states = { orders: { trialEndsAt: at(48) }, billing: { trialEndsAt: at(48) }, staff: { trialEndsAt: at(200) } };
    const [notice, ...rest] = endingNotices("Ravi\n  Kumar", states, [], now);
    expect(rest).toEqual([]);
    expect(notice.template).toBe("menu_trial_ending_v3");
    expect(notice.values.slice(0, 2)).toEqual(["Ravi Kumar", "Table ordering and GST billing"]);
    expect(notice.values[2]).toMatch(/^12 Jan, 11:30/);
    expect(endingNotices("", states, [notice.key], now)).toEqual([]);
  });

  it("leave out trials already paid for, extras we gave, and what has ended", () => {
    expect(endingNotices("", { orders: { trialEndsAt: at(20), paidUntil: at(700) } }, [], now)).toEqual([]);
    expect(endingNotices("", { orders: { trialEndsAt: at(20), manual: true } }, [], now)).toEqual([]);
    expect(endingNotices("", { orders: { trialEndsAt: at(-1) } }, [], now)).toEqual([]);
    expect(endingNotices("", { staff: { paidUntil: at(30) } }, [], now)[0]).toMatchObject({ template: "menu_plan_ending_v3", values: ["there", "Staff logins", expect.any(String)] });
  });

  it("give a receipt with the dates as saved", () => {
    expect(paymentNotice("Ravi", { amount: 448, id: "pay_1", addOns: ["orders", "billing"] }, { orders: { paidUntil: at(24) }, billing: { paidUntil: at(48) } }).values).toEqual([
      "Ravi",
      "₹448",
      "Table ordering till 11 Jan 2027, GST billing till 12 Jan 2027",
      "pay_1",
    ]);
  });

  it("fill exactly the blanks in the words Meta approves, which sell nothing", () => {
    const doc = readFileSync("../docs/whatsapp-reminders.md", "utf8");
    const all = [
      updatesOnNotice("A"),
      paymentNotice("A", { amount: 1, id: "p", addOns: ["orders"] }, {}),
      ...endingNotices("A", { orders: { trialEndsAt: at(9) }, staff: { paidUntil: at(9) } }, [], now),
    ];
    expect(new Set(all.map((n) => n.template)).size).toBe(4);
    for (const { template, values } of all) {
      const body = doc.split(`### \`${template}\``)[1].split("```")[1];
      expect(new Set(body.match(/\{\{\d\}\}/g))).toEqual(new Set(values.map((_, i) => `{{${i + 1}}}`)));
      expect(body).not.toMatch(/offer|discount|% off|renew|upgrade|save \d|hurry/i);
    }
  });
});
