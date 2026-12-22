import { ASK_IF_DONE } from "@/features/printing/lib/escpos";

/**
 * Talks to a receipt printer from the browser: Web Serial for Bluetooth and
 * COM-port printers, WebUSB for a cable. Only the parts used here are typed.
 */
interface Port {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  forget?(): Promise<void>;
  getInfo(): { bluetoothServiceClassId?: number | string };
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}
interface UsbInterface {
  interfaceNumber: number;
  alternate: { interfaceClass: number; endpoints: Array<{ endpointNumber: number; direction: "in" | "out"; type: string }> };
}
interface UsbPrinter {
  opened: boolean;
  configuration: { interfaces: UsbInterface[] } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  forget?(): Promise<void>;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<{ status: string }>;
}
interface Hardware {
  serial?: { getPorts(): Promise<Port[]>; requestPort(): Promise<Port> };
  usb?: { getDevices(): Promise<UsbPrinter[]>; requestDevice(options: { filters: Array<{ classCode: number }> }): Promise<UsbPrinter> };
}

export type DeviceKind = "serial" | "usb";
/** "missing": this browser no longer knows the printer. "silent": it knows it, but gets no answer. */
export class PrinterError extends Error {
  constructor(readonly reason: "missing" | "silent") {
    super(reason);
    this.name = "PrinterError";
  }
}

const hardware = () => navigator as unknown as Hardware;
const PRINTERS = { filters: [{ classCode: 7 }, { classCode: 255 }] };
const CONNECT_MS = 20_000;
/** A stuck printer (off, or out of paper) stops accepting data. */
const CHUNK_MS = 15_000;
const CHUNK = 1024;

export const onWindows = () => /Windows/.test(navigator.userAgent);
/** Windows keeps USB printers for itself, so a page can't reach them there. */
export const canUse = (kind: DeviceKind) => (kind === "usb" ? Boolean(hardware().usb) && !onWindows() : Boolean(hardware().serial));

const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const within = <T,>(work: Promise<T>, ms: number) =>
  Promise.race([work, pause(ms).then((): never => {
    throw new PrinterError("silent");
  })]);

/** Shows the browser's list. Null when the person closes it. The printer picked before is forgotten. */
export async function chooseDevice(kind: DeviceKind): Promise<{ cable: boolean } | null> {
  const { serial, usb } = hardware();
  try {
    if (kind === "usb") {
      const before = await usb!.getDevices();
      const device = await usb!.requestDevice(PRINTERS);
      await Promise.all(before.filter((x) => x !== device).map((x) => x.forget?.()));
      return { cable: true };
    }
    const before = await serial!.getPorts();
    const port = await serial!.requestPort();
    await Promise.all(before.filter((x) => x !== port).map((x) => x.forget?.()));
    return { cable: port.getInfo().bluetoothServiceClassId === undefined };
  } catch (err) {
    if ((err as DOMException)?.name === "NotFoundError") return null;
    throw err;
  }
}

/**
 * Connects, sends one slip and lets go again: a small Bluetooth printer accepts
 * one phone at a time, and this way the whole staff can share it.
 */
export async function sendJob(kind: DeviceKind, job: Uint8Array, baud: number): Promise<void> {
  const send = () => (kind === "usb" ? sendUsb(job) : sendSerial(job, baud));
  // Two tabs of the app must not talk at once.
  await (navigator.locks ? navigator.locks.request("mymenu-printer", send) : send());
}

function chunks(job: Uint8Array): Uint8Array[] {
  return Array.from({ length: Math.ceil(job.length / CHUNK) }, (_, i) => job.slice(i * CHUNK, (i + 1) * CHUNK));
}

async function sendSerial(job: Uint8Array, baud: number): Promise<void> {
  const [port] = (await hardware().serial?.getPorts()) ?? [];
  if (!port) throw new PrinterError("missing");
  const opening = port.open({ baudRate: baud });
  try {
    await within(opening, CONNECT_MS);
  } catch {
    // If it does open later, don't keep it from the next try or another phone.
    void opening.then(() => port.close()).catch(() => {});
    throw new PrinterError("silent");
  }
  const writer = port.writable!.getWriter();
  const reader = port.readable?.getReader();
  try {
    for (const chunk of chunks(job)) await within(writer.write(chunk), CHUNK_MS);
    // Hanging up early can lose the end of the slip, so wait for its answer. Many cheap printers never give one.
    await within(writer.write(ASK_IF_DONE), CHUNK_MS);
    await Promise.race([reader?.read().catch(() => {}), pause(2_000)]);
  } catch {
    void writer.abort().catch(() => {});
    throw new PrinterError("silent");
  } finally {
    await Promise.race([reader?.cancel().catch(() => {}), pause(1_000)]);
    reader?.releaseLock();
    writer.releaseLock();
    await Promise.race([port.close().catch(() => {}), pause(3_000)]);
  }
}

async function sendUsb(job: Uint8Array): Promise<void> {
  const [device] = (await hardware().usb?.getDevices()) ?? [];
  // A USB printer that is unplugged or off is not in the list either.
  if (!device) throw new PrinterError("missing");
  try {
    await within(device.open(), CONNECT_MS);
    if (!device.configuration) await device.selectConfiguration(1);
    const out = (x: UsbInterface) => x.alternate.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
    const all = device.configuration?.interfaces.filter(out) ?? [];
    const target = all.find((x) => x.alternate.interfaceClass === 7) ?? all[0];
    if (!target) throw new PrinterError("silent");
    await device.claimInterface(target.interfaceNumber);
    for (const chunk of chunks(job)) {
      const { status } = await within(device.transferOut(out(target)!.endpointNumber, chunk), CHUNK_MS);
      if (status !== "ok") throw new PrinterError("silent");
    }
  } catch {
    throw new PrinterError("silent");
  } finally {
    await Promise.race([device.close().catch(() => {}), pause(3_000)]);
  }
}
