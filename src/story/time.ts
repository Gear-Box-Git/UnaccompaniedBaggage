/** Everything in a scene is a function of its time, so these all take t and never remember anything. */
export type Ease = (k: number) => number;
export const c01 = (k: number) => Math.max(0, Math.min(1, k));
export const smooth: Ease = (k) => k * k * (3 - 2 * k);
export const out: Ease = (k) => 1 - (1 - k) ** 3;
export const inn: Ease = (k) => k * k * k;
export const lin: Ease = (k) => k;
/** Goes a little past the end and comes back. */
export const over: Ease = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 before a, 1 after b. */
export const ramp = (t: number, a: number, b: number, e: Ease = smooth) => e(c01((t - a) / (b - a)));
/** 1 between a and b, with soft ends f seconds long. */
export const during = (t: number, a: number, b: number, f = 0.25) => ramp(t, a, a + f) * (1 - ramp(t, b - f, b));
export type Key = [t: number, v: number, e?: Ease];
/** Moves through a list of times and values. The ease belongs to the move that arrives there. */
export function keys(t: number, ks: Key[]): number {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) return mix(ks[i - 1][1], ks[i][1], (ks[i][2] ?? smooth)((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  return ks[ks.length - 1][1];
}
/** A wobble that starts at t0 and dies away. */
export const wobble = (t: number, t0: number, hz = 3.2, fade = 5) => (t < t0 ? 0 : Math.exp(-(t - t0) * fade) * Math.sin((t - t0) * hz * Math.PI * 2));
/** A step from 0 to 1 at t0 that bounces before it settles. */
export const pop = (t: number, t0: number, hz = 3, fade = 9) => (t < t0 ? 0 : 1 - Math.exp(-(t - t0) * fade) * Math.cos((t - t0) * hz * Math.PI * 2));
/** Height of a jump of height h that takes d seconds. */
export const hop = (t: number, t0: number, d: number, h: number) => { const k = (t - t0) / d; return k <= 0 || k >= 1 ? 0 : 4 * h * k * (1 - k); };
/** Repeatable scatter: the same i always gives the same number from 0 to 1. */
export const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Squash for a jump: crouch before it, stretch in it, flatten after it. */
export const jumpSquash = (t: number, t0: number, d: number, k = 1) =>
  (during(t, t0 - 0.28, t0 + 0.02, 0.12) * 0.24 - during(t, t0, t0 + d, d * 0.35) * 0.1 + Math.max(-0.1, wobble(t, t0 + d, 3.4, 8)) * 0.42) * k;
