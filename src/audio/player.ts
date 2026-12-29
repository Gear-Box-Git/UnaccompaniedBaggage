/** Plays a tune a fifth of a second ahead of the clock, forwards or backwards, and bends to what the game is doing. */
import { KIT, type KitId } from './dsp';
import { BAND, backwards, type BandId } from './instruments';
import { glide, type Rig } from './rig';
import type { Chan, Note, Tune } from './score';

/** play: whole band.  wait: lighter, before the start.  still: time stopped, soft and muffled.  back: tape running backwards. */
export type Mood = 'play' | 'wait' | 'still' | 'back';
const CHANS: Record<Chan, { pan: number; wet: number }> = {
  lead: { pan: 0.06, wet: 0.8 }, harm: { pan: -0.28, wet: 0.9 }, comp: { pan: 0.3, wet: 0.6 }, pad: { pan: -0.18, wet: 1 }, bass: { pan: 0, wet: 0.12 }, drums: { pan: -0.08, wet: 0.35 },
};
const LEVELS: Record<Mood, Record<Chan, number> & { tone: number }> = {
  play: { lead: 1, harm: 1, comp: 1, pad: 1, bass: 1, drums: 1, tone: 9500 },
  wait: { lead: 0.62, harm: 0, comp: 0.8, pad: 1, bass: 0.8, drums: 0.25, tone: 3800 },
  still: { lead: 0, harm: 0, comp: 0.62, pad: 0.9, bass: 0.7, drums: 0, tone: 1000 },
  back: { lead: 0.8, harm: 0.3, comp: 0.5, pad: 0.4, bass: 0.7, drums: 0.45, tone: 2100 },
};
const SLICE = 0.04;

export class Player {
  private readonly out: GainNode; readonly chans = {} as Record<Chan, GainNode>;
  private readonly starts: Note[][] = []; private readonly stops: Note[][] = [];
  private pos = 0; private at: number; private mood: Mood = 'play';
  /** Seconds until the flight leaves, or Infinity. */
  left = Infinity;
  /** Extra speed while time runs fast. */
  hurry = 1;
  done = false;
  private ahead = 0.2;
  private readonly tails: GainNode[] = [];

  constructor(private readonly rig: Rig, readonly tune: Tune, start: number, fadeIn = 0.02) {
    const c = rig.ctx;
    this.at = start;
    this.out = c.createGain(); this.out.connect(rig.duckGain);
    this.out.gain.setValueAtTime(0, start); this.out.gain.linearRampToValueAtTime(tune.gain, start + fadeIn);
    const wet = c.createGain(); wet.gain.value = tune.wet; wet.connect(rig.musicEcho);
    for (const k of Object.keys(CHANS) as Chan[]) {
      const g = c.createGain(), s = c.createGain(); g.connect(rig.pan(this.out, CHANS[k].pan)); s.gain.value = CHANS[k].wet; g.connect(s);
      const f = c.createGain(); f.gain.setValueAtTime(0, start); f.gain.linearRampToValueAtTime(tune.gain, start + fadeIn); s.connect(f); f.connect(wet); this.tails.push(f);
      this.chans[k] = g;
    }
    for (let b = 0; b < tune.length; b++) { this.starts.push([]); this.stops.push([]); }
    for (const n of tune.notes) { this.starts[Math.min(tune.length - 1, Math.floor(n.t))].push(n); this.stops[Math.floor(n.t + n.d) % tune.length].push(n); }
  }

  /** Starts from a given beat instead of the top. */
  seek(beat: number) { this.pos = beat % this.tune.length; }
  setMood(m: Mood, now: number) {
    if (m === this.mood) return;
    const was = this.mood, l = LEVELS[m]; this.mood = m;
    for (const k of Object.keys(this.chans) as Chan[]) glide(this.chans[k].gain, l[k], now, m === 'play' ? 0.05 : 0.12);
    glide(this.rig.tone.frequency, l.tone, now, m === 'still' ? 0.16 : 0.08);
    // The tape slows as it stops, sags while it runs backwards, and springs back up to speed.
    const b = this.rig.bend.offset; b.cancelScheduledValues(now);
    if (m === 'back') { b.setTargetAtTime(-900, now, 0.06); b.setTargetAtTime(-260, now + 0.22, 0.12); }
    else if (m === 'still' && was === 'play') { b.setTargetAtTime(-350, now, 0.09); b.setTargetAtTime(0, now + 0.3, 0.12); }
    else b.setTargetAtTime(0, now, was === 'back' ? 0.07 : 0.04);
  }
  /** Beats a second at this moment; negative while rewinding. */
  private rate() {
    const r = this.tune.bpm / 60;
    if (this.mood === 'back') return -1.5 * r;
    if (this.mood === 'still') return r * 0.86;
    return r * this.hurry * (this.mood === 'play' && this.left <= 10 ? 1.04 + 0.22 * (1 - Math.max(0, this.left) / 10) : 1);
  }
  /** Writes out everything due before `now` plus a little. */
  pump(now: number) {
    // After a long stall, carry on from here instead of playing the backlog, and write further ahead from now on.
    if (this.at < now) { this.at = now + 0.01; this.ahead = Math.min(0.6, this.ahead + 0.1); }
    while (this.at < now + this.ahead && !this.done) {
      const r = this.rate(), len = this.tune.length;
      if (r > 0) {
        const end = Math.min(this.pos + r * SLICE, len), dt = (end - this.pos) / r;
        this.each(this.starts, this.pos, end, (n) => n.t, (n, t) => this.note(n, t, r), r);
        this.tension(this.pos, end, r);
        this.pos = end; this.at += dt;
        if (end >= len) { if (this.tune.loop) this.pos = 0; else this.done = true; }
      } else {
        const end = Math.max(this.pos + r * SLICE, 0), dt = (end - this.pos) / r;
        this.each(this.stops, end, this.pos, (n) => (n.t + n.d) % len, (n, t) => this.reversed(n, t, -r), -r, true);
        this.pos = end; this.at += dt;
        if (end <= 0) this.pos = len;
      }
    }
  }
  private each(list: Note[][], from: number, to: number, key: (n: Note) => number, f: (n: Note, t: number) => void, rate: number, back = false) {
    for (let b = Math.floor(from); b <= Math.min(list.length - 1, Math.floor(to)); b++) for (const n of list[b]) {
      const k = key(n); if (k < from || k >= to) continue;
      f(n, this.at + (back ? (to - k) / rate : (k - from) / rate));
    }
  }
  private hit(id: KitId, t: number, v: number, back = false, to: AudioNode = this.chans.drums) {
    const b = this.rig.drum(id, back);
    if (!this.rig.claim('music', t, t + b.duration)) return;
    const g = this.rig.ctx.createGain(); g.gain.value = v; g.connect(to);
    this.rig.free(this.rig.sample(g, b, t, back ? 0.8 : 1), g);
  }
  private note(n: Note, t: number, r: number) {
    if (this.mood !== 'play' && LEVELS[this.mood][n.ch] === 0) return;
    if (n.ins in KIT) this.hit(n.ins as KitId, t, n.v); else BAND[n.ins as BandId](this.rig, this.chans[n.ch], t, n.d / r, n.m, n.v);
  }
  private reversed(n: Note, t: number, r: number) {
    if (n.ins in KIT) { if (n.v > 0.25) this.hit(n.ins as KitId, t, n.v, true); } else if (n.ch !== 'pad' && n.ch !== 'harm') backwards(this.rig, this.chans[n.ch], t, n.d / r, n.m, n.v * (n.ch === 'bass' ? 1.2 : 0.8));
  }
  /** The last ten seconds: a clock that gets busier, and a heartbeat leaning a semitone off home. */
  private tension(from: number, to: number, r: number) {
    if (this.mood !== 'play' || this.left > 10 || this.left < -0.2) return;
    const step = this.left <= 5 ? 0.25 : 0.5, near = 1 - Math.max(0, this.left) / 10;
    for (let k = Math.ceil(from / step - 1e-6); k * step < to - 1e-6; k++) {
      const b = k * step, t = this.at + (b - from) / r, on = b % 1 === 0;
      this.hit(k % 2 ? 'tock' : 'tick', t, (on ? 0.5 : 0.3) + near * 0.22, false, this.out);
      if (on) { this.hit('heart', t, 0.5 + near * 0.3, false, this.out); BAND.pizz(this.rig, this.out, t, 0.2, 48 + this.tune.key % 12 + (Math.floor(b / 2) % 2), 0.34 + near * 0.2); }
    }
  }
  stop(now: number, tau = 0.16) {
    this.done = true; for (const g of [this.out, ...this.tails]) glide(g.gain, 0, now, tau);
  }
  cut() { this.done = true; this.out.disconnect(); for (const g of this.tails) g.disconnect(); }
}
