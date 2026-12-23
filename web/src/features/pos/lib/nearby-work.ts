import { useSyncExternalStore } from "react";
import { aboutIds, assertSendable, opId, type Op } from "@/features/pos/lib/outbox";
import { kvGet, kvSet } from "@/lib/offline/db";

/**
 * Work other devices here have done that the server may not know yet. Kept on
 * this device too, so a reload in the middle of an outage doesn't lose sight of it.
 */
export type Nearby = { devices: number; ops: Op[] };
const EMPTY: Nearby = { devices: 0, ops: [] };
const KINDS = new Set<Op["kind"]>(["order", "bill", "pay", "move", "close", "status", "start", "call"]);
const KEEP_MS = 12 * 60 * 60 * 1000;

let state = EMPTY;
let place = "";
const listeners = new Set<() => void>();

function set(next: Partial<Nearby>) {
  state = { ...state, ...next };
  if (next.ops && place) void kvSet(`nearby:${place}`, next.ops);
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useNearby = (): Nearby => useSyncExternalStore(subscribe, () => state, () => EMPTY);
export const nearbyOps = (): Op[] => state.ops;
export const setDevices = (devices: number) => void (devices !== state.devices && set({ devices }));

let reading: Promise<void> = Promise.resolve();
/** One restaurant and one person at a time. */
export function openNearby(restaurantId: string, uid: string): Promise<void> {
  const next = `${restaurantId}:${uid}`;
  if (place === next) return reading;
  place = next;
  // Not through set(): that would write the empty list over the saved one.
  state = { ...state, ops: [] };
  for (const listener of listeners) listener();
  reading = (async () => {
    const saved = (await kvGet<Op[]>(`nearby:${next}`)) ?? [];
    if (place !== next) return;
    const recent = saved.filter((op) => Date.now() - Date.parse(op.at) < KEEP_MS);
    const known = new Set(state.ops.map(opId));
    if (recent.length) set({ ops: [...recent.filter((op) => !known.has(opId(op))), ...state.ops] });
  })();
  return reading;
}

/** Read back from this device first, so a bill never leaves without its orders. */
export async function nearbyFor(op: Op): Promise<Op[]> {
  await openNearby(op.restaurantId, op.uid);
  return state.ops;
}

/** Another device's word is checked like anything from outside. null: not usable. */
export function readOp(raw: unknown, restaurantId: string): Op | null {
  if (!raw || typeof raw !== "object") return null;
  const op = { ...(raw as Op) };
  delete op.seq;
  delete op.tries;
  delete op.stuck;
  if (!KINDS.has(op.kind) || op.restaurantId !== restaurantId || typeof op.uid !== "string" || Number.isNaN(Date.parse(op.at))) return null;
  try {
    if (!aboutIds(op).every((id) => typeof id === "string" && id)) return null;
    // A bill without its amounts is what a waiter's device gets.
    if (op.kind === "order" || (op.kind === "bill" && op.bill.lineItems.length)) assertSendable(op);
    return op;
  } catch {
    return null;
  }
}

export function addNearby(op: Op) {
  if (!state.ops.some((x) => opId(x) === opId(op))) set({ ops: [...state.ops, op] });
}

export function dropNearby(ids: ReadonlySet<string>) {
  if (state.ops.some((op) => ids.has(opId(op)))) set({ ops: state.ops.filter((op) => !ids.has(opId(op))) });
}

/**
 * With internet again: what to forget. Orders and bills go once the server has
 * them; the rest once no device still holds it, or what it is about is saved.
 */
export function finished(ops: Op[], held: ReadonlySet<string>, saved: ReadonlySet<string>): Set<string> {
  const isMain = (op: Op) => op.kind === "order" || op.kind === "bill";
  const main = (op: Op) => (op.kind === "bill" ? op.bill.id : op.kind === "order" ? op.order.id : "");
  const left = new Set(ops.filter((op) => isMain(op) && !saved.has(main(op))).map(main));
  return new Set(ops.filter((op) => (isMain(op) ? !left.has(main(op)) : !held.has(opId(op)) && !aboutIds(op).some((id) => left.has(id)))).map(opId));
}
