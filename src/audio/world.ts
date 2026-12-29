/** The sounds that follow the picture: footsteps, and everything that hums, whirrs, rings, snores or blows for as long as it lasts. */
import type { Flow } from '../app/bus';
import { windOn } from '../sim/sim';
import { Cell, type Level } from '../sim/level';
import { SUB, type AreaId, type BagKind, type SimState } from '../sim/types';
import { BAG } from '../sim/tuning';
import type { Surface } from './dsp';
import { glide, type Rig } from './rig';

const FLOOR: Record<AreaId, Surface> = { checkin: 'floor', belts: 'floor', dutyfree: 'floor', wetfloor: 'wet', rooftop: 'roof', hold: 'hull' };
/** Same strides as the drawing (render/crowd.ts), so shoes are heard when they are seen to land. */
const STRIDE: Record<BagKind, number> = { regular: 0.86, little: 0.5, briefcase: 0.86, trunk: 1 };
const LOUD: Record<BagKind, number> = { regular: 0.2, little: 0.18, briefcase: 0.2, trunk: 0.8 };
/** Footfalls heard per second in a crowd; Trunks have their own allowance so one is never lost in it. */
const CROWD = 30, HEAVY = 7;

export const LOOP_IDS = ['fan', 'magnet', 'ring', 'belt', 'water', 'wind', 'hull', 'hall', 'trolley', 'tape'] as const;
export type LoopId = (typeof LOOP_IDS)[number];
interface Loop { gain: GainNode; pan: StereoPannerNode | null; level: number; at: number }

function buildLoop(rig: Rig, id: LoopId): Loop {
  const c = rig.ctx, t = c.currentTime, gain = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
  gain.gain.value = 0; if (pan) { gain.connect(pan); pan.connect(rig.effects); } else gain.connect(rig.effects);
  const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
  const osc = (type: OscillatorType, f: number, to: AudioNode) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); return o; };
  const filt = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const hiss = (to: AudioNode, rate = 1) => { const n = c.createBufferSource(); n.buffer = rig.noise(); n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(t); };
  /** Slow or fast wavering of any control. */
  const link = (f: number, depth: number, p: AudioParam, type: OscillatorType) => { const o = c.createOscillator(), d = c.createGain(); o.type = type; o.frequency.value = f; d.gain.value = depth; o.connect(d); d.connect(p); o.start(t); };
  switch (id) {
    case 'fan': { const am = g(0.7, gain); link(21, 0.3, am.gain, 'sine'); hiss(filt('bandpass', 620, 0.8, am)); osc('sawtooth', 126, filt('lowpass', 420, 0.8, g(0.16, am))); break; }
    case 'magnet': { const am = g(0.75, gain); link(3.1, 0.25, am.gain, 'sine'); osc('sawtooth', 110, filt('lowpass', 360, 1.2, g(0.5, am))); osc('sawtooth', 110.9, filt('lowpass', 360, 1.2, g(0.4, am))); osc('sine', 330, g(0.12, am)); break; }
    case 'ring': { const am = g(0.5, gain); link(12.5, 0.5, am.gain, 'triangle'); osc('sine', 1046, g(0.5, am)); osc('sine', 1318, g(0.34, am)); osc('sine', 2790, g(0.06, am)); hiss(filt('bandpass', 1600, 3, g(0.12, am))); break; }
    case 'belt': { const am = g(0.7, gain); link(2.4, 0.3, am.gain, 'sawtooth'); hiss(filt('lowpass', 260, 0.7, g(1.3, am)), 0.6); osc('triangle', 62, g(0.4, gain)); osc('triangle', 124.4, g(0.1, gain)); const ck = g(0.03, gain); link(4.8, 0.03, ck.gain, 'square'); hiss(filt('bandpass', 850, 3, ck)); break; }
    case 'water': { const a = filt('bandpass', 520, 0.8, g(0.6, gain)); link(0.23, 190, a.frequency, 'sine'); hiss(a); const b = g(0.2, gain); link(0.31, 0.16, b.gain, 'sine'); hiss(filt('bandpass', 1300, 1.2, b), 0.8); break; }
    case 'wind': { const a = filt('bandpass', 420, 1.4, gain); link(0.17, 170, a.frequency, 'sine'); link(0.41, 60, a.frequency, 'sine'); hiss(a, 0.7); break; }
    case 'hull': { osc('triangle', 58, g(0.55, gain)); osc('triangle', 58.7, g(0.45, gain)); osc('sine', 116.5, g(0.22, gain)); const a = g(0.6, gain); link(0.29, 0.22, a.gain, 'sine'); hiss(filt('lowpass', 210, 0.6, a), 0.5); break; }
    case 'hall': { const a = g(0.8, gain); link(0.13, 0.2, a.gain, 'sine'); hiss(filt('lowpass', 420, 0.5, a), 0.5); break; }
    case 'trolley': { const am = g(0.55, gain); link(16, 0.45, am.gain, 'sawtooth'); hiss(filt('bandpass', 780, 1.3, am), 0.8); hiss(filt('lowpass', 180, 0.7, g(0.9, gain)), 0.6); break; }
    case 'tape': { const a = filt('bandpass', 1250, 2.4, gain); link(11, 330, a.frequency, 'triangle'); hiss(a, 1.3); const w = osc('sine', 610, g(0.05, gain)); link(7, 90, w.frequency, 'triangle'); break; }
  }
  return { gain, pan, level: 0, at: 0 };
}

export interface FlowIn { state: SimState; mode: Flow; done: boolean; level?: Level }
export class World {
  private readonly loops = new Map<LoopId, Loop>();
  private readonly feet = new Map<number, number>();
  private crowd = CROWD / 6; private heavy = 2; private last = 0; private turn = 0; private takes = 0;
  private snore: number[] = []; private tickSeen = 0; private blocks: number[] = []; private rolled = -1;
  constructor(private readonly rig: Rig, private readonly snoring: (pan: number) => void) {}

  /** -1 to 1 across the level. */
  pan(x: number, level?: Level) { return Math.max(-0.85, Math.min(0.85, (x / SUB / (level?.w ?? 24)) * 1.7 - 0.85)); }

  loop(id: LoopId, v: number, now: number, pan = 0, tau = 0.09) {
    let l = this.loops.get(id);
    if (!l) { if (v === 0) return; this.loops.set(id, (l = buildLoop(this.rig, id))); }
    if (Math.abs(v - l.level) > 0.004 || (v === 0 && l.level !== 0)) { l.level = v; glide(l.gain.gain, v, now, tau); }
    if (l.pan && v > 0 && now - l.at > 0.05) { l.at = now; l.pan.pan.setTargetAtTime(pan * 0.7, now, 0.05); }
  }
  hush(now: number, tau = 0.12) { for (const id of LOOP_IDS) this.loop(id, 0, now, 0, tau); this.feet.clear(); }

  /** Once a frame. */
  follow(f: FlowIn, area: AreaId, now: number) {
    const { state: S, level: L } = f, live = (f.mode === 'play' || f.mode === 'fast') && !f.done, back = f.mode === 'rewind';
    const dt = Math.min(0.1, Math.max(0, now - this.last)); this.last = now;
    if (Math.abs(S.tick - this.tickSeen) > 60) this.feet.clear();
    this.tickSeen = S.tick;

    // Things that last as long as somebody holds them open.
    const sum = { fan: [0, 0], magnet: [0, 0], ring: [0, 0] };
    if (live) for (const b of S.bags) {
      if (!b.open) continue;
      for (const k of b.items) {
        const s = k === 'fan' ? sum.fan : k === 'magnet' ? sum.magnet : k === 'clock' && b.openFor < 300 ? sum.ring : null;
        if (s) { s[0] += k === 'clock' ? 1 - b.openFor / 420 : 1; s[1] += this.pan(b.x, L); }
      }
    }
    const hold = (id: 'fan' | 'magnet' | 'ring', v: number, tau: number) => { const [n, p] = sum[id]; this.loop(id, n ? v * Math.min(1.8, Math.sqrt(n)) : 0, now, n ? Math.max(-1, Math.min(1, p / Math.max(1, Math.ceil(n)))) : 0, tau); };
    hold('fan', 0.2, 0.16); hold('magnet', 0.13, 0.1); hold('ring', 0.15, 0.03);

    // The place itself. Quieter while time is stopped, so thinking is quiet too.
    const air = back ? 0 : live ? 1 : 0.4, wet = L ? !!L.def.water?.length : area === 'wetfloor', belts = L ? L.belt.some((v) => v !== 0) : area === 'belts';
    this.loop('belt', belts ? 0.085 * (live ? 1 : 0) : 0, now, 0, 0.25);
    this.loop('water', wet ? 0.1 * air : 0, now, 0, 0.4);
    this.loop('hull', area === 'hold' ? 0.085 * air : 0, now, 0, 0.4);
    this.loop('hall', area === 'checkin' || area === 'dutyfree' || area === 'belts' ? 0.05 * air : 0, now, 0, 0.4);
    let gust = 0, gp = 0;
    if (live && L?.def.winds) L.def.winds.forEach((w, i) => { if (windOn(L, i, S.tick)) { gust++; gp += this.pan((w.x + w.w / 2) * SUB, L); } });
    const breeze = area === 'rooftop' ? 0.06 * air : 0;
    this.loop('wind', breeze + 0.24 * Math.min(1.5, gust), now, gust ? gp / gust : 0, 0.35);

    // Anything on wheels that moved since the last frame.
    let roll = 0, rp = 0;
    if (live && this.rolled === S.blocks.length) S.blocks.forEach((b, i) => { const d = Math.abs(b.x - this.blocks[i]); if (d > 4 && d < 600) { roll++; rp += this.pan(b.x, L); } });
    this.rolled = S.blocks.length; this.blocks = S.blocks.map((b) => b.x);
    if (dt > 0) this.loop('trolley', roll ? 0.14 * Math.min(1.5, Math.sqrt(roll)) : 0, now, roll ? rp / roll : 0, 0.06);

    this.loop('tape', back ? 0.13 : 0, now, 0, 0.05);
    S.dogs.forEach((d, i) => {
      if (!live || d.phase !== 'sleep') { this.snore[i] = now + 0.8; return; }
      if (now >= (this.snore[i] ?? now + 0.8)) { this.snoring(this.pan(d.x, L)); this.snore[i] = now + 3.7; } else this.snore[i] ??= now + 0.8;
    });
    if (live) this.steps(S, L, area, now, dt, f.mode === 'fast' ? 0.55 : 1); else this.feet.clear();
  }

  private steps(S: SimState, L: Level | undefined, area: AreaId, now: number, dt: number, loud: number) {
    this.crowd = Math.min(CROWD / 6, this.crowd + CROWD * dt); this.heavy = Math.min(2, this.heavy + HEAVY * dt);
    const n = S.bags.length; let walking = 0;
    for (const b of S.bags) if (b.phase === 'walk' && !b.open && b.frozen === 0) walking++;
    // Many feet: each one softer, so the crowd as a whole grows only a little.
    const each = loud / Math.sqrt(1 + Math.max(0, walking - 1) * 0.035);
    const from = this.turn++;
    for (let k = 0; k < n; k++) {
      const b = S.bags[(k + from * 7) % n], up = b.phase === 'climb';
      if (!(b.phase === 'walk' || up) || b.open || b.frozen > 0) { this.feet.delete(b.id); continue; }
      const foot = up ? Math.floor(b.climb / 283) : Math.floor((((S.tick * BAG[b.kind].speed) / SUB / STRIDE[b.kind]) + b.id * 0.37) * 2 - 0.5);
      const was = this.feet.get(b.id); this.feet.set(b.id, foot);
      if (was === undefined || was === foot) continue;
      if (b.kind === 'trunk') { if (this.heavy < 1) continue; this.heavy--; } else { if (this.crowd < 1) continue; this.crowd--; }
      let on: Surface = up ? 'wood' : FLOOR[area];
      if (!up && L) { const cell = L.cells[(Math.floor(b.y / SUB) - 1) * L.w + Math.floor(b.x / SUB)]; if (cell >= Cell.BeltR) on = 'belt'; }
      this.step(b.kind, on, now + (b.id % 5) * 0.0025, this.pan(b.x, L), LOUD[b.kind] * (b.kind === 'trunk' ? loud : each) * (foot % 2 ? 1 : 0.86));
    }
    S.dogs.forEach((d, i) => {
      if (d.phase === 'sleep') return;
      const foot = Math.floor(d.x / 330), was = this.feet.get(-1 - i); this.feet.set(-1 - i, foot);
      if (was !== undefined && was !== foot) { this.step('dog', FLOOR[area], now, this.pan(d.x, L), 0.2 * loud); this.step('dog', FLOOR[area], now + 0.055, this.pan(d.x, L), 0.14 * loud); }
    });
  }
  step(shoe: BagKind | 'dog', on: Surface, t: number, pan: number, v: number) {
    const take = (this.takes = (this.takes + 1) % 12), b = this.rig.step(shoe, on, take % 4);
    if (!this.rig.claim('steps', t, t + b.duration)) return;
    const g = this.rig.ctx.createGain(); g.gain.value = v; const p = this.rig.pan(this.rig.steps, pan); g.connect(p);
    this.rig.free(this.rig.sample(g, b, t, 0.96 + (take % 5) * 0.02), g, ...(p === this.rig.steps ? [] : [p]));
  }
}
