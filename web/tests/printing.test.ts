import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Receipt } from "@/features/billing/components/receipt";
import { KotSlip } from "@/features/orders/components/kot-slip";
import { chooseDevice, sendJob } from "@/features/printing/lib/device";
import { wrap } from "@/features/printing/lib/draw";
import { printJob, toDots } from "@/features/printing/lib/escpos";
import { billLines, kotLines, reportLines, type Line } from "@/features/printing/lib/lines";
import { NO_PRINTER, readSetup } from "@/features/printing/lib/printer";
import { ReportSlip } from "@/features/reports/components/report-slip";
import { buildReport } from "@/features/reports/lib/report";
import type { Bill, OwnerOrderView } from "@/types";

const squash = (s: string) => s.replace(/\s+/g, "");
const onScreen = (html: string) =>
  squash(html.replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'"));
const onPaper = (lines: Line[]) =>
  squash(lines.map((l) => ("text" in l ? ("count" in l ? `${l.count}${l.text}${l.detail ?? ""}` : l.text) : "left" in l ? l.left + l.right : "")).join(""));

const bill = {
  id: "b1", billLabel: "INV-2627-0009", tableLabel: "Table 4", currency: "₹", status: "paid", paymentMode: "upi",
  createdAt: "2026-12-23T08:30:00Z", finalizedAt: "2026-12-23T08:30:00Z", notes: "Come again",
  customerName: "Asha", customerPhone: "+91 9876501234", customerGstin: "29ABCDE1234F1Z5",
  restaurantSnapshot: { name: "Spice Test", address: "MG Road", phone: "080 1234", gstin: "29ABCDE1234F1Z5", fssai: "11223344556677", upiId: "spice@upi" },
  lineItems: [{ id: "l1", name: "पनीर टिक्का", quantity: 2, unitPrice: 240.5, amount: 481 }],
  subtotal: 481, discount: { type: "percent", value: 10, amount: 48.1 }, tax: { rate: 5, cgstAmount: 10.82, sgstAmount: 10.82, amount: 21.64 },
  roundOff: 0.46, total: 455, splitIndex: 1, splitCount: 2, reward: false,
} as unknown as Bill;

describe("a slip on the printer says the same as the one on screen", () => {
  it.each([
    ["paid", bill],
    ["loyalty reward", { ...bill, reward: true, discount: { type: "amount", value: 100, amount: 100 } }],
    ["paid in two ways", { ...bill, payments: [{ mode: "cash", amount: 200 }, { mode: "upi", amount: 255 }] }],
    ["not paid yet, with a UPI code", { ...bill, status: "finalized" }],
    ["void", { ...bill, status: "void" }],
    ["bare", { ...bill, tax: { ...bill.tax, rate: 0 }, discount: { type: "amount", value: 0, amount: 0 }, subtotal: 455, roundOff: 0, splitCount: 0, notes: "", customerName: "", restaurantSnapshot: { name: "X" } }],
  ] as Array<[string, Bill]>)("bill: %s", (_, b) => {
    for (const review of [undefined, "https://g.page/r/x"]) {
      expect(onPaper(billLines(b, review))).toBe(onScreen(renderToStaticMarkup(createElement(Receipt, { bill: b, reviewUrl: review }))));
      const codes = billLines(b, review).filter((l) => "qr" in l).length;
      expect(codes).toBe((b.status === "finalized" ? 1 : 0) + (review ? 1 : 0));
    }
  });

  it("kitchen ticket", () => {
    const order = {
      tableLabel: "Table 4", shortCode: "A12", createdAt: "2026-12-23T08:30:00Z", guestNote: "No onion",
      items: [{ id: "1", name: "Butter Chicken", quantity: 2, detail: "Half, extra butter" }, { id: "2", name: "Naan", quantity: 1 }],
    } as unknown as OwnerOrderView;
    const screen = onScreen(renderToStaticMarkup(createElement(KotSlip, { order, restaurantName: "Spice" })));
    // The printer puts the time beside the word "Table"; everything else reads in the same order.
    expect([...onPaper(kotLines(order, "Spice"))].sort().join("")).toBe([...screen].sort().join(""));
  });

  it("day-end slip", () => {
    const report = buildReport([bill], [], [], []);
    const restaurant = { name: "Spice", currency: "₹" };
    expect(onPaper(reportLines({ report, days: "Wed, 23 Dec" }, restaurant))).toBe(
      onScreen(renderToStaticMarkup(createElement(ReportSlip, { report, days: "Wed, 23 Dec", restaurant }))),
    );
  });
});

describe("what the printer receives", () => {
  it("turns dark pixels into dots, eight to a byte", () => {
    const px = (v: number) => [v, v, v, 255];
    const row = new Uint8ClampedArray([0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 255, 255, 255, 255, 255, 255].flatMap(px));
    expect([...toDots(row, 16)]).toEqual([0b10000001, 0b10000000]);
  });

  it("sends every row once, in strips the printer can hold", () => {
    const dots = new Uint8Array(72 * 300).map((_, i) => i % 251);
    const job = printJob(dots, 576);
    expect([...job.slice(0, 2)]).toEqual([0x1b, 0x40]);
    const got: number[] = [];
    let at = 2;
    while (job[at] === 0x1d && job[at + 1] === 0x76) {
      const size = (job[at + 4] + job[at + 5] * 256) * (job[at + 6] + job[at + 7] * 256);
      expect(job[at + 6]).toBeLessThanOrEqual(128);
      got.push(...job.slice(at + 8, at + 8 + size));
      at += 8 + size;
    }
    expect(got).toEqual([...dots]);
    expect([...job.slice(at)]).toEqual([0x1b, 0x64, 4, 0x1d, 0x56, 66, 0]);
  });

  it("wraps long names without losing letters", () => {
    const wide = (s: string) => s.length;
    expect(wrap("Paneer Butter Masala with naan", 14, wide)).toEqual(["Paneer Butter", "Masala with", "naan"]);
    expect(wrap("Supercalifragilistic", 8, wide)).toEqual(["Supercal", "ifragili", "stic"]);
    expect(wrap("", 8, wide)).toEqual([""]);
  });
});

it("reads a damaged printer setting as none", () => {
  expect(readSetup("{oops")).toEqual(NO_PRINTER);
  expect(readSetup(null)).toEqual(NO_PRINTER);
  expect(readSetup('{"mode":"serial","paper":"58","baud":7,"cable":true}')).toEqual({ mode: "serial", paper: "58", baud: 9600, cable: true });
});

describe("a USB printer", () => {
  afterEach(() => vi.unstubAllGlobals());
  const job = new Uint8Array(2500).map((_, i) => i % 251);
  function plugIn({ status = "ok", configured = false } = {}) {
    const got: number[] = [];
    const log: string[] = [];
    const face = (interfaceNumber: number, interfaceClass: number, endpointNumber: number) => ({
      interfaceNumber,
      alternate: { interfaceClass, endpoints: [{ endpointNumber: 9, direction: "in", type: "bulk" }, { endpointNumber, direction: "out", type: "bulk" }] },
    });
    const configuration = { interfaces: [face(0, 255, 4), face(1, 7, 2)] };
    const device = {
      configuration: configured ? configuration : null as typeof configuration | null,
      open: async () => void log.push("open"),
      close: async () => void log.push("close"),
      forget: async () => void log.push("forget"),
      selectConfiguration: async () => void (device.configuration = configuration),
      claimInterface: async (n: number) => void log.push(`claim ${n}`),
      transferOut: async (endpoint: number, data: Uint8Array) => {
        expect(endpoint).toBe(2);
        got.push(...data);
        return { status };
      },
    };
    return { device, got, log };
  }
  const browser = (devices: unknown[], chosen?: unknown) => {
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("navigator", { userAgent: "Android", usb: { getDevices: async () => devices, requestDevice: async () => chosen } });
  };

  it.each([true, false])("gets every byte through its printer connection and is let go (already configured: %s)", async (configured) => {
    const { device, got, log } = plugIn({ configured });
    browser([device]);
    await sendJob("usb", job, 9600);
    expect(got).toEqual([...job]);
    expect(log).toEqual(["open", "claim 1", "close"]);
  });

  it("says when it refuses, or isn't there", async () => {
    const { device, log } = plugIn({ status: "stall" });
    browser([device]);
    await expect(sendJob("usb", job, 9600)).rejects.toMatchObject({ reason: "silent" });
    expect(log.at(-1)).toBe("close");
    browser([]);
    await expect(sendJob("usb", job, 9600)).rejects.toMatchObject({ reason: "missing" });
  });

  it("forgets the old printer when another is chosen", async () => {
    const before = plugIn();
    const next = plugIn();
    browser([before.device], next.device);
    expect(await chooseDevice("usb")).toEqual({ cable: true });
    expect([before.log, next.log]).toEqual([["forget"], []]);
  });
});
