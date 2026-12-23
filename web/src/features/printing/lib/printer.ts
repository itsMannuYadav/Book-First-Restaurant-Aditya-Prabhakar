import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PrinterError, sendJob } from "@/features/printing/lib/device";
import { slipLines, type Slip } from "@/features/printing/lib/lines";
import { slipJob, type PaperWidth } from "@/features/printing/lib/draw";
import { t } from "@/lib/i18n/owner";
import type { Restaurant } from "@/types";

/**
 * How this device prints. "window": the browser asks each time. "computer": the
 * browser was started so that it doesn't ask. The others go straight to a printer.
 */
export type PrinterSetup = { mode: "window" | "computer" | "serial" | "usb"; paper: PaperWidth; baud: number; cable: boolean };

const KEY = "df:printer";
export const SPEEDS = [9600, 19200, 38400, 115200];
export const NO_PRINTER: PrinterSetup = { mode: "window", paper: "80", baud: 9600, cable: false };

function createStore<T>(value: T) {
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export function readSetup(raw: string | null): PrinterSetup {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<PrinterSetup> | null;
    if (!saved || !["computer", "serial", "usb"].includes(saved.mode ?? "")) return NO_PRINTER;
    return {
      mode: saved.mode!,
      paper: saved.paper === "58" ? "58" : "80",
      baud: SPEEDS.includes(saved.baud ?? 0) ? saved.baud! : NO_PRINTER.baud,
      cable: saved.cable === true,
    };
  } catch {
    return NO_PRINTER;
  }
}

const setup = createStore<PrinterSetup>(typeof window === "undefined" ? NO_PRINTER : readSetup(window.localStorage.getItem(KEY)));
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => e.key === KEY && setup.set(readSetup(e.newValue)));
}

export const printerSetup = setup.get;
export const usePrinterSetup = () => useSyncExternalStore(setup.subscribe, setup.get, () => NO_PRINTER);
export function savePrinterSetup(next: PrinterSetup): void {
  window.localStorage.setItem(KEY, JSON.stringify(next));
  setup.set(next);
}

/** Slips waiting for the browser's own printing, first one on the page. */
export type PageSlip = { key: string; slip: Slip; restaurant: Restaurant; at: number };
const onPage = createStore<PageSlip[]>([]);
const NONE: PageSlip[] = [];
export const usePageSlip = () => useSyncExternalStore(onPage.subscribe, onPage.get, () => NONE)[0];
export const donePageSlip = (key: string) => onPage.set(onPage.get().filter((x) => x.key !== key));

/** Some phones never say that printing ended; the next slip must not wait for that. */
const GIVE_UP_MS = 5_000;

export function printOnPage(slip: Slip, restaurant: Restaurant): void {
  const now = Date.now();
  onPage.set([...onPage.get().filter((x) => now - x.at < GIVE_UP_MS), { key: crypto.randomUUID(), slip, restaurant, at: now }]);
}

const slipKey = (slip: Slip) => ("bill" in slip ? `bill-${slip.bill.id}` : "order" in slip ? `kot-${slip.order.id}-${slip.station ?? ""}` : slip.kind === "cash" ? `cash-${slip.count.id}` : slip.kind);
const printing = new Set<string>();

/** Prints a slip the way this device is set up. Nothing here needs the internet. */
export async function printSlip(slip: Slip, restaurant: Restaurant): Promise<void> {
  const { mode, paper, baud } = setup.get();
  if (mode === "window" || mode === "computer") return printOnPage(slip, restaurant);
  const key = slipKey(slip);
  // Connecting takes a moment; a second tap meanwhile must not print a second slip.
  if (printing.has(key)) return;
  printing.add(key);
  const id = `print-${key}`;
  toast.loading(t("Printing…"), { id, duration: Infinity, action: undefined, cancel: undefined, description: undefined });
  try {
    await sendJob(mode, slipJob(slipLines(slip, restaurant), paper), baud);
    toast.success(t("Sent to the printer"), { id, duration: 2_500 });
  } catch (err) {
    const missing = err instanceof PrinterError && err.reason === "missing";
    // Stays until someone acts: a lost kitchen ticket is a lost order.
    toast.error("order" in slip ? t("Ticket not printed: {table}", { table: slip.order.tableLabel || `#${slip.order.shortCode}` }) : t("Not printed"), {
      id,
      duration: Infinity,
      description: missing
        ? t("Your printer isn’t connected any more. Switch it on, or choose it again under Printer.")
        : t("The printer doesn’t answer. Is it on, near you, and has paper? Another phone may be printing."),
      action: {
        label: t("Try again"),
        onClick: (e) => {
          // The same message goes on to say how the second try went.
          e.preventDefault();
          void printSlip(slip, restaurant);
        },
      },
      cancel: { label: t("Print window"), onClick: () => printOnPage(slip, restaurant) },
    });
  } finally {
    printing.delete(key);
  }
}
