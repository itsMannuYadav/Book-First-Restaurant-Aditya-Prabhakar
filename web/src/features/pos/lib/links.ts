import { opId, withoutMoney } from "@/features/pos/lib/outbox";
import { addNearby, dropNearby, finished, nearbyOps, openNearby, readOp, setDevices } from "@/features/pos/lib/nearby-work";
import { onOutbox, sharedOps, waitingOps } from "@/features/pos/lib/sync";
import { isOnline, onConnection } from "@/lib/offline/connection";
import { lastNote, notesAfter, onNote, savedAlready, say, type Note } from "@/lib/supabase/device-links";

/**
 * Direct lines between the devices of one restaurant, over its own Wi-Fi. They
 * are made while there is internet and stay up when it goes. No outside server
 * is named, so nothing can travel further than the local network.
 */
type Link = { pc: RTCPeerConnection; line?: RTCDataChannel; billing: boolean; has: Set<string>; told: Set<string> };

const LISTEN_MS = 30_000;
/** Right after calling out, answers are close. */
const LISTEN_SOON_MS = 2_500;
const SOON_FOR_MS = 25_000;
const TIDY_MS = 15_000;
/** Devices on another network never get through. */
const GIVE_UP_MS = 25_000;
const MAX_LINKS = 24;

const gathered = (pc: RTCPeerConnection) =>
  new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const timer = window.setTimeout(resolve, 2_000);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      window.clearTimeout(timer);
      resolve();
    });
  });

export function linkDevices(restaurantId: string, uid: string): () => void {
  if (typeof RTCPeerConnection === "undefined") return () => {};
  // Per tab: two tabs share their saved work, and the same work twice does no harm.
  const me = crypto.randomUUID();
  const links = new Map<string, Link>();
  let stopped = false;
  let heardUpTo = -1;
  let soonUntil = 0;
  let timer = 0;
  let callTimer = 0;
  let listening = false;
  let goneOnce = new Set<string>();

  const count = () => setDevices([...links.values()].filter((l) => l.line?.readyState === "open").length);

  function drop(id: string, link: Link) {
    if (links.get(id) !== link) return;
    const worked = Boolean(link.line);
    links.delete(id);
    link.pc.close();
    count();
    if (worked) callSoon();
  }

  function share(link: Link) {
    const { line } = link;
    if (line?.readyState !== "open") return;
    const ops = sharedOps().filter((op) => op.restaurantId === restaurantId);
    try {
      for (const op of ops) {
        const id = opId(op);
        if (link.told.has(id)) continue;
        line.send(JSON.stringify({ op: link.billing ? op : withoutMoney(op) }));
        link.told.add(id);
      }
      // What the server has isn't held any more, whichever page is open here.
      line.send(JSON.stringify({ has: waitingOps().map(opId) }));
    } catch {
      // The line just went; the next one starts from the beginning.
    }
  }

  function connect(id: string, link: Link, line: RTCDataChannel) {
    line.onopen = () => {
      link.line = line;
      count();
      share(link);
    };
    line.onclose = () => drop(id, link);
    line.onmessage = (event) => {
      let message: { op?: unknown; has?: unknown };
      try {
        message = JSON.parse(String(event.data)) as typeof message;
      } catch {
        return;
      }
      if (message.op) {
        const op = readOp(message.op, restaurantId);
        if (op) addNearby(op);
      } else if (Array.isArray(message.has)) {
        link.has = new Set(message.has.map(String));
      }
    };
  }

  function open(id: string, billing: boolean): Link {
    const old = links.get(id);
    if (old) {
      links.delete(id);
      old.pc.close();
    }
    const pc = new RTCPeerConnection({ iceServers: [] });
    const link: Link = { pc, billing, has: new Set(), told: new Set() };
    links.set(id, link);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") drop(id, link);
    };
    window.setTimeout(() => {
      if (!link.line) drop(id, link);
    }, GIVE_UP_MS);
    return link;
  }

  async function answer(note: Note) {
    const { from, kind, billing } = note;
    if (kind === "hello") {
      // Linked already. Starting over would close a good line, and that calls everyone again.
      if (links.has(from)) return;
      // One side calls, or both would at once.
      if (me > from) return void (note.to ? undefined : await say(restaurantId, me, from, "hello"));
      if (links.size >= MAX_LINKS) return;
      const link = open(from, billing);
      connect(from, link, link.pc.createDataChannel("work"));
      await link.pc.setLocalDescription();
      await gathered(link.pc);
      await say(restaurantId, me, from, "offer", link.pc.localDescription!.sdp);
    } else if (kind === "offer") {
      const link = open(from, billing);
      link.pc.ondatachannel = (event) => connect(from, link, event.channel);
      await link.pc.setRemoteDescription({ type: "offer", sdp: note.body });
      await link.pc.setLocalDescription();
      await gathered(link.pc);
      await say(restaurantId, me, from, "answer", link.pc.localDescription!.sdp);
    } else {
      const link = links.get(from);
      if (link?.pc.signalingState === "have-local-offer") await link.pc.setRemoteDescription({ type: "answer", sdp: note.body });
    }
  }

  async function listen() {
    window.clearTimeout(timer);
    if (stopped || listening) return;
    listening = true;
    try {
      if (isOnline() && heardUpTo >= 0) {
        const notes = await notesAfter(restaurantId, heardUpTo, me);
        for (const note of notes) {
          heardUpTo = Math.max(heardUpTo, note.id);
          soonUntil = Date.now() + SOON_FOR_MS;
          if (!stopped) await answer(note).catch(() => {});
        }
      }
    } catch {
      // The next round tries again.
    } finally {
      listening = false;
      if (!stopped) timer = window.setTimeout(() => void listen(), Date.now() < soonUntil ? LISTEN_SOON_MS : LISTEN_MS);
    }
  }

  /** Tells everyone this device is here. */
  async function call() {
    if (stopped || !isOnline()) return;
    if (heardUpTo < 0) heardUpTo = await lastNote(restaurantId);
    await say(restaurantId, me, "", "hello");
    soonUntil = Date.now() + SOON_FOR_MS;
    void listen();
  }
  function callSoon() {
    window.clearTimeout(callTimer);
    // Not all at the same moment after the Wi-Fi was off.
    if (!stopped) callTimer = window.setTimeout(() => void call().catch(() => {}), 2_000 + Math.random() * 4_000);
  }

  /** Twice in a row, so the lists on screen have had time to include it. */
  async function tidy() {
    const ops = nearbyOps();
    if (!ops.length || !isOnline()) return void (goneOnce = new Set());
    const saved = await savedAlready(
      ops.flatMap((op) => (op.kind === "order" ? [op.order.id] : [])),
      ops.flatMap((op) => (op.kind === "bill" ? [{ id: op.bill.id, orderIds: op.orderIds, hidden: !op.bill.lineItems.length }] : [])),
    );
    if (stopped) return;
    const held = new Set([...links.values()].flatMap((l) => [...l.has]));
    const gone = finished(nearbyOps(), held, saved);
    dropNearby(new Set([...gone].filter((id) => goneOnce.has(id))));
    goneOnce = gone;
  }

  const stops: Array<() => void> = [
    onOutbox(() => {
      for (const link of links.values()) share(link);
    }),
    onConnection((online) => online && callSoon()),
  ];
  const tidying = window.setInterval(() => void tidy().catch(() => {}), TIDY_MS);
  void openNearby(restaurantId, uid);
  lastNote(restaurantId)
    .then((id) => {
      if (stopped) return;
      heardUpTo = id;
      stops.push(onNote(restaurantId, () => void listen()));
      return call();
    })
    .catch(() => {
      // Its SQL hasn't run, or no internet yet: then the connection coming back calls.
    });

  return () => {
    stopped = true;
    window.clearTimeout(timer);
    window.clearTimeout(callTimer);
    window.clearInterval(tidying);
    for (const stop of stops) stop();
    for (const link of links.values()) link.pc.close();
    links.clear();
    setDevices(0);
  };
}
