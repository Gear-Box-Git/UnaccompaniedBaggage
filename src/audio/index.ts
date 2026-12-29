/** Contract for sound. Everything is synthesised; it listens to the signals in app/bus.ts and is told nothing else. */
import { on, type Signals } from '../app/bus';
import type { Level } from '../sim/level';
import { AREAS, type AreaId, type SimEvent, type SimState } from '../sim/types';
import { HEAR, Pen, SOUNDS, type SoundId } from './fx';
import { Player, type Mood } from './player';
import { glide, Rig, type Bus } from './rig';
import { TUNE_DEFS, tune, type TuneId } from './tunes';
import { World } from './world';

export type { Bus } from './rig';
/** Fanfares, which play once over the area's tune and hand back to it. */
const CUES = ['pass', 'gold', 'missed'] as const;
type Cue = (typeof CUES)[number];
const isArea = (id: string): id is AreaId => (AREAS as readonly string[]).includes(id);
/** Names other parts of the game use for a tune. The scenes between areas share one. */
const named = (id: string) => {
  const s = id.replace(/^scene-/, '');
  return s === 'passed' ? 'pass' : s === 'editor' ? 'title' : s !== id && isArea(s) ? 'story' : s;
};
const isCue = (id: string): id is Cue => (CUES as readonly string[]).includes(id);

/** The whole sound of the game on one audio context. index.ts holds the live one; tools/audio-check.mjs makes others offline. */
export class Sound {
  readonly rig: Rig; readonly world: World;
  band: Player | null = null; private cue: Player | null = null; private cueEnds = 0;
  private want = 'none'; private area: AreaId = 'checkin';
  private flowAt = -9; private mode: Signals['flow']['mode'] | null = null; private wasOver = false;
  private level: Level | undefined; private readonly recent = new Map<string, number>();

  constructor(ctx: BaseAudioContext) { this.rig = new Rig(ctx); this.world = new World(this.rig, (p) => this.play('snore', p, 0.4)); }
  get now() { return this.rig.ctx.currentTime; }

  /** What the band is on, for the bench. */
  get playing() { return this.cue?.tune.id ?? this.band?.tune.id ?? 'none'; }

  /** One effect. The same one again within a moment is dropped; a flurry gets quieter. */
  play(id: SoundId, pan = 0, v = 1, n = 0) {
    const t = this.now, last = this.recent.get(id) ?? -1;
    if (t - last < 0.03) return;
    this.recent.set(id, t);
    const key = TUNE_DEFS[(this.band?.tune.id ?? 'title') as TuneId], p = new Pen(this.rig, t + 0.004, pan, v * (t - last < 0.12 ? 0.6 : 1), n, key.key, key.scale);
    SOUNDS[id](p); p.done();
  }

  /** Changes the tune. The same one again carries straight on. */
  music(name: string) {
    const id = named(name);
    if (isCue(id)) return this.fanfare(id);
    if (id === this.want) return;
    this.want = id;
    const t = this.now, was = this.band;
    if (isArea(id)) this.area = id;
    this.endCue(t);
    was?.stop(t, 0.18); this.retire(was);
    this.mode = null; this.band = null;
    this.mood('play', t);
    if (id in TUNE_DEFS) { const d = was ? 0.32 : 0.05; this.band = new Player(this.rig, tune(id as TuneId), t + d); this.band.pump(t); }
  }
  private readonly old: { p: Player; at: number }[] = [];
  private retire(p: Player | null) { if (p) this.old.push({ p, at: this.now + 2.2 }); }
  private moodNow: Mood = 'play';
  private mood(m: Mood, t: number) {
    this.moodNow = m;
    if (this.band) this.band.setMood(m, t);
    else { glide(this.rig.tone.frequency, 9500, t, 0.1); glide(this.rig.bend.offset, 0, t, 0.05); }
  }

  fanfare(id: Cue) {
    const t = this.now;
    if (this.cue && t < this.cueEnds && this.cue.tune.id === id) return;
    this.endCue(t);
    // The band drops out for the fanfare, then comes back softly.
    this.mood('still', t); glide(this.rig.tone.frequency, 9500, t, 0.03);
    this.band?.stop(t, 0.07); this.retire(this.band); this.band = null;
    this.cue = new Player(this.rig, tune(id), t + 0.14);
    this.cueEnds = t + 0.14 + (tune(id).length / tune(id).bpm) * 60;
    this.cue.pump(t);
  }
  private endCue(t: number) { if (!this.cue) return; this.cue.stop(t, 0.08); this.retire(this.cue); this.cue = null; }

  events(events: SimEvent[], S: SimState) {
    for (const e of events) {
      const b = e.bag >= 0 ? S.bags[e.bag] : null, home = e.type === 'home' ? S.bags.filter((o) => o.phase === 'home' && (o.doneAt < e.tick || o.id <= e.bag)).length : 0;
      const block = e.type === 'blockland' ? (S.blocks.find((k) => Math.abs(k.x - e.x) < 500 && Math.abs(k.y - e.y) < 500)?.kind ?? 'crate') : 'crate';
      const pan = e.type === 'bank' ? 0 : this.world.pan(e.x, this.level);
      for (const h of HEAR[e.type](e, { items: b?.items ?? [], heavy: b?.kind === 'trunk', home, need: this.level?.def.need ?? -1, block })) this.play(h.id, pan, h.v ?? 1, h.n ?? 0);
      if (e.type === 'home') this.duck(0.62, 0.35);
      if (e.type === 'over' && S.over === 'departed') this.play('depart', 0, 0.7);
    }
  }
  /** Leans the music back for a moment. */
  private duck(to: number, d: number) { const t = this.now, g = this.rig.duckGain.gain; glide(g, to, t, 0.03); g.setTargetAtTime(1, t + d, 0.2); }

  flow(f: Signals['flow']) {
    const t = this.now;
    this.level = f.level; this.flowAt = t;
    // Rewound, restarted or on to the next flight: the fanfare is over.
    if (this.wasOver && !f.done) { this.endCue(t); this.revive(t); }
    this.wasOver = f.done;
    if (this.band) { this.band.left = f.mode === 'play' || f.mode === 'fast' ? f.secondsLeft : Infinity; this.band.hurry = f.mode === 'fast' ? 1.12 : 1; }
    if (f.mode !== this.mode) {
      if (this.mode === 'rewind') this.play('reel', 0, 0.7);
      this.mode = f.mode;
    }
    this.settle(t);
    this.world.follow(f, this.area, t);
  }
  /** Sets the band's mood from how time is running. */
  private settle(t: number) {
    const m = this.mode, mood: Mood = m === 'rewind' ? 'back' : m === 'pause' || m === 'over' ? 'still' : m === 'ready' ? 'wait' : 'play';
    if (this.band && mood !== this.moodNow) this.mood(mood, t);
  }
  /** Brings the area's tune back after a fanfare. */
  private revive(t: number) {
    if (this.band || !(this.want in TUNE_DEFS)) return;
    this.band = new Player(this.rig, tune(this.want as TuneId), t + 0.05, 0.6);
    const m = this.moodNow; this.moodNow = 'play'; this.mood('play', t); if (m !== 'play') this.settle(t);
  }
  ui(k: Signals['ui']) { this.play(`ui-${k}`, 0, 0.8); }

  /** Runs often: writes the next notes and tidies up. */
  tick() {
    const t = this.now; this.rig.warm();
    if (this.cue) { if (!this.cue.done) this.cue.pump(t); if (t > this.cueEnds) { this.retire(this.cue); this.cue = null; this.revive(t); } }
    this.band?.pump(t);
    // No frames from a level for a while: it is no longer on screen.
    if (t - this.flowAt > 0.5 && this.flowAt > 0) { this.world.hush(t); this.flowAt = -9; }
    while (this.old.length && this.old[0].at < t) this.old.shift()!.p.cut();
  }
}

/* ------------------------------------------------------------ the live one */
let sound: Sound | null = null, ctx: AudioContext | null = null, failed = false, hidden = false;
const volumes: Record<Bus, number> = { master: 1, music: 1, effects: 1, steps: 1 };
let music = 'none';
const running = () => (sound && ctx?.state === 'running' ? sound : null);
/** Sliders feel even when loudness follows a gentle curve. */
const applyVolume = (b: Bus, soon = 0.03) => { if (sound) glide(sound.rig[b].gain, volumes[b] ** 1.5, sound.now, soon); };
/** Nothing in here may ever stop the game. */
const safely = (f: () => void) => { try { f(); } catch (e) { console.warn('Sound:', e); } };

/** Call from the first key press or click (browsers need one). Safe to call again. */
export function initAudio(): void {
  if (failed) return;
  if (!ctx) {
    try {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) { failed = true; return; }
      ctx = new C({ latencyHint: 'interactive' }); sound = new Sound(ctx);
      for (const b of Object.keys(volumes) as Bus[]) sound.rig[b].gain.value = volumes[b] ** 1.5;
      setInterval(() => safely(() => running()?.tick()), 40);
      ctx.onstatechange = () => safely(() => { if (ctx?.state === 'running') sound?.music(music); });
      document.addEventListener('visibilitychange', () => setSuspended(document.hidden));
    } catch (e) { failed = true; ctx = null; sound = null; console.warn('Sound is off:', e); return; }
  }
  if (!hidden && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
  safely(() => running()?.music(music));
}
/** 0 to 1. */
export function setVolume(bus: Bus, v: number): void { volumes[bus] = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1)); safely(() => applyVolume(bus)); }
/** Stops everything when the window is hidden. */
export function setSuspended(s: boolean): void {
  hidden = s;
  if (!ctx || ctx.state === 'closed') return;
  void (s ? ctx.suspend() : ctx.resume()).catch(() => {});
}

on('music', (id) => { if (!isCue(named(id))) music = id; safely(() => running()?.music(id)); });
on('sim', ({ events, state }) => safely(() => running()?.events(events, state)));
on('flow', (f) => safely(() => running()?.flow(f)));
on('ui', (k) => safely(() => running()?.ui(k)));
