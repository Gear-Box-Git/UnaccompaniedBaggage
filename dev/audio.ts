/** Sound bench: press to listen, and offline rendering for tools/audio-check.mjs. Not shipped. */
import type { Flow } from '../src/app/bus';
import { Sound } from '../src/audio';
import { SURFACES } from '../src/audio/dsp';
import { SOUND_IDS, type SoundId } from '../src/audio/fx';
import { BAND, type BandId } from '../src/audio/instruments';
import { LEAD, type Chan } from '../src/audio/score';
import { TUNE_IDS, tune } from '../src/audio/tunes';
import { LOOP_IDS, type LoopId } from '../src/audio/world';
import { createState } from '../src/sim/sim';
import { compileLevel } from '../src/sim/level';
import { BAG_KINDS, type BagKind, type LevelDef, type SimState } from '../src/sim/types';

const LONG = 60;
const def = (bags: BagKind[], area: LevelDef['area'] = 'checkin'): LevelDef => ({ format: 1, id: 'bench', name: 'Bench', area, map: ['.'.repeat(LONG), '#'.repeat(LONG)], hatch: { x: 1, y: 1, dir: 1, interval: 1 }, gate: { x: LONG - 1, y: 1 }, bags: bags.map((kind) => ({ kind })), need: 1, time: 100, shelf: {} });
/** Bags strolling on a long floor, for footsteps on their own. */
function crowd(bags: BagKind[], area: LevelDef['area'] = 'checkin') {
  const L = compileLevel(def(bags, area)), S: SimState = createState(L);
  S.bags.forEach((b, i) => { b.phase = 'walk'; b.y = 1000; b.x = 2000 + ((i * 7919) % 56000); });
  return { L, S };
}
export interface Stats { peak: number; rms: number; dc: number; gap: number; jump: number; high: number; seconds: number; loudest: number; dropped: number }
function stats(b: AudioBuffer, dropped: number, from = 0): Stats {
  const n = b.length, sr = b.sampleRate, a = b.getChannelData(0), c = b.getChannelData(1), s0 = Math.floor(from * sr);
  let peak = 0, sum = 0, dc = 0, dcr = 0, jump = 0, gap = 0, quiet = 0, hi = 0, loudest = 0, w = 0, wn = 0, lo = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 4000) / sr);
  for (let i = s0; i < n; i++) {
    const l = a[i], r = c[i], m = Math.max(Math.abs(l), Math.abs(r));
    peak = Math.max(peak, m); sum += (l * l + r * r) / 2; dc += l; dcr += r;
    if (i > s0 + 1) jump = Math.max(jump, Math.abs(l - 2 * a[i - 1] + a[i - 2]));
    if (m < 0.0025) { quiet++; gap = Math.max(gap, quiet); } else quiet = 0;
    lo += k * (l - lo); hi += (l - lo) ** 2;
    w += (l * l + r * r) / 2; if (++wn === Math.floor(sr * 0.4)) { loudest = Math.max(loudest, w / wn); w = wn = 0; }
  }
  const len = n - s0, db = (x: number) => Math.round(200 * Math.log10(Math.max(1e-6, x))) / 10;
  return { peak: db(peak), rms: db(Math.sqrt(sum / len)), dc: Math.max(Math.abs(dc), Math.abs(dcr)) / len, gap: gap / sr, jump, high: Math.round((hi / Math.max(1e-12, sum)) * 1000) / 1000, seconds: len / sr, loudest: db(Math.sqrt(loudest || sum / len)), dropped };
}
let kept: AudioBuffer | null = null;
/** Renders `seconds` of sound, calling `act` many times a second as the game would. */
async function render(seconds: number, act: (s: Sound, t: number) => void, step = 0.05, sr = 44100): Promise<{ s: Sound; b: AudioBuffer }> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr), s = new Sound(ctx);
  act(s, 0);
  for (let t = step; t < seconds - 0.01; t += step) void ctx.suspend(t).then(() => { act(s, ctx.currentTime); void ctx.resume(); });
  kept = await ctx.startRendering();
  return { s, b: kept };
}
/** Loudness in dB, weighted roughly as ears hear it. */
async function heard(b: AudioBuffer) {
  const o = new OfflineAudioContext(2, b.length, b.sampleRate), s = o.createBufferSource(), h = o.createBiquadFilter(); s.buffer = b; h.type = 'highpass'; h.frequency.value = 350; h.Q.value = 0.5; s.connect(h); h.connect(o.destination); s.start();
  return stats(await o.startRendering(), 0, 0.1).rms;
}
type Step = { mode: Flow; until: number };
const api = {
  players: Object.keys(BAND) as BandId[], tunes: TUNE_IDS, sounds: SOUND_IDS, loops: LOOP_IDS, kinds: BAG_KINDS, surfaces: SURFACES, lengths: Object.fromEntries(TUNE_IDS.map((i) => [i, (tune(i).length / tune(i).bpm) * 60])),
  async tune(id: string, seconds: number) { const { s, b } = await render(seconds, (x, t) => { if (t === 0) x.music(id); x.tick(); }, 0.1); return stats(b, s.rig.dropped, 0.3); },
  /** One player on a plain scale, at tune strength, to match them by ear. */
  async player(id: BandId) {
    const { b } = await render(5, (x, t) => { if (t === 0) for (let i = 0, at = 0.05; i < 12; i++) { const d = i % 3 === 2 ? 0.75 : 0.27; BAND[id](x.rig, x.rig.duckGain, at, d * 0.9, 65 + [0, 2, 4, 7, 9, 12, 14, 12, 9, 7, 4, 0][i], 0.85 * (LEAD[id] ?? 1)); at += d; } }, 1);
    return heard(b);
  },
  /** The last few beats and the start again, to hear the join. */
  async seam(id: string, seconds: number) { const { s, b } = await render(seconds, (x, t) => { if (t === 0) { x.music('none'); x.music(id); x.band!.seek(x.band!.tune.length - 5); } x.tick(); }, 0.1); return stats(b, s.rig.dropped, 0.4); },
  /** One group of players on its own, weighted roughly as ears hear it, in dB. */
  async stem(id: string, chan: Chan, seconds: number) {
    const { b } = await render(seconds, (x, t) => { if (t === 0) { x.music(id); for (const [k, g] of Object.entries(x.band!.chans)) if (k !== chan) g.gain.value = 0; } x.tick(); }, 0.1);
    return heard(b);
  },
  async sound(id: SoundId, n = 1) { const { s, b } = await render(3, (x, t) => { if (t === 0) x.play(id, 0, 1, n); }, 1); return stats(b, s.rig.dropped); },
  async loop(id: LoopId, v: number) { const { s, b } = await render(3, (x, t) => { if (t === 0) x.world.loop(id, v, 0); }, 1); return stats(b, s.rig.dropped, 0.5); },
  /** Footsteps only. */
  async walk(bags: BagKind[], seconds: number, area: LevelDef['area'] = 'checkin') {
    const { L, S } = crowd(bags, area);
    const { s, b } = await render(seconds, (x, t) => { S.tick = Math.round(t * 60); x.rig.effects.gain.value = 0; x.world.follow({ state: S, mode: 'play', done: false, level: L }, area, t); }, 1 / 60);
    return stats(b, s.rig.dropped);
  },
  /** An area's tune through a list of moods, with the clock running down to `end`. */
  async flow(id: string, plan: Step[], end = 999) {
    const { L, S } = crowd(['regular', 'little', 'briefcase', 'trunk']), total = plan.at(-1)!.until; let tick = 0, last = 0;
    const { s, b } = await render(total, (x, t) => {
      if (t === 0) x.music(id);
      const mode = plan.find((p) => t < p.until)?.mode ?? 'play'; tick += (t - last) * 60 * (mode === 'fast' ? 4 : mode === 'rewind' ? -3 : mode === 'play' ? 1 : 0); last = t; S.tick = Math.round(Math.max(0, tick));
      x.flow({ state: S, mode, secondsLeft: end - t, done: false, level: L }); x.tick();
    }, 1 / 60);
    return stats(b, s.rig.dropped, 0.3);
  },
  /** The flight leaves at 3 s, a fanfare plays, the tune returns softly, and at 12 s he rewinds and plays on. */
  async verdict(cue: string) {
    const { L, S } = crowd(['regular', 'trunk']); let said = false; const heard: string[] = [];
    const { s, b } = await render(18, (x, t) => {
      if (t === 0) x.music('checkin');
      const over = t >= 3 && t < 12; S.tick = Math.round(t * 60); S.over = over ? 'departed' : null;
      if (over && !said) { said = true; x.events([{ type: 'over', tick: S.tick, bag: -1, x: 0, y: 0 }], S); x.ui('star'); x.music(cue); x.music('checkin'); }
      x.flow({ state: S, mode: over ? 'over' : t >= 12 && t < 14 ? 'rewind' : 'play', secondsLeft: 40, done: over, level: L }); x.tick();
      const now = x.playing; if (heard.at(-1) !== now) heard.push(now);
    }, 1 / 60);
    return { ...stats(b, s.rig.dropped), heard };
  },
  /** The worst case: last seconds, sixty bags, everything open and going off at once. */
  async riot(seconds: number) {
    const { L, S } = crowd(Array.from({ length: 60 }, (_, i) => BAG_KINDS[i % 4]));
    S.bags.slice(0, 6).forEach((b, i) => { b.open = true; b.items = [(['fan', 'magnet', 'clock'] as const)[i % 3]]; });
    let k = 0; const { s, b } = await render(seconds, (x, t) => {
      if (t === 0) x.music('belts');
      S.tick = Math.round(t * 60); x.flow({ state: S, mode: 'play', secondsLeft: seconds - t, done: false, level: L }); x.tick();
      if (S.tick % 4 === 0) x.play(SOUND_IDS[k++ % SOUND_IDS.length], Math.sin(k), 1, 3);
    }, 1 / 60);
    return stats(b, s.rig.dropped);
  },
  /** Milliseconds of main-thread time a frame, on a real clock, with sixty bags in the last ten seconds. */
  async cost(frames: number) {
    const { L, S } = crowd(Array.from({ length: 60 }, (_, i) => BAG_KINDS[i % 4])), ctx = new AudioContext(), x = new Sound(ctx); await ctx.resume(); x.music('belts');
    let used = 0, worst = 0;
    for (let i = 0; i < frames; i++) {
      await new Promise(requestAnimationFrame); const a = performance.now(); S.tick++;
      x.flow({ state: S, mode: 'play', secondsLeft: 8, done: false, level: L }); if (i % 3 === 0) x.tick(); const d = performance.now() - a; used += d; if (i > 10) worst = Math.max(worst, d);
    }
    await ctx.close(); return { mean: used / frames, worst };
  },
  /** The last thing rendered, as 16-bit samples in base64. */
  wav() {
    const b = kept!, l = b.getChannelData(0), r = b.getChannelData(1), o = new Int16Array(b.length * 2);
    for (let i = 0; i < b.length; i++) { o[i * 2] = l[i] * 32767; o[i * 2 + 1] = r[i] * 32767; }
    const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  },
};
export type Bench = typeof api;
(window as unknown as { bench: Bench }).bench = api;

/* ---- listening by hand ---- */
let live: Sound | null = null;
const wake = () => { if (!live) { live = new Sound(new AudioContext()); setInterval(() => live!.tick(), 40); } return live; };
const bar = document.getElementById('bar')!;
const row = (title: string, ids: readonly string[], f: (id: string) => void) => { const h = document.createElement('h2'); h.textContent = title; bar.append(h); for (const id of ids) { const b = document.createElement('button'); b.textContent = id; b.onclick = () => f(id); bar.append(b); } };
row('Tunes', [...TUNE_IDS, 'none'], (id) => wake().music(id));
row('Effects', SOUND_IDS, (id) => wake().play(id as SoundId, 0, 1, 3));
row('Loops, two seconds each', LOOP_IDS, (id) => { const s = wake(); s.world.loop(id as LoopId, 0.2, s.now); setTimeout(() => s.world.loop(id as LoopId, 0, s.now), 2000); });
row('Footsteps', BAG_KINDS.flatMap((k) => SURFACES.map((f) => `${k} ${f}`)), (id) => { const s = wake(), [k, f] = id.split(' '); for (let i = 0; i < 6; i++) s.world.step(k as BagKind, f as (typeof SURFACES)[number], s.now + 0.02 + i * (k === 'trunk' ? 0.69 : 0.24), i / 3 - 0.8, 0.5); });
