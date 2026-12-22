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
    master.gain.value = 0.58;
    master.connect(limiter).connect(ctx.destination);
  }
  return master ? { ctx, out: master } : null;
}

/** The sound playing now; the next one hushes it, so a cry never talks over a cheer. */
let current: GainNode | null = null;

function start(player: Player, a: { ctx: AudioContext; out: GainNode }) {
  const now = a.ctx.currentTime;
  if (current) {
    current.gain.setValueAtTime(1, now);
    current.gain.linearRampToValueAtTime(0, now + 0.05);
  }
  current = a.ctx.createGain();
  current.connect(a.out);
  player(a.ctx, current, now + 0.01);
}

type Player = (c: AudioContext, out: AudioNode, at: number) => void;

let startedCount = 0;

/** Goes up with every sound except touches, to tell if a press had its own. */
export function soundsStarted(): number {
  return startedCount;
}

/** `soft` sounds play along with whatever is on, instead of hushing it. */
function play(player: Player, vibration?: number | number[], soft = false): void {
  if (typeof window === "undefined" || !isOn()) return;
  if (!soft) startedCount++;
  if (vibration && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(vibration);
  const a = audio();
  if (!a) return;
  const begin = () => {
    if (soft) player(a.ctx, a.out, a.ctx.currentTime + 0.003);
    else start(player, a);
  };
  if (a.ctx.state === "running") {
    begin();
    return;
  }
  const asked = Date.now();
  void a.ctx
    .resume()
    .then(() => {
      if (Date.now() - asked < MAX_LATE_MS) begin();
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

type Vowel = [number, number, number];
/** Mouth shapes: where the voice is loudest for each vowel. */
const OO: Vowel = [380, 900, 2700];
const AH: Vowel = [950, 1500, 3100];
const EH: Vowel = [650, 2100, 3000];

/**
 * A little cartoon voice. `pitch` and `mouth` are [seconds from start, value]
 * points it glides between, so "waaah" and "woo-hoo!" are just two lists.
 */
function voice(
  c: AudioContext,
  out: AudioNode,
  at: number,
  length: number,
  pitch: Array<[number, number]>,
  mouth: Array<[number, Vowel]>,
  { volume = 0.5, wobble = 0, wobbleRate = 6 }: { volume?: number; wobble?: number; wobbleRate?: number } = {},
) {
  const osc = c.createOscillator();
  const lfo = c.createOscillator();
  const lfoDepth = c.createGain();
  const gain = c.createGain();
  osc.type = "sawtooth";
  pitch.forEach(([t, f], i) =>
    i ? osc.frequency.exponentialRampToValueAtTime(f, at + t) : osc.frequency.setValueAtTime(f, at),
  );
  lfo.frequency.value = wobbleRate;
  lfoDepth.gain.setValueAtTime(0, at);
  lfoDepth.gain.linearRampToValueAtTime(wobble, at + length * 0.5);
  lfo.connect(lfoDepth).connect(osc.frequency);
  [1, 0.7, 0.25].forEach((level, band) => {
    const formant = c.createBiquadFilter();
    const amount = c.createGain();
    formant.type = "bandpass";
    formant.Q.value = 5 + band * 3;
    mouth.forEach(([t, v], i) =>
      i
        ? formant.frequency.linearRampToValueAtTime(v[band], at + t)
        : formant.frequency.setValueAtTime(v[band], at),
    );
    amount.gain.value = level * 2.2;
    osc.connect(formant).connect(amount).connect(gain);
  });
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.04, length * 0.3));
  gain.gain.setValueAtTime(volume, at + length * 0.7);
  gain.gain.linearRampToValueAtTime(0.0001, at + length);
  gain.connect(out);
  for (const o of [osc, lfo]) {
    o.start(at);
    o.stop(at + length + 0.02);
  }
}

/** Slide whistle: the sound of something falling (or shooting up) in a cartoon. */
function whistle(c: AudioContext, out: AudioNode, at: number, from: number, to: number, length: number) {
  // Held at full volume to the end: the whole joke is hearing it land.
  for (const [times, volume] of [[1, 0.32], [2, 0.07]]) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(from * times, at);
    osc.frequency.exponentialRampToValueAtTime(to * times, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.02);
    gain.gain.setValueAtTime(volume, at + length - 0.03);
    gain.gain.linearRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
}

/** Rubber "boing": a low note that wobbles as it settles. */
function boing(c: AudioContext, out: AudioNode, at: number) {
  voice(c, out, at, 0.42, [[0, 95], [0.06, 210], [0.42, 120]], [[0, OO], [0.42, EH]], {
    volume: 0.5,
    wobble: 45,
    wobbleRate: 17,
  });
}

/** One bright trumpet-like chord. */
function brass(c: AudioContext, out: AudioNode, at: number, freqs: number[], length: number, volume: number) {
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, at);
  filter.frequency.linearRampToValueAtTime(5200, at + 0.05);
  filter.frequency.linearRampToValueAtTime(2400, at + length);
  filter.connect(out);
  for (const f of freqs) {
    for (const detune of [0.997, 1.003]) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = f * detune;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume, at + 0.02);
      gain.gain.setValueAtTime(volume * 0.85, at + length * 0.65);
      gain.gain.linearRampToValueAtTime(0.0001, at + length);
      osc.connect(gain).connect(filter);
      osc.start(at);
      osc.stop(at + length + 0.02);
    }
  }
}

const HAPPY_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

export type Touch = "tap" | "open" | "close";

export const menuSounds = {
  /**
   * A finger on something: a tiny bubble pop. Opening goes up, closing goes
   * down. The pitch shifts a hair each time so it never feels mechanical.
   */
  touch(kind: Touch = "tap") {
    play((c, out, at) => {
      const f = 0.95 + Math.random() * 0.1;
      if (kind === "open") {
        note(c, out, at, 420 * f, 0.07, { type: "sine", volume: 0.42, slideTo: 760 * f });
        note(c, out, at + 0.055, 640 * f, 0.1, { type: "sine", volume: 0.36, slideTo: 1080 * f });
      } else if (kind === "close") {
        note(c, out, at, 760 * f, 0.07, { type: "sine", volume: 0.38, slideTo: 520 * f });
        note(c, out, at + 0.055, 520 * f, 0.1, { type: "sine", volume: 0.34, slideTo: 300 * f });
      } else {
        note(c, out, at, 460 * f, 0.075, { type: "sine", volume: 0.45, slideTo: 880 * f });
        note(c, out, at, 1900 * f, 0.02, { type: "triangle", volume: 0.09 });
      }
    }, 6, true);
  },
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
  /** The dish falls out of the basket, bounces, and bawls like a baby. */
  remove() {
    play((c, out, at) => {
      whistle(c, out, at, 1500, 260, 0.42);
      boing(c, out, at + 0.4);
      // "Waaaah!"
      voice(c, out, at + 0.82, 0.62, [[0, 380], [0.14, 640], [0.62, 430]], [[0, OO], [0.14, AH], [0.62, AH]], {
        volume: 0.6,
        wobble: 24,
        wobbleRate: 8,
      });
      // "...ah-huh-huh", each sob lower than the last
      [500, 440, 370].forEach((f, i) =>
        voice(c, out, at + 1.5 + i * 0.17, 0.13, [[0, f], [0.13, f * 0.8]], [[0, EH], [0.13, AH]], { volume: 0.5 }),
      );
      // sniff
      hiss(c, out, at + 2.08, 0.17, 1800, 4400, 0.32);
    }, [30, 40, 90, 60, 40]);
  },
  /** The whole basket is emptied: the full sad trombone, then all the dishes bawl together. */
  clear() {
    play((c, out, at) => {
      wah(c, out, at, 349, 345, 0.26);
      wah(c, out, at + 0.28, 330, 326, 0.26);
      wah(c, out, at + 0.56, 311, 307, 0.26);
      wah(c, out, at + 0.84, 294, 175, 1.2);
      [380, 470, 610].forEach((f, i) =>
        voice(c, out, at + 1.75 + i * 0.09, 0.85, [[0, f * 0.7], [0.15, f * 1.15], [0.85, f * 0.75]], [[0, OO], [0.15, AH], [0.85, AH]], {
          volume: 0.32,
          wobble: 22,
          wobbleRate: 7 + i,
        }),
      );
      hiss(c, out, at + 2.85, 0.2, 1800, 4400, 0.3);
    }, [30, 40, 30, 40, 90]);
  },
  /** Put back: whoosh up, a proud "ta-da-da-DAAA!", "woo-hoo!" and sparkles. */
  restore() {
    play((c, out, at) => {
      whistle(c, out, at, 320, 1700, 0.2);
      [392, 523.25, 659.25].forEach((f, i) => brass(c, out, at + 0.18 + i * 0.1, [f, f * 1.5], 0.1, 0.13));
      brass(c, out, at + 0.5, [523.25, 659.25, 783.99, 1046.5], 0.95, 0.085);
      note(c, out, at + 0.5, 130.81, 0.5, { volume: 0.5 });
      // "Woo-hoo!"
      voice(c, out, at + 0.62, 0.24, [[0, 520], [0.24, 700]], [[0, OO], [0.24, OO]], { volume: 0.5 });
      voice(c, out, at + 0.9, 0.5, [[0, 720], [0.16, 1080], [0.5, 800]], [[0, OO], [0.5, OO]], {
        volume: 0.55,
        wobble: 14,
      });
      // sparkles
      [1567.98, 2093, 2637, 3135.96, 4186].forEach((f, i) =>
        note(c, out, at + 0.95 + i * 0.07, f, 0.4, { type: "sine", volume: 0.16 }),
      );
    }, [15, 30, 15, 30, 80]);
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
