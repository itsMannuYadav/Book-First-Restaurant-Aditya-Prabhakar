/**
 * Small cartoon sounds for the guest menu, made with Web Audio so there are
 * no files to download on a slow restaurant connection.
 *
 * Browsers only allow sound after a tap. A sound that can't start straight
 * away is dropped rather than played late, at a moment it no longer fits.
 */
import { useSyncExternalStore } from "react";

const SOUND_KEY = "df:menu-sound";
/** A sound may start this late (the first tap wakes the audio up). */
const MAX_LATE_MS = 600;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled: boolean | null = null;
const listeners = new Set<() => void>();

function isOn(): boolean {
  if (enabled === null) {
    try {
      enabled = window.localStorage.getItem(SOUND_KEY) !== "off";
    } catch {
      enabled = true;
    }
  }
  return enabled;
}

export function setMenuSound(on: boolean): void {
  enabled = on;
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
  listeners.forEach((fn) => fn());
}

/** Whether menu sounds are on; on by default. */
export function useMenuSound(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isOn,
    () => true,
  );
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    const limiter = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = 0.4;
    master.connect(limiter).connect(ctx.destination);
  }
  return master ? { ctx, out: master } : null;
}

type Player = (c: AudioContext, out: AudioNode, at: number) => void;

function play(player: Player, vibration?: number | number[]): void {
  if (typeof window === "undefined" || !isOn()) return;
  if (vibration && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(vibration);
  const a = audio();
  if (!a) return;
  if (a.ctx.state === "running") {
    player(a.ctx, a.out, a.ctx.currentTime + 0.01);
    return;
  }
  const asked = Date.now();
  void a.ctx
    .resume()
    .then(() => {
      if (Date.now() - asked < MAX_LATE_MS) player(a.ctx, a.out, a.ctx.currentTime + 0.01);
    })
    .catch(() => {});
}

/** One note with a quick attack and a natural fade, optionally sliding. */
function note(
  c: AudioContext,
  out: AudioNode,
  at: number,
  freq: number,
  length: number,
  { type = "triangle", volume = 0.5, slideTo }: { type?: OscillatorType; volume?: number; slideTo?: number } = {},
) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** The "wah" of a muted trombone: a buzzy note whose filter opens and closes. */
function wah(c: AudioContext, out: AudioNode, at: number, from: number, to: number, length: number) {
  const osc = c.createOscillator();
  const wobble = c.createOscillator();
  const wobbleDepth = c.createGain();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.linearRampToValueAtTime(to, at + length);
  wobble.frequency.value = 6;
  wobbleDepth.gain.setValueAtTime(0, at);
  wobbleDepth.gain.linearRampToValueAtTime(length > 0.4 ? 11 : 3, at + length * 0.6);
  wobble.connect(wobbleDepth).connect(osc.frequency);
  filter.type = "lowpass";
  filter.Q.value = 7;
  filter.frequency.setValueAtTime(320, at);
  filter.frequency.linearRampToValueAtTime(1500, at + length * 0.35);
  filter.frequency.linearRampToValueAtTime(260, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(0.42, at + 0.04);
  gain.gain.setValueAtTime(0.42, at + length * 0.6);
  gain.gain.linearRampToValueAtTime(0.0001, at + length);
  osc.connect(filter).connect(gain).connect(out);
  for (const o of [osc, wobble]) {
    o.start(at);
    o.stop(at + length + 0.02);
  }
}

/** Filtered noise: a whoosh, or oil sizzling in a pan. */
function hiss(c: AudioContext, out: AudioNode, at: number, length: number, from: number, to: number, volume: number) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();
  src.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(volume, at + length * 0.3);
  gain.gain.linearRampToValueAtTime(0.0001, at + length);
  src.connect(filter).connect(gain).connect(out);
  src.start(at);
}

const HAPPY_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export const menuSounds = {
  /** A pop and three rising notes. Each dish starts higher, so a growing basket sounds happier. */
  add(count = 1) {
    const start = Math.min(Math.max(count, 1) - 1, HAPPY_SCALE.length - 4);
    play((c, out, at) => {
      note(c, out, at, 280, 0.07, { type: "sine", volume: 0.6, slideTo: 900 });
      [0, 1, 3].forEach((step, i) =>
        note(c, out, at + 0.06 + i * 0.075, HAPPY_SCALE[start + step], 0.28, { volume: 0.42 }),
      );
    }, 12);
  },
  /** The dish is put away: a short, sorry "wah wah waaah". */
  remove() {
    play((c, out, at) => {
      wah(c, out, at, 311, 305, 0.2);
      wah(c, out, at + 0.22, 294, 288, 0.2);
      wah(c, out, at + 0.44, 277, 196, 0.75);
    }, [30, 40, 60]);
  },
  /** The whole basket is emptied: the full sad trombone, with a sniff. */
  clear() {
    play((c, out, at) => {
      wah(c, out, at, 349, 345, 0.26);
      wah(c, out, at + 0.28, 330, 326, 0.26);
      wah(c, out, at + 0.56, 311, 307, 0.26);
      wah(c, out, at + 0.84, 294, 175, 1.2);
      hiss(c, out, at + 2.1, 0.16, 1800, 3600, 0.25);
      hiss(c, out, at + 2.32, 0.2, 1800, 4200, 0.25);
    }, [30, 40, 30, 40, 90]);
  },
  /** Put back: a springy "boing" into a cheer. */
  restore() {
    play((c, out, at) => {
      note(c, out, at, 196, 0.2, { type: "sine", volume: 0.6, slideTo: 784 });
      [659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
        note(c, out, at + 0.16 + i * 0.07, f, 0.32, { volume: 0.4 }),
      );
    }, [15, 30, 15]);
  },
  /** The order leaves for the kitchen. */
  sent() {
    play((c, out, at) => {
      hiss(c, out, at, 0.45, 500, 3800, 0.4);
      note(c, out, at + 0.36, 1046.5, 0.5, { type: "sine", volume: 0.4 });
      note(c, out, at + 0.48, 1567.98, 0.7, { type: "sine", volume: 0.4 });
    }, 25);
  },
  /** The kitchen said yes: counter bell, then the pan starts sizzling. */
  cooking() {
    play((c, out, at) => {
      for (const when of [0, 0.2]) {
        note(c, out, at + when, 2093, 0.7, { type: "sine", volume: 0.3 });
        note(c, out, at + when, 5274, 0.3, { type: "sine", volume: 0.08 });
      }
      hiss(c, out, at + 0.45, 1.1, 5200, 6800, 0.22);
    }, [20, 60, 20]);
  },
  /** Food is coming: a little fanfare. */
  ready() {
    play((c, out, at) => {
      [523.25, 523.25, 523.25].forEach((f, i) => note(c, out, at + i * 0.11, f, 0.16, { volume: 0.4 }));
      [523.25, 659.25, 783.99, 1046.5].forEach((f) => note(c, out, at + 0.36, f, 0.9, { volume: 0.26 }));
    }, [40, 60, 40, 60, 140]);
  },
  /** Served and done. */
  enjoy() {
    play((c, out, at) => {
      [783.99, 659.25, 783.99, 1046.5].forEach((f, i) =>
        note(c, out, at + i * 0.14, f, 0.5, { type: "sine", volume: 0.38 }),
      );
    }, 20);
  },
  /** The restaurant couldn't take it. Soft: not a moment for jokes. */
  sorry() {
    play((c, out, at) => {
      note(c, out, at, 392, 0.4, { type: "sine", volume: 0.35 });
      note(c, out, at + 0.26, 311, 0.7, { type: "sine", volume: 0.35 });
    });
  },
};
