/** Every one-off sound in the game, drawn with a few strokes: a gliding tone, a puff of air, a knock, a sample. */
import { ITEM_KINDS, type ItemKind, type SimEvent, type SimEventType } from '../sim/types';
import type { KitId, Shoe, Surface } from './dsp';
import { hz } from './instruments';
import type { Rig, WaveId } from './rig';

/** A pen for one effect: knows where it is, when it starts and how loud it is. */
export class Pen {
  readonly out: GainNode; private last: AudioScheduledSourceNode | null = null; private end = 0;
  /** `n` is a free number: a drop height, a count, a step of the scale. */
  constructor(readonly rig: Rig, readonly t: number, pan: number, v: number, readonly n = 0, readonly key = 0, readonly scale = [0, 2, 4, 7, 9]) {
    const c = rig.ctx; this.out = c.createGain(); this.out.gain.value = v;
    const p = rig.pan(rig.effects, pan * 0.75), s = c.createGain(); this.out.connect(p);
    s.gain.value = 0.16; this.out.connect(s); s.connect(rig.echo);
    this.nodes = p === rig.effects ? [this.out, s] : [this.out, s, p];
  }
  private readonly nodes: AudioNode[];
  private keep(s: AudioScheduledSourceNode, end: number) { if (end > this.end) { this.end = end; this.last = s; } }
  done() { if (this.last) this.rig.free(this.last, ...this.nodes); else for (const n of this.nodes) n.disconnect(); }

  /** A tone gliding from f0 to f1. `a` is the rise time; without `hold` it dies away over the whole length. */
  tone(at: number, d: number, f0: number, f1: number, g: number, o: { wave?: OscillatorType | WaveId; a?: number; hold?: boolean; wob?: number; rate?: number; cut?: number } = {}) {
    const { rig, t } = this, s = t + at, e = s + d + 0.03, c = rig.ctx;
    if (!rig.claim('effects', s, e)) return;
    const env = c.createGain(), a = o.a ?? 0.004; let into: AudioNode = env;
    if (o.cut) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cut; lp.Q.value = 0.6; lp.connect(env); into = lp; }
    env.connect(this.out); env.gain.setValueAtTime(0, s); env.gain.linearRampToValueAtTime(g, s + a);
    if (o.hold) { env.gain.setValueAtTime(g, Math.max(s + a, s + d * 0.7)); env.gain.linearRampToValueAtTime(0, s + d); } else { env.gain.exponentialRampToValueAtTime(g * 0.004, s + d); env.gain.linearRampToValueAtTime(0, e - 0.005); }
    const x = rig.osc(into, o.wave ?? 'sine', f0, s, e);
    x.frequency.setValueAtTime(f0, s); x.frequency.exponentialRampToValueAtTime(f1, s + d);
    if (o.wob) { const w = c.createGain(); w.gain.setValueAtTime(o.wob, s); w.gain.linearRampToValueAtTime(o.wob * 0.15, s + d); w.connect(x.detune); rig.osc(w, 'sine', o.rate ?? 14, s, e); }
    this.keep(x, e);
  }
  /** A puff of air through a gliding filter. */
  air(at: number, d: number, f0: number, f1: number, g: number, o: { q?: number; a?: number; type?: BiquadFilterType } = {}) {
    const { rig, t } = this, s = t + at, e = s + d + 0.03, c = rig.ctx;
    if (!rig.claim('effects', s, e)) return;
    const n = c.createBufferSource(), f = c.createBiquadFilter(), env = c.createGain(), a = o.a ?? 0.005;
    n.buffer = rig.noise(); n.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.9;
    f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(f1, s + d);
    env.gain.setValueAtTime(0, s); env.gain.linearRampToValueAtTime(g, s + a); env.gain.setTargetAtTime(0, s + a, Math.max(0.004, (d - a) / 4.5)); env.gain.setValueAtTime(g * 0.011, s + d); env.gain.linearRampToValueAtTime(0, e - 0.005);
    n.connect(f); f.connect(env); env.connect(this.out); n.start(s, (at * 7.3 + f0 * 0.0031) % 1.9); n.stop(e); this.keep(n, e);
  }
  /** Something hard touching something hard: two short uneven partials. */
  knock(at: number, f: number, g: number, d = 0.07) { this.tone(at, d, f * 1.03, f, g, { a: 0.0015 }); this.tone(at, d * 0.5, f * 2.41, f * 2.38, g * 0.3, { a: 0.001 }); }
  kit(at: number, id: KitId, g: number, rate = 1) { this.buf(at, this.rig.drum(id), g, rate); }
  shoe(at: number, k: Shoe, on: Surface, g: number, rate = 1) { this.buf(at, this.rig.step(k, on, 0), g, rate); }
  private buf(at: number, b: AudioBuffer, g: number, rate: number) {
    const s = this.t + at, e = s + b.duration / rate;
    if (!this.rig.claim('effects', s, e)) return;
    const env = this.rig.ctx.createGain(); env.gain.value = g; env.connect(this.out); this.keep(this.rig.sample(env, b, s, rate), e);
  }
  /** A struck bar tuned to midi note m. */
  chime(at: number, m: number, g: number, d = 0.7) { const f = hz(m); this.tone(at, d, f, f, g, { a: 0.003 }); this.tone(at, d * 0.35, f * 3.93, f * 3.93, g * 0.14, { a: 0.002 }); }
  /** The k-th step up the pentatonic of the tune that is playing. */
  degree(k: number, from = 72) { const s = this.scale, base = from + ((this.key + 5) % 12) - 5; return base + s[((k % s.length) + s.length) % s.length] + 12 * Math.floor(k / s.length); }
}
type Sound = (p: Pen) => void;

/** The two brass catches, then the lid. */
const latch = (p: Pen) => { p.knock(0, 1350, 0.13, 0.035); p.knock(0.028, 1540, 0.11, 0.035); p.tone(0.03, 0.11, 190, 330, 0.12, { wave: 'triangle' }); };
const lid = (p: Pen, at: number) => { p.tone(at, 0.09, 260, 130, 0.26, { wave: 'triangle' }); p.air(at, 0.05, 900, 500, 0.16); p.knock(at + 0.03, 1250, 0.07, 0.03); };
const boing = (p: Pen, at: number, f: number, up: number, d: number, g: number) => { p.tone(at, d, f, f * up, g, { wave: 'triangle', wob: 330, rate: 19, cut: 1900 }); p.tone(at, d * 0.7, f * 2.02, f * up * 2.02, g * 0.28, { wob: 330, rate: 19 }); };
const quack = (p: Pen, at: number, f: number, g: number, d = 0.12) => { p.tone(at, d * 0.45, f * 0.75, f * 1.25, g, { wave: 'clarinet', cut: 2300, a: 0.012, hold: true }); p.tone(at + d * 0.4, d * 0.75, f * 1.25, f * 0.8, g, { wave: 'clarinet', cut: 2100, a: 0.01 }); p.air(at, d, f * 1.6, f * 1.2, g * 0.35, { q: 3 }); };
const rub = (p: Pen, at: number, f0: number, f1: number, d: number, g: number) => p.tone(at, d, f0, f1, g, { wave: 'reed', cut: 1700, wob: 70, rate: 46, a: 0.015, hold: true });
const woof = (p: Pen, at: number, f: number, g: number) => { p.tone(at, 0.13, f * 1.5, f * 0.8, g, { wave: 'trumpet', cut: 1000, a: 0.012 }); p.air(at, 0.09, 700, 420, g * 0.8, { a: 0.012 }); };

const OPEN: Record<ItemKind, Sound> = {
  ladder: (p) => { [0.05, 0.1, 0.145, 0.185, 0.22, 0.25].forEach((a, i) => p.knock(a, 420 + i * 62, 0.25, 0.06)); p.tone(0.3, 0.12, 170, 110, 0.4, { wave: 'triangle' }); p.kit(0.3, 'block', 0.4, 0.7); },
  umbrella: (p) => { p.air(0.03, 0.2, 260, 1500, 0.7, { a: 0.07 }); p.tone(0.11, 0.18, 150, 62, 0.6); p.air(0.12, 0.13, 900, 420, 0.55); },
  spring: (p) => { boing(p, 0.03, 175, 1.9, 0.5, 0.42); p.knock(0.02, 900, 0.12, 0.04); },
  fan: (p) => { p.knock(0.04, 780, 0.22, 0.04); p.tone(0.06, 0.55, 58, 168, 0.3, { wave: 'reed', cut: 700, a: 0.1, hold: true }); p.air(0.06, 0.6, 260, 950, 0.4, { a: 0.35 }); },
  duck: (p) => { quack(p, 0.04, 640, 0.3, 0.11); quack(p, 0.2, 760, 0.34, 0.14); },
  balloons: (p) => { p.air(0.02, 0.3, 1100, 1900, 0.16, { a: 0.08 }); rub(p, 0.05, 420, 610, 0.09, 0.2); rub(p, 0.16, 500, 720, 0.08, 0.2); rub(p, 0.26, 590, 900, 0.12, 0.2); },
  cactus: (p) => { [0.03, 0.055, 0.075, 0.11, 0.13, 0.17, 0.19].forEach((a, i) => p.knock(a, 1250 + ((i * 397) % 700), 0.13, 0.028)); p.air(0.03, 0.2, 2200, 1400, 0.22, { a: 0.02 }); p.tone(0.04, 0.12, 240, 180, 0.24, { wave: 'triangle' }); },
  magnet: (p) => { p.kit(0.03, 'clank', 0.35, 0.8); p.tone(0.06, 0.5, 62, 110, 0.34, { wave: 'reed', cut: 520, a: 0.14, hold: true }); p.tone(0.06, 0.5, 93, 165, 0.18, { wave: 'reed', cut: 620, a: 0.18, hold: true }); },
  clock: (p) => { [0.03, 0.07, 0.11].forEach((a, i) => p.kit(a, i % 2 ? 'tock' : 'tick', 0.3)); },
};
const CLOSE: Record<ItemKind, Sound> = {
  ladder: (p) => { [0, 0.035, 0.068, 0.1, 0.13].forEach((a, i) => p.knock(a, 720 - i * 74, 0.22, 0.05)); lid(p, 0.17); },
  umbrella: (p) => { p.air(0, 0.15, 1300, 300, 0.55, { a: 0.03 }); p.knock(0.12, 640, 0.16, 0.04); lid(p, 0.15); },
  spring: (p) => { boing(p, 0, 300, 0.52, 0.22, 0.32); lid(p, 0.16); },
  fan: (p) => { p.tone(0, 0.42, 165, 48, 0.28, { wave: 'reed', cut: 640, a: 0.02 }); p.air(0, 0.35, 900, 240, 0.35, { a: 0.02 }); lid(p, 0.2); },
  duck: (p) => { quack(p, 0, 520, 0.28, 0.13); lid(p, 0.13); },
  balloons: (p) => { p.air(0, 0.34, 1800, 700, 0.34, { a: 0.02 }); rub(p, 0.02, 820, 330, 0.28, 0.15); lid(p, 0.28); },
  cactus: (p) => { [0, 0.03, 0.05, 0.08].forEach((a, i) => p.knock(a, 1700 - i * 190, 0.12, 0.026)); lid(p, 0.11); },
  magnet: (p) => { p.tone(0, 0.3, 112, 52, 0.32, { wave: 'reed', cut: 460, a: 0.01 }); p.kit(0.13, 'clank', 0.24, 0.65); lid(p, 0.15); },
  clock: (p) => { p.chime(0, 79, 0.18, 0.12); p.kit(0.04, 'tock', 0.3); lid(p, 0.08); },
};
const PACK: Record<ItemKind, Sound> = {
  ladder: (p) => p.knock(0.05, 520, 0.24, 0.07), umbrella: (p) => p.air(0.04, 0.14, 500, 1100, 0.6, { a: 0.02 }), spring: (p) => boing(p, 0.04, 260, 1.4, 0.16, 0.2),
  fan: (p) => p.tone(0.04, 0.16, 120, 150, 0.22, { wave: 'reed', cut: 700, a: 0.02 }), duck: (p) => quack(p, 0.04, 820, 0.2, 0.08), balloons: (p) => rub(p, 0.04, 620, 820, 0.09, 0.15),
  cactus: (p) => { p.knock(0.04, 1500, 0.12, 0.025); p.knock(0.075, 1750, 0.1, 0.025); }, magnet: (p) => p.kit(0.04, 'clank', 0.24), clock: (p) => p.chime(0.05, 84, 0.16, 0.16),
};

export const SOUNDS = {
  ...Object.fromEntries(ITEM_KINDS.flatMap((k) => [
    [`open-${k}`, (p: Pen) => { latch(p); OPEN[k](p); }], [`close-${k}`, CLOSE[k]], [`pack-${k}`, (p: Pen) => { p.tone(0, 0.08, 210, 320, 0.34, { wave: 'triangle' }); p.air(0, 0.05, 700, 500, 0.2); PACK[k](p); }],
  ])) as Record<`${'open' | 'close' | 'pack'}-${ItemKind}`, Sound>,
  hatch: (p) => { p.air(0, 0.1, 500, 900, 0.3, { a: 0.02 }); p.tone(0.05, 0.1, 180, 120, 0.3, { wave: 'triangle' }); p.tone(0.12, 0.07, 160, 115, 0.16, { wave: 'triangle' }); },
  /** Shoes scuffing round at a wall. */
  turn: (p) => { p.tone(0, 0.07, 760, 980, 0.07, { wave: 'clarinet', cut: 2000, a: 0.015, hold: true }); p.air(0, 0.06, 1300, 1700, 0.09, { a: 0.02 }); },
  /** n is the drop in units. */
  land: (p) => { const k = Math.min(1, p.n / 3); p.tone(0, 0.1 + k * 0.1, 210 - k * 70, 105 - k * 45, 0.26 + k * 0.5, { wave: 'triangle' }); p.air(0, 0.06 + k * 0.08, 700, 380, 0.2 + k * 0.3); if (k > 0.5) { p.knock(0.05, 1150, 0.08 * k, 0.04); p.tone(0.07, 0.08, 300, 240, 0.1 * k, { wave: 'clarinet', cut: 900, a: 0.02 }); } },
  /** A Trunk coming down: the whole floor notices. */
  landheavy: (p) => { const k = Math.min(1, p.n / 3); p.tone(0, 0.3, 120, 44, 0.55 + k * 0.35); p.tone(0, 0.12, 230, 120, 0.3, { wave: 'triangle' }); p.air(0, 0.14, 420, 220, 0.4 + k * 0.3); p.kit(0.06, 'clank', 0.1 + k * 0.12, 0.6); },
  throw: (p) => { boing(p, 0, 150, 2.7, 0.62, 0.5); p.air(0.04, 0.4, 500, 1500, 0.26, { a: 0.14 }); },
  hop: (p) => { p.tone(0, 0.2, 260, 560, 0.24, { wave: 'triangle', a: 0.01 }); p.air(0, 0.16, 600, 1100, 0.16, { a: 0.05 }); },
  bonk: (p) => { p.tone(0, 0.16, 330, 210, 0.6, { a: 0.002 }); p.tone(0, 0.07, 790, 640, 0.24, { a: 0.0015 }); p.tone(0.08, 0.14, 260, 170, 0.18, { wave: 'clarinet', cut: 900, a: 0.02 }); },
  climb: (p) => { [0, 0.11, 0.22].forEach((a, i) => p.knock(a, 440 + i * 70, 0.17, 0.05)); },
  splash: (p) => { p.tone(0, 0.2, 230, 70, 0.55); p.air(0.01, 0.55, 1500, 420, 0.85, { a: 0.02, q: 0.6 }); p.air(0.1, 0.5, 2600, 1300, 0.26, { a: 0.09 }); [0.28, 0.41, 0.5].forEach((a, i) => p.kit(a, 'drip', 0.22 - i * 0.05, 0.75 + i * 0.16)); },
  /** Straight into Lost Property: a soft pile of coats, and a small sigh. */
  thump: (p) => { p.tone(0, 0.24, 135, 48, 0.8); p.air(0, 0.18, 520, 240, 0.7); p.air(0.05, 0.3, 1100, 600, 0.16, { a: 0.06 }); p.tone(0.24, 0.34, 330, 215, 0.13, { wave: 'clarinet', cut: 900, a: 0.05, hold: true }); },
  /** One more home: n is how many that makes. Climbs the scale of the tune. */
  home: (p) => { const k = Math.min(p.n - 1, 11), m = p.degree(k, 60); p.chime(0, m, 0.36, 0.8); p.chime(0.085, p.degree(k + 2, 60), 0.3, 0.9); p.kit(0.085, 'tamb', 0.1); },
  /** Enough are home to fly. */
  enough: (p) => { [0, 2, 3, 5].forEach((k, i) => p.chime(0.16 + i * 0.075, p.degree(k, 72), 0.22, 0.9)); p.tone(0.16, 0.5, hz(p.degree(0, 48)), hz(p.degree(0, 48)), 0.24, { wave: 'triangle', a: 0.02 }); },
  pop: (p) => { p.tone(0, 0.09, 950, 170, 0.6, { a: 0.001 }); p.air(0, 0.05, 1900, 900, 0.8, { a: 0.001 }); rub(p, 0.07, 760, 260, 0.26, 0.14); p.air(0.08, 0.24, 1500, 600, 0.12); },
  rip: (p) => { p.tone(0, 0.08, 520, 130, 0.45, { a: 0.001 }); for (let i = 0; i < 5; i++) p.air(0.02 + i * 0.028, 0.05, 1900 - i * 180, 1300, 0.36 - i * 0.05); p.air(0.16, 0.25, 700, 260, 0.2); },
  /** He goes still, eyes wide. */
  freeze: (p) => { p.chime(0, 88, 0.07, 0.2); p.chime(0.03, 83, 0.07, 0.24); },
  yawn: (p) => { p.tone(0, 0.32, 210, 390, 0.2, { wave: 'clarinet', cut: 1000, a: 0.09, hold: true }); p.tone(0.27, 0.36, 385, 170, 0.2, { wave: 'clarinet', cut: 850, a: 0.05 }); woof(p, 0.7, 260, 0.4); },
  grab: (p) => { woof(p, 0, 290, 0.42); p.tone(0.13, 0.07, 240, 150, 0.4, { wave: 'triangle' }); p.air(0.13, 0.06, 1000, 600, 0.3); },
  dogdrop: (p) => { p.tone(0, 0.1, 190, 110, 0.4, { wave: 'triangle' }); p.air(0.02, 0.1, 600, 400, 0.24); [0.16, 0.24, 0.32].forEach((a) => p.air(a, 0.06, 1200, 800, 0.16, { a: 0.02 })); woof(p, 0.42, 330, 0.24); },
  snore: (p) => { p.tone(0, 0.8, 78, 96, 0.3, { wave: 'reed', cut: 420, a: 0.35, hold: true, wob: 160, rate: 24 }); p.air(0, 0.8, 300, 460, 0.3, { a: 0.4 }); p.tone(1.05, 0.75, 620, 430, 0.07, { a: 0.2, hold: true, wob: 25, rate: 6 }); p.air(1.05, 0.7, 900, 600, 0.12, { a: 0.2 }); },
  dooropen: (p) => { for (let i = 0; i < 7; i++) p.kit(i * 0.045, 'clank', 0.13 + (i % 2) * 0.04, 0.85 + i * 0.05); p.air(0, 0.36, 380, 900, 0.3, { a: 0.1 }); p.tone(0.32, 0.12, 200, 140, 0.3, { wave: 'triangle' }); },
  doorshut: (p) => { for (let i = 0; i < 5; i++) p.kit(i * 0.04, 'clank', 0.13, 1.1 - i * 0.06); p.tone(0.21, 0.28, 125, 58, 0.6); p.kit(0.21, 'clank', 0.34, 0.6); },
  crate: (p) => { p.tone(0, 0.22, 150, 60, 0.7); p.kit(0, 'block', 0.4, 0.55); p.air(0, 0.12, 500, 260, 0.4); },
  trolleyland: (p) => { p.tone(0, 0.2, 140, 64, 0.55); [0, 0.05, 0.12].forEach((a, i) => p.kit(a, 'clank', 0.32 - i * 0.09, 0.75 + i * 0.12)); },
  board: (p) => { quack(p, 0.02, 560, 0.2, 0.1); p.kit(0, 'drip', 0.26, 0.6); p.tone(0, 0.09, 200, 140, 0.24, { wave: 'triangle' }); },
  ashore: (p) => { p.tone(0, 0.09, 240, 340, 0.2, { wave: 'triangle' }); p.shoe(0.09, 'regular', 'wet', 0.4); p.kit(0.02, 'drip', 0.14, 0.9); },
  float: (p) => { p.air(0, 0.3, 900, 500, 0.4, { a: 0.03, q: 0.7 }); p.tone(0, 0.15, 160, 260, 0.36); p.kit(0.13, 'drip', 0.24, 0.7); quack(p, 0.16, 600, 0.16, 0.09); },
  /** The whole hull leans. */
  bank: (p) => { p.kit(0, 'creak', 0.5, 0.8); p.kit(0.5, 'creak', 0.4, 1.1); p.tone(0, 1.5, p.n < 0 ? 96 : 66, p.n < 0 ? 66 : 96, 0.34, { wave: 'reed', cut: 300, a: 0.5, hold: true }); p.air(0, 1.4, 220, 420, 0.3, { a: 0.5 }); },
  gust: (p) => { p.air(0, 1.1, 340, 950, 1, { a: 0.4, q: 1.6 }); p.tone(0.1, 0.9, 520, 660, 0.035, { a: 0.35, hold: true, wob: 60, rate: 3 }); },
  /** The flight goes without them. */
  depart: (p) => { p.air(0, 1.9, 240, 1000, 0.55, { a: 0.8, q: 0.7 }); p.tone(0, 1.9, 72, 150, 0.26, { wave: 'reed', cut: 420, a: 0.7, hold: true }); },
  /* The desk: small wooden and felt sounds. */
  'ui-move': (p) => p.knock(0, 620, 0.3, 0.05),
  'ui-press': (p) => { p.knock(0, 470, 0.42, 0.06); p.chime(0.02, 76, 0.13, 0.2); },
  'ui-back': (p) => { p.knock(0, 420, 0.38, 0.06); p.chime(0.03, 67, 0.13, 0.2); },
  'ui-grab': (p) => { p.tone(0, 0.09, 260, 440, 0.45, { wave: 'triangle' }); p.air(0, 0.05, 900, 1400, 0.12); },
  'ui-drop': (p) => { p.tone(0, 0.1, 380, 200, 0.28, { wave: 'triangle' }); p.knock(0.05, 360, 0.18, 0.06); },
  'ui-deny': (p) => { p.tone(0, 0.09, 196, 190, 0.15, { wave: 'clarinet', cut: 900, a: 0.008, hold: true }); p.tone(0.11, 0.14, 165, 156, 0.16, { wave: 'clarinet', cut: 850, a: 0.008, hold: true }); },
  'ui-hint': (p) => { p.chime(0, 74, 0.2, 0.4); p.chime(0.09, 79, 0.2, 0.4); p.chime(0.18, 83, 0.18, 0.6); },
  'ui-pause': (p) => { p.tone(0, 0.18, 520, 230, 0.2, { wave: 'triangle', a: 0.008 }); p.kit(0.1, 'block', 0.2, 0.7); },
  'ui-resume': (p) => { p.kit(0, 'block', 0.2, 0.8); p.tone(0.02, 0.15, 250, 520, 0.2, { wave: 'triangle', a: 0.008 }); },
  'ui-star': (p) => { [79, 83, 86, 91].forEach((m, i) => p.chime(i * 0.06, m, 0.22 - i * 0.025, 0.7)); p.kit(0.18, 'tamb', 0.14); },
  /** Letting go of rewind: the reel stops. */
  reel: (p) => { p.knock(0, 330, 0.3, 0.07); p.air(0, 0.12, 1200, 400, 0.2); },
} satisfies Record<string, Sound>;
export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

/** What to play for something that happened. `heavy` is whether it happened to a Trunk. */
export interface Heard { id: SoundId; v?: number; n?: number }
type Ear = (e: SimEvent, c: { items: readonly ItemKind[]; heavy: boolean; home: number; need: number; block: 'trolley' | 'crate' }) => Heard[];
/** Every event the rules can send has an entry, checked by the compiler. An empty list is a decision, not a gap. */
export const HEAR: Record<SimEventType, Ear> = {
  spawn: () => [{ id: 'hatch', v: 0.8 }],
  pack: (e) => (e.item ? [{ id: `pack-${e.item}` }] : []),
  open: (_, c) => c.items.map((k) => ({ id: `open-${k}` as const, v: c.items.length > 1 ? 0.8 : 1 })),
  close: (_, c) => c.items.map((k) => ({ id: `close-${k}` as const, v: c.items.length > 1 ? 0.75 : 1 })),
  turn: () => [{ id: 'turn', v: 0.8 }],
  land: (e, c) => { const n = (e.value ?? 0) / 1000; return n < 0.15 ? [] : [{ id: c.heavy ? 'landheavy' : 'land', n }]; },
  throw: (e) => [{ id: e.value === 1 ? 'hop' : 'throw' }],
  bonk: () => [{ id: 'bonk' }],
  climb: () => [{ id: 'climb' }],
  splash: () => [{ id: 'splash' }],
  thump: () => [{ id: 'thump' }],
  home: (_, c) => [{ id: 'home', n: c.home }, ...(c.home === c.need ? [{ id: 'enough' as const }] : [])],
  pop: (e) => [{ id: e.item === 'umbrella' ? 'rip' : 'pop' }],
  // The bell itself is a loop that follows the clock, so closing him stops it. See world.ts.
  ring: () => [],
  freeze: () => [{ id: 'freeze' }],
  dogwake: () => [{ id: 'yawn' }],
  doggrab: () => [{ id: 'grab' }],
  dogdrop: () => [{ id: 'dogdrop' }],
  dooropen: () => [{ id: 'dooropen' }],
  doorshut: () => [{ id: 'doorshut' }],
  blockland: (_, c) => [{ id: c.block === 'trolley' ? 'trolleyland' : 'crate' }],
  board: () => [{ id: 'board' }],
  ashore: () => [{ id: 'ashore' }],
  float: () => [{ id: 'float' }],
  bank: (e) => [{ id: 'bank', n: e.value }],
  gust: () => [{ id: 'gust' }],
  // The screens ask for the right fanfare by name; index.ts adds the plane leaving.
  over: () => [],
};
