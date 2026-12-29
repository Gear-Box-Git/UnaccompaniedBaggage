/** The desk: buses, room, limiter, pitch bend, and the few building blocks every sound is made from. */
import { drum, footstep, KIT, rng, room, SURFACES, type KitId, type Shoe, type Surface, type Wave } from './dsp';

export type Bus = 'master' | 'music' | 'effects' | 'steps';
/** Overtones for the band's timbres, from the fundamental up. */
const WAVES = {
  clarinet: [1, 0.04, 0.42, 0.05, 0.2, 0.05, 0.09, 0.03, 0.04],
  trumpet: [0.7, 0.9, 1, 0.72, 0.46, 0.28, 0.15, 0.08, 0.04],
  reed: [1, 0.55, 0.38, 0.3, 0.16, 0.12, 0.07, 0.05],
  whistle: [1, 0.16, 0.06, 0.02],
  piano: [1, 0.46, 0.24, 0.17, 0.09, 0.06, 0.03, 0.02],
  pluck: [1, 0.6, 0.36, 0.2, 0.13, 0.08, 0.05, 0.03],
  bass: [1, 0.72, 0.38, 0.2, 0.1, 0.05],
  hum: [1, 0.3, 0.1, 0.03],
  tuba: [1, 0.85, 0.5, 0.26, 0.12, 0.05],
} as const;
export type WaveId = keyof typeof WAVES;
const CAPS = { music: 72, effects: 40, steps: 30 };
/** Starting levels: music sits under the effects, so nothing a bag does is missed. */
const LEVEL = { music: 0.8, effects: 1.7, steps: 1.4 };
/** The compressor adds this much gain of its own, so the desk takes it off again. */
const MAKEUP = 0.64;

export class Rig {
  readonly master: GainNode; readonly music: GainNode; readonly effects: GainNode; readonly steps: GainNode;
  /** Ducks the music under fanfares and chimes. */
  readonly duckGain: GainNode;
  /** Low-pass over all music: closes when time stops. */
  readonly tone: BiquadFilterNode;
  readonly echo: GainNode; readonly musicEcho: GainNode;
  /** Pitch of all music, in cents: the tape slowing down. */
  readonly bend: ConstantSourceNode;
  private readonly waves = new Map<string, PeriodicWave>();
  private readonly bufs = new Map<string, AudioBuffer>();
  private readonly ends: Record<'music' | 'effects' | 'steps', number[]> = { music: [], effects: [], steps: [] };
  dropped = 0;

  constructor(readonly ctx: BaseAudioContext) {
    const g = (to: AudioNode, v = 1) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    const clip = ctx.createWaveShaper(), curve = new Float32Array(2049);
    // Straight up to 0.6, then bends over and never passes 0.94.
    for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.34 * Math.tanh((a - 0.6) / 0.34)); }
    clip.curve = curve; clip.connect(ctx.destination);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12; limit.knee.value = 8; limit.ratio.value = 10; limit.attack.value = 0.003; limit.release.value = 0.16;
    limit.connect(g(clip, MAKEUP));
    // Nothing below hearing, and no standing offset.
    const cut = ctx.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 28; cut.Q.value = 0.6; cut.connect(limit);
    this.master = g(cut);
    this.music = g(g(this.master, LEVEL.music)); this.effects = g(g(this.master, LEVEL.effects)); this.steps = g(g(this.master, LEVEL.steps));
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 9500; this.tone.Q.value = 0.5; this.tone.connect(this.music);
    this.duckGain = g(this.tone);
    const verb = (to: AudioNode) => {
      const c = ctx.createConvolver(), b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.3), ctx.sampleRate);
      c.normalize = false;
      for (const ch of [0, 1]) b.getChannelData(ch).set(room(ctx.sampleRate, 1.3, 5 + ch).subarray(0, b.length));
      c.buffer = b; c.connect(to); return c;
    };
    this.musicEcho = g(verb(this.duckGain)); this.echo = g(verb(this.effects));
    this.bend = ctx.createConstantSource(); this.bend.offset.value = 0; this.bend.start();
  }
  wave(id: WaveId): PeriodicWave {
    let w = this.waves.get(id);
    if (!w) { const im = new Float32Array([0, ...WAVES[id]]); this.waves.set(id, (w = this.ctx.createPeriodicWave(new Float32Array(im.length), im))); }
    return w;
  }
  private cached(key: string, make: () => Wave): AudioBuffer {
    let b = this.bufs.get(key);
    if (!b) { const d = make(); b = this.ctx.createBuffer(1, d.length, this.ctx.sampleRate); b.getChannelData(0).set(d); this.bufs.set(key, b); }
    return b;
  }
  drum(id: KitId, back = false) { return this.cached(`${id}${back ? '<' : ''}`, () => { const d = drum(id, this.ctx.sampleRate); return back ? d.reverse() : d; }); }
  step(shoe: Shoe, on: Surface, take: number) { return this.cached(`${shoe}/${on}/${take}`, () => footstep(shoe, on, take, this.ctx.sampleRate)); }
  private readonly jobs: (() => void)[] = [
    ...(Object.keys(KIT) as KitId[]).flatMap((k) => [() => { this.drum(k); }, () => { this.drum(k, true); }]),
    ...SURFACES.flatMap((on) => (['regular', 'trunk', 'little', 'briefcase', 'dog'] as const).flatMap((s) => [0, 1, 2, 3].map((n) => () => { this.step(s, on, n); }))),
  ];
  /** Works out one more sample ahead of need, so nothing has to be made in a hurry. */
  warm() { this.jobs.shift()?.(); }
  /** Two seconds of hiss whose end meets its start. */
  noise() { return this.cached('noise', () => { const r = rng(9), d = new Float32Array(this.ctx.sampleRate * 2); for (let i = 0; i < d.length; i++) d[i] = r() * 1.6 - 0.8; return d; }); }

  /** Asks for a voice from `from` to `to`. False when the bus is already full. */
  claim(bus: 'music' | 'effects' | 'steps', from: number, to: number): boolean {
    const l = this.ends[bus];
    if (l.length >= CAPS[bus]) { let k = 0; for (const e of l) if (e > from) l[k++] = e; l.length = k; if (k >= CAPS[bus]) { this.dropped++; return false; } }
    l.push(to); return true;
  }
  pan(to: AudioNode, p: number): AudioNode {
    if (!this.ctx.createStereoPanner) return to;
    const n = this.ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(to); return n;
  }
  osc(to: AudioNode, wave: OscillatorType | WaveId, f: number, from: number, end: number, bent = false): OscillatorNode {
    const o = this.ctx.createOscillator();
    if (wave in WAVES) o.setPeriodicWave(this.wave(wave as WaveId)); else o.type = wave as OscillatorType;
    o.frequency.value = f; if (bent) this.bend.connect(o.detune);
    o.connect(to); o.start(from); o.stop(end); return o;
  }
  sample(to: AudioNode, b: AudioBuffer, from: number, rate = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(to); s.start(from); return s;
  }
  /** Lets go of a finished sound. */
  free(src: AudioScheduledSourceNode, ...nodes: AudioNode[]) { src.onended = () => { for (const n of nodes) n.disconnect(); }; }
}
/** Glides a control to a value from wherever it is now, without a jump. */
export function glide(p: AudioParam, v: number, at: number, tau: number) {
  if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(at); else { const now = p.value; p.cancelScheduledValues(at); p.setValueAtTime(now, at); }
  p.setTargetAtTime(v, at, tau);
}
