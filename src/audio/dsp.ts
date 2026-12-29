/** Small sounds worked out by hand into plain sample arrays: drums, footsteps, room. No Web Audio needed, so tests can run it. */
export type Wave = Float32Array;
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type FilterKind = 'low' | 'high' | 'band';
/** Standard second-order filter, in place. */
export function filter(x: Wave, sr: number, kind: FilterKind, f: number, q = 0.7): Wave {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const [b0, b1, b2] = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'high' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
/** Adds a decaying tone. `f1` is where the pitch settles. */
function tone(x: Wave, sr: number, at: number, f0: number, f1: number, bend: number, decay: number, g: number) {
  let ph = 0;
  for (let i = Math.floor(at * sr), n = 0; i < x.length; i++, n++) {
    const t = n / sr; ph += (f1 + (f0 - f1) * Math.exp(-t / bend)) / sr;
    x[i] += Math.sin(ph * 2 * Math.PI) * g * Math.min(1, t / 0.0015) * Math.exp(-t / decay);
  }
}
/** Adds a puff of filtered noise. */
function puff(x: Wave, sr: number, r: () => number, at: number, attack: number, decay: number, kind: FilterKind, f: number, q: number, g: number) {
  const n = new Float32Array(x.length);
  for (let i = Math.floor(at * sr), k = 0; i < x.length; i++, k++) { const t = k / sr; n[i] = (r() * 2 - 1) * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / decay); }
  filter(n, sr, kind, f, q);
  for (let i = 0; i < x.length; i++) x[i] += n[i] * g;
}
/** Fades the ends to nothing and sets the loudest sample to `peak`. */
function finish(x: Wave, sr: number, peak: number): Wave {
  const n = Math.min(x.length >> 2, Math.floor(sr * 0.012));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  let m = 1e-6; for (const v of x) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

type Recipe = { dur: number; make: (x: Wave, sr: number, r: () => number) => void };
export const KIT = {
  kick: { dur: 0.3, make: (x, s, r) => { tone(x, s, 0, 118, 54, 0.028, 0.075, 1); puff(x, s, r, 0, 0.002, 0.008, 'low', 900, 0.7, 0.35); } },
  brush: { dur: 0.24, make: (x, s, r) => { puff(x, s, r, 0, 0.006, 0.05, 'band', 2600, 0.6, 1); tone(x, s, 0, 210, 180, 0.02, 0.04, 0.18); } },
  swish: { dur: 0.42, make: (x, s, r) => puff(x, s, r, 0, 0.11, 0.08, 'band', 3300, 0.8, 1) },
  hat: { dur: 0.07, make: (x, s, r) => { puff(x, s, r, 0, 0.001, 0.016, 'high', 5200, 0.6, 1); filter(x, s, 'low', 8500); } },
  shaker: { dur: 0.12, make: (x, s, r) => { puff(x, s, r, 0, 0.022, 0.02, 'band', 5000, 0.9, 1); } },
  clap: { dur: 0.22, make: (x, s, r) => { for (const [a, g] of [[0, 0.6], [0.011, 0.7], [0.023, 1]]) puff(x, s, r, a, 0.001, a > 0.02 ? 0.045 : 0.006, 'band', 1350, 1.1, g); } },
  rim: { dur: 0.09, make: (x, s, r) => { tone(x, s, 0, 830, 800, 0.01, 0.014, 0.8); tone(x, s, 0, 1530, 1500, 0.01, 0.008, 0.4); puff(x, s, r, 0, 0.001, 0.004, 'band', 2500, 0.8, 0.5); } },
  block: { dur: 0.12, make: (x, s) => { tone(x, s, 0, 640, 610, 0.01, 0.022, 1); tone(x, s, 0, 1180, 1150, 0.01, 0.011, 0.35); } },
  clank: { dur: 0.3, make: (x, s, r) => { tone(x, s, 0, 420, 415, 0.01, 0.06, 0.7); tone(x, s, 0, 1010, 1005, 0.01, 0.045, 0.4); tone(x, s, 0, 1675, 1670, 0.01, 0.03, 0.22); puff(x, s, r, 0, 0.001, 0.008, 'band', 1800, 0.8, 0.3); } },
  piston: { dur: 0.34, make: (x, s, r) => { puff(x, s, r, 0, 0.03, 0.07, 'band', 2100, 0.9, 1); puff(x, s, r, 0.17, 0.004, 0.02, 'low', 500, 0.8, 0.9); } },
  ding: { dur: 1.1, make: (x, s) => { tone(x, s, 0, 2093, 2093, 0.01, 0.24, 0.6); tone(x, s, 0, 3390, 3390, 0.01, 0.12, 0.14); } },
  tamb: { dur: 0.16, make: (x, s, r) => { puff(x, s, r, 0, 0.002, 0.035, 'band', 5600, 1.6, 1); puff(x, s, r, 0.02, 0.002, 0.03, 'band', 4300, 2, 0.6); } },
  drip: { dur: 0.2, make: (x, s) => { let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / s; ph += (520 + 900 * Math.min(1, t / 0.06) ** 2) / s; x[i] = Math.sin(ph * 2 * Math.PI) * Math.min(1, t / 0.003) * Math.exp(-t / 0.032); } } },
  creak: { dur: 0.9, make: (x, s, r) => { let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / s, f = 62 + 26 * Math.sin(t * 5) + r() * 6; ph += f / s; x[i] = (Math.max(0, 1 - (ph % 1) * 7) - 0.07) * Math.sin(Math.PI * t / 0.9) ** 2; } filter(x, s, 'band', 520, 1.6); filter(x, s, 'low', 1400); } },
  splashy: { dur: 0.9, make: (x, s, r) => { puff(x, s, r, 0, 0.012, 0.2, 'high', 3800, 0.7, 1); filter(x, s, 'low', 7500); } },
  tick: { dur: 0.06, make: (x, s) => { tone(x, s, 0, 1480, 1450, 0.005, 0.009, 1); tone(x, s, 0, 720, 700, 0.005, 0.012, 0.5); } },
  tock: { dur: 0.07, make: (x, s) => { tone(x, s, 0, 1080, 1050, 0.005, 0.011, 1); tone(x, s, 0, 530, 510, 0.005, 0.016, 0.5); } },
  heart: { dur: 0.35, make: (x, s) => { tone(x, s, 0, 84, 58, 0.04, 0.08, 1); tone(x, s, 0.0, 168, 118, 0.03, 0.04, 0.3); } },
} satisfies Record<string, Recipe>;
export type KitId = keyof typeof KIT;
export function drum(id: KitId, sr: number): Wave {
  const k: Recipe = KIT[id], x = new Float32Array(Math.ceil(k.dur * sr));
  k.make(x, sr, rng(id.length * 977 + id.charCodeAt(0)));
  return finish(x, sr, 0.9);
}

/* -------------------------------------------------------------- footsteps */
export const SURFACES = ['floor', 'belt', 'wet', 'roof', 'hull', 'wood'] as const;
export type Surface = (typeof SURFACES)[number];
export type Shoe = 'regular' | 'little' | 'briefcase' | 'trunk' | 'dog';
/** One footfall. `take` picks one of a few slightly different ones, so walking never sounds like a machine. */
export function footstep(shoe: Shoe, on: Surface, take: number, sr: number): Wave {
  const x = new Float32Array(Math.ceil((shoe === 'trunk' ? 0.34 : on === 'wet' ? 0.2 : 0.14) * sr));
  const r = rng(take * 131 + shoe.length * 17 + on.charCodeAt(0) * 7), d = 0.94 + r() * 0.12;
  if (shoe === 'regular') { tone(x, sr, 0, 215 * d, 130 * d, 0.012, 0.022, 0.9); puff(x, sr, r, 0, 0.003, 0.016, 'low', 950 * d, 0.7, 0.9); }
  else if (shoe === 'little') { tone(x, sr, 0, 620 * d, 430 * d, 0.01, 0.013, 0.8); puff(x, sr, r, 0, 0.001, 0.007, 'band', 1900 * d, 0.8, 0.6); }
  else if (shoe === 'briefcase') { tone(x, sr, 0, 1240 * d, 1150 * d, 0.01, 0.009, 0.8); tone(x, sr, 0, 560 * d, 500 * d, 0.01, 0.014, 0.6); tone(x, sr, 0.034, 900 * d, 850 * d, 0.01, 0.007, 0.32); }
  else if (shoe === 'trunk') { tone(x, sr, 0, 112 * d, 52 * d, 0.03, 0.075, 1); tone(x, sr, 0, 236 * d, 150 * d, 0.02, 0.03, 0.4); puff(x, sr, r, 0, 0.003, 0.03, 'low', 420, 0.8, 0.9); puff(x, sr, r, 0.045, 0.004, 0.02, 'band', 900, 1.2, 0.16); }
  else { puff(x, sr, r, 0, 0.001, 0.006, 'band', 2300 * d, 1.2, 0.7); tone(x, sr, 0, 330 * d, 260 * d, 0.01, 0.012, 0.5); }
  if (on === 'belt') puff(x, sr, r, 0, 0.002, 0.012, 'band', 520, 1.6, 0.5);
  if (on === 'wet') { puff(x, sr, r, 0.006, 0.012, 0.03, 'band', 1700 * d, 1, 0.42); tone(x, sr, 0.03, 420 * d, 760 * d, 0.02, 0.014, 0.14); }
  if (on === 'roof') puff(x, sr, r, 0, 0.002, 0.018, 'band', 2300 * d, 0.8, 0.3);
  if (on === 'hull') { tone(x, sr, 0, 312 * d, 308 * d, 0.01, 0.04, 0.24); tone(x, sr, 0, 187, 185, 0.01, 0.05, 0.22); }
  if (on === 'wood') tone(x, sr, 0, 480 * d, 455 * d, 0.01, 0.024, 0.6);
  return finish(x, sr, 0.9);
}
/** A small warm room, for the shared echo. */
export function room(sr: number, seconds: number, seed: number): Wave {
  const x = new Float32Array(Math.ceil(sr * seconds)), r = rng(seed);
  for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = (r() * 2 - 1) * Math.exp(-t * (5.2 / seconds)) * Math.min(1, t / 0.008); }
  filter(x, sr, 'low', 3600); filter(x, sr, 'high', 220);
  let e = 0; for (const v of x) e += v * v;
  const g = 1 / Math.sqrt(e); for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
