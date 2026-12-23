import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { assertSendable, billPayload, canStep, neededFirst, orderPayload, type Op, type OpWork } from "@/features/pos/lib/outbox";
import { nearbyFor } from "@/features/pos/lib/nearby-work";
import { OwnerApiError, ownerFetch } from "@/lib/owner/api-client";
import { isOfflineError, isOnline, reach, setOnline } from "@/lib/offline/connection";
import { hasDevice, outboxAdd, outboxAddNumbered, outboxAll, outboxPut, outboxRemove, saveDevice } from "@/lib/offline/db";
import { getAccessToken } from "@/lib/supabase/client";
import { getErrorMessage } from "@/lib/supabase/errors";
import { getOwnerOrder, updateOrderStatus } from "@/lib/supabase/orders";
import { finishServiceCall } from "@/lib/supabase/service-calls";
import { t } from "@/lib/i18n/owner";
import type { Bill } from "@/types";

/** Work saved on this device, for everyone who shows or adds to it. */
export type Outbox = {
  /** Waiting, oldest first; includes refused ones (`stuck`). */
  ops: Op[];
  /** Sent, but the screen's data doesn't include them yet. */
  sent: Op[];
  sending: boolean;
  /** Nothing can be sent until this is put right, e.g. signed out. */
  blocked: string | null;
};

const EMPTY: Outbox = { ops: [], sent: [], sending: false, blocked: null };
let state = EMPTY;
let uid: string | null = null;
const listeners = new Set<() => void>();
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("mymenu-outbox");

function set(next: Partial<Outbox>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useOutbox = (): Outbox => useSyncExternalStore(subscribe, () => state, () => EMPTY);
/** What other devices here should know about. */
export const sharedOps = (): Op[] => [...state.sent, ...waitingOps()];
export const onOutbox = (listener: () => void): (() => void) => {
  const stop = subscribe(listener);
  return () => void stop();
};
export const waitingOps = (): Op[] => state.ops.filter((op) => !op.stuck);

async function reload(elsewhere = false) {
  const mine = (await outboxAll<Op>().catch((): Op[] => [])).filter((op) => op.uid === uid);
  // Another tab sent these: keep showing them until this tab's lists have them.
  const gone = elsewhere ? state.ops.filter((op) => !mine.some((x) => x.seq === op.seq)) : [];
  set({ ops: mine, ...(gone.length ? { sent: [...state.sent, ...gone] } : {}) });
}
async function changed() {
  await reload();
  tabs?.postMessage("changed");
}

/** Shows this person's waiting work; another account's stays put until they return. */
export function openOutbox(forUid: string): () => void {
  if (uid !== forUid) set(EMPTY);
  uid = forUid;
  void reload().then(() => flush());
  const onTab = () => void reload(true);
  tabs?.addEventListener("message", onTab);
  return () => tabs?.removeEventListener("message", onTab);
}

/** The live lists were loaded after these were sent, so they now include them. */
export function forgetSent(ops: Op[]) {
  if (ops.length) set({ sent: state.sent.filter((op) => !ops.includes(op)) });
}

const SAVE_FAILED = "This couldn’t be saved on this device. Check that the browser isn’t in private mode and has free space.";

/** Saves work on this device. Resolves only when it would survive a power cut. */
export async function queue(restaurantId: string, work: OpWork): Promise<Op> {
  const op: Op = { uid: uid!, restaurantId, at: new Date().toISOString(), ...work };
  assertSendable(op);
  try {
    await outboxAdd(op);
  } catch {
    throw new Error(SAVE_FAILED);
  }
  await changed();
  if (isOnline()) void flush();
  return op;
}

/** Same, for bills: takes this device’s next numbers in the same step, and saves all of them or none. */
export async function queueBills(
  restaurantId: string,
  fyKey: string,
  of: Pick<Extract<Op, { kind: "bill" }>, "orderIds" | "orderType" | "partIds">,
  count: number,
  make: (numbered: { device: number; number: number; fyKey: string }, at: string, index: number) => Bill,
): Promise<Bill[]> {
  const at = new Date().toISOString();
  const build = (device: number, number: number, index: number): Extract<Op, { kind: "bill" }> => ({
    uid: uid!,
    restaurantId,
    at,
    kind: "bill",
    ...of,
    device,
    number,
    fyKey,
    bill: make({ device, number, fyKey }, at, index),
  });
  for (let i = 0; i < count; i++) assertSendable(build(1, 1, i));
  let ops: Extract<Op, { kind: "bill" }>[] | undefined;
  try {
    ops = await outboxAddNumbered(restaurantId, fyKey, count, build);
  } catch {
    throw new Error(SAVE_FAILED);
  }
  if (!ops) throw new Error("This device isn’t ready to bill without internet yet. Open Tables once while connected.");
  await changed();
  if (isOnline()) void flush();
  return ops.map((op) => op.bill);
}

/** Signing out needs a sign-in to send the rest, so it waits. Says so when it must. */
export function keepsUnsentWork(): boolean {
  if (!waitingOps().length) return false;
  toast.error(t("Some orders or bills aren’t sent yet. Connect to the internet and wait for them before signing out."));
  return true;
}

let registering: Promise<void> | null = null;
/** While online: get this browser its own bill numbers and ask to keep its storage. */
export function prepareDevice(restaurantId: string): Promise<void> {
  registering ??= (async () => {
    try {
      if (!(await hasDevice(restaurantId))) {
        const { device } = await reach((signal) =>
          ownerFetch<{ device: number }>("/api/pos/device", { method: "POST", body: JSON.stringify({ restaurantId }), signal }),
        );
        await saveDevice(restaurantId, device);
      }
      await navigator.storage?.persist?.();
    } catch {
      // Tried again on the next visit; billing offline explains itself meanwhile.
    } finally {
      registering = null;
    }
  })();
  return registering;
}

/** Sends one piece of work. Every kind can be sent twice without harm. */
async function send(op: Op, signal: AbortSignal): Promise<void> {
  const post = (path: string, body: unknown) => ownerFetch(path, { method: "POST", body: JSON.stringify(body), signal });
  const { restaurantId } = op;
  switch (op.kind) {
    case "order":
      await post("/api/pos/orders", orderPayload(op));
      return;
    case "bill":
      await post("/api/pos/offline-bill", billPayload(op));
      return;
    case "pay":
      await post(`/api/billing/bills/${op.billId}/status`, { status: "paid", paymentMode: op.mode, payments: op.payments, takenAt: op.at });
      return;
    case "move":
      await post("/api/pos/table", { restaurantId, action: "move", orderIds: op.orderIds, toTableId: op.toTableId });
      return;
    case "close":
      await post("/api/pos/table", { restaurantId, action: "close", orderIds: op.orderIds, reason: op.reason });
      return;
    case "status": {
      if (op.to === "cancelled") {
        await post("/api/pos/table", { restaurantId, action: "cancel", orderIds: [op.orderId], reason: op.reason });
        return;
      }
      const order = await getOwnerOrder(op.orderId);
      // Gone further on another device: nothing left to do.
      if (order && canStep(order.status, op.to)) await updateOrderStatus(order, op.to);
      return;
    }
    case "start":
      await post("/api/pos/table", { restaurantId, action: "start", orderIds: [op.orderId] });
      return;
    case "call":
      await finishServiceCall(op.callId);
      return;
  }
}

/** Money and food are never dropped by themselves; a table move may be. */
const MATTERS = new Set<Op["kind"]>(["order", "bill", "pay"]);
/** About five minutes of a broken server before a person is asked to look. */
const MAX_TRIES = 20;

/** What the op is, in the owner's words. */
export function describeOp(op: Op): string {
  switch (op.kind) {
    case "order":
      return t("Order for {table}", { table: op.order.customerName || op.order.tableLabel });
    case "bill":
      return t("Bill {number}", { number: op.bill.billLabel });
    case "pay":
      return t("Payment for bill {number}", { number: op.billLabel });
    case "move":
      return t("Move to {table}", { table: op.tableLabel });
    case "close":
      return t("Table closed");
    default:
      return t("Order update");
  }
}

/** Sends everything waiting, in order, from one tab at a time. */
export async function flush(): Promise<void> {
  if (!uid || state.sending || !waitingOps().length) return;
  let finished = false;
  const work = async () => {
    set({ sending: true });
    let delivered = 0;
    try {
      for (;;) {
        await reload();
        const op = waitingOps()[0];
        if (!op) {
          finished = true;
          break;
        }
        try {
          await reach(async (signal) => {
            if (!(await getAccessToken())) throw new OwnerApiError("Sign in again to save what’s waiting.", 401);
            for (const first of neededFirst(op, await nearbyFor(op))) {
              // Refused, it is that device's to sort out; this work is still sent.
              await send(first, signal).catch((err) => {
                if (isOfflineError(err)) throw err;
              });
            }
            await send(op, signal);
          }, 20_000);
        } catch (err) {
          if (isOfflineError(err)) return;
          const status = err instanceof OwnerApiError ? err.status : 400;
          if (status === 401 || status === 403) {
            set({ blocked: getErrorMessage(err) });
            return;
          }
          const tries = (op.tries ?? 0) + 1;
          if ((status >= 500 || status === 429) && tries < MAX_TRIES) {
            await outboxPut({ ...op, tries });
            return;
          }
          if (MATTERS.has(op.kind)) await outboxPut({ ...op, tries, stuck: getErrorMessage(err) });
          else {
            await outboxRemove(op.seq!);
            toast.warning(t("Changed on another device meanwhile, so this was skipped: {what}", { what: describeOp(op) }));
          }
          continue;
        }
        // On screen it stays applied until the lists are loaded again.
        set({ sent: [...state.sent, op], blocked: null });
        await outboxRemove(op.seq!);
        delivered++;
      }
      if (delivered && !state.ops.length) toast.success(t("Back online. Everything is saved."));
    } finally {
      set({ sending: false });
      await changed();
    }
  };
  if (navigator.locks) await navigator.locks.request("mymenu-outbox", { ifAvailable: true }, async (lock) => (lock ? work() : undefined));
  else await work();
  // Added while the last piece was on its way.
  if (finished && waitingOps().length) await flush();
}

export async function retryStuck(): Promise<void> {
  for (const op of state.ops) if (op.stuck) await outboxPut({ ...op, stuck: undefined, tries: 0 });
  set({ blocked: null });
  await changed();
  await flush();
}

export async function dropOp(op: Op): Promise<void> {
  await outboxRemove(op.seq!);
  await changed();
}

/** The connection, as soon as the browser itself notices. */
export function watchConnection(onBack: () => void): () => void {
  const lost = () => setOnline(false);
  window.addEventListener("offline", lost);
  window.addEventListener("online", onBack);
  return () => {
    window.removeEventListener("offline", lost);
    window.removeEventListener("online", onBack);
  };
}
