/** The toy band. Each player takes a note and leaves by himself when it has died away. */
import type { Rig, WaveId } from './rig';

export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Plays midi note `m` at time t for d seconds at loudness v (0 to 1) into `out`. */
type Play = (r: Rig, out: AudioNode, t: number, d: number, m: number, v: number) => void;

interface Blown { wave: OscillatorType | WaveId; attack: number; release: number; cut: number; vib: number; vibRate: number; gain: number; detune?: number; bright?: number; scoop?: number; breath?: number }
/** Held notes: a soft start, vibrato that arrives late, a soft end. */
const blown = (o: Blown): Play => (r, out, t, d, m, v) => {
  const end = t + d + o.release * 7;
  if (!r.claim('music', t, end)) return;
  const c = r.ctx, g = c.createGain(), lp = c.createBiquadFilter(), f = hz(m), top = v * o.gain;
  lp.type = 'lowpass'; lp.Q.value = 0.6; lp.connect(g); g.connect(out);
  const cut = Math.min(9000, o.cut + f * (o.bright ?? 1));
  lp.frequency.setValueAtTime(cut * 0.45, t); lp.frequency.linearRampToValueAtTime(cut, t + o.attack * 2); lp.frequency.setTargetAtTime(cut * 0.7, t + o.attack * 2, 0.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + o.attack);
  g.gain.setTargetAtTime(top * 0.78, t + o.attack, 0.18); g.gain.setTargetAtTime(0, Math.max(t + o.attack, t + d), o.release);
  const oscs = o.detune ? [r.osc(lp, o.wave, f * 2 ** (o.detune / 1200), t, end, true), r.osc(lp, o.wave, f * 2 ** (-o.detune / 1200), t, end, true)] : [r.osc(lp, o.wave, f, t, end, true)];
  if (o.scoop) for (const x of oscs) { x.frequency.setValueAtTime(f * 2 ** (-o.scoop / 12), t); x.frequency.setTargetAtTime(f, t, 0.022); }
  if (o.vib && d > 0.28) {
    const depth = c.createGain(); r.osc(depth, 'sine', o.vibRate, t, end);
    depth.gain.setValueAtTime(0, t + 0.16); depth.gain.linearRampToValueAtTime(o.vib, t + 0.42);
    for (const x of oscs) depth.connect(x.detune);
  }
  if (o.breath) {
    const b = c.createBufferSource(), bp = c.createBiquadFilter(), bg = c.createGain();
    b.buffer = r.noise(); b.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.2; bg.gain.value = o.breath; b.connect(bp); bp.connect(bg); bg.connect(g); b.start(t, (m * 0.13) % 1); b.stop(end);
  }
  r.free(oscs[0], g);
};

interface Struck { wave: OscillatorType | WaveId; decay: number; gain: number; attack?: number; /** [ratio, loudness, decay] of extra ringing tones. */ over?: [number, number, number][]; cut?: [number, number, number]; damp?: boolean; twin?: number; trem?: number }
/** Hit or plucked notes: they ring and fade. Low notes ring longer. */
const struck = (o: Struck): Play => (r, out, t, d, m, v) => {
  const f = hz(m), decay = o.decay * 2 ** ((60 - m) / 30), end = Math.min(t + decay * 7, o.damp ? t + d + 0.5 : Infinity);
  if (!r.claim('music', t, t + decay * 3)) return;
  const c = r.ctx, g = c.createGain(), a = o.attack ?? 0.003, top = v * o.gain;
  g.connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(top, t + a); g.gain.setTargetAtTime(0, t + a, decay);
  if (o.damp) g.gain.setTargetAtTime(0, t + Math.max(d, a), 0.05);
  let into: AudioNode = g;
  if (o.cut) {
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(o.cut[0] * (0.5 + v * 0.6) + f, t); lp.frequency.setTargetAtTime(o.cut[1] + f, t, o.cut[2]); lp.connect(g); into = lp;
  }
  const main = r.osc(into, o.wave, f, t, end, true);
  if (o.twin) r.osc(into, o.wave, f * 2 ** (o.twin / 1200), t, end, true);
  for (const [k, l, dk] of o.over ?? []) {
    if (f * k > 7000) continue;
    const og = c.createGain(); og.connect(g); og.gain.setValueAtTime(l, t); og.gain.setTargetAtTime(0, t, dk);
    r.osc(og, 'sine', f * k, t, Math.min(end, t + dk * 7), true);
  }
  if (o.trem) { const dep = c.createGain(); r.osc(dep, 'sine', 5.2, t, end); dep.gain.value = top * o.trem; dep.gain.setTargetAtTime(0, t, decay); dep.connect(g.gain); }
  r.free(main, g);
};

export const BAND = {
  clarinet: blown({ wave: 'clarinet', attack: 0.028, release: 0.045, cut: 2100, bright: 2.4, vib: 9, vibRate: 5, gain: 0.3, breath: 0.03 }),
  trumpet: blown({ wave: 'trumpet', attack: 0.022, release: 0.04, cut: 1300, bright: 2, vib: 14, vibRate: 5.6, gain: 0.52, scoop: 0.7 }),
  whistle: blown({ wave: 'whistle', attack: 0.045, release: 0.06, cut: 4000, vib: 17, vibRate: 5.3, gain: 0.3, scoop: 0.8, breath: 0.16 }),
  hum: blown({ wave: 'hum', attack: 0.075, release: 0.09, cut: 420, bright: 1.6, vib: 22, vibRate: 4.6, gain: 0.14, scoop: 1.1, detune: 4 }),
  accordion: blown({ wave: 'reed', attack: 0.05, release: 0.06, cut: 1700, bright: 1.5, vib: 0, vibRate: 5, gain: 0.13, detune: 7 }),
  pad: blown({ wave: 'reed', attack: 0.22, release: 0.2, cut: 500, bright: 0.9, vib: 0, vibRate: 5, gain: 0.12, detune: 8 }),
  tuba: blown({ wave: 'tuba', attack: 0.02, release: 0.05, cut: 420, bright: 2, vib: 0, vibRate: 5, gain: 0.26, scoop: 0.4 }),
  vibes: struck({ wave: 'sine', decay: 0.62, gain: 0.31, over: [[4, 0.16, 0.12], [10, 0.03, 0.03]], trem: 0.16 }),
  marimba: struck({ wave: 'sine', decay: 0.17, gain: 0.5, attack: 0.002, over: [[3.93, 0.2, 0.035], [9.2, 0.06, 0.012]] }),
  bells: struck({ wave: 'sine', decay: 0.5, gain: 0.3, over: [[2.76, 0.18, 0.12], [5.4, 0.05, 0.04]] }),
  piano: struck({ wave: 'piano', decay: 0.42, gain: 0.33, attack: 0.004, cut: [3600, 900, 0.16], twin: 3, damp: true }),
  nylon: struck({ wave: 'pluck', decay: 0.3, gain: 0.34, cut: [3200, 800, 0.1], damp: true }),
  uke: struck({ wave: 'pluck', decay: 0.17, gain: 0.3, cut: [4200, 1300, 0.07] }),
  pizz: struck({ wave: 'pluck', decay: 0.11, gain: 0.42, cut: [1500, 400, 0.05] }),
  bass: struck({ wave: 'bass', decay: 0.4, gain: 0.4, attack: 0.006, cut: [1500, 300, 0.11], damp: true }),
} satisfies Record<string, Play>;
export type BandId = keyof typeof BAND;

/** The same note played backwards: it swells, then stops short. One plain voice stands in for the whole band. */
export function backwards(r: Rig, out: AudioNode, t: number, d: number, m: number, v: number) {
  const len = Math.max(0.09, Math.min(d, 0.9)), end = t + len + 0.05;
  if (!r.claim('music', t, end)) return;
  const g = r.ctx.createGain(); g.connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.05, t + len * 0.4); g.gain.linearRampToValueAtTime(v * 0.32, t + len); g.gain.linearRampToValueAtTime(0, end);
  r.free(r.osc(g, 'triangle', hz(m), t, end + 0.01, true), g);
}
