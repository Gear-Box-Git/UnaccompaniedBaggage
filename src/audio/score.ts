/** Turns written tunes (melody and chord symbols) into a full band part. Pure data in, notes out. */
import { rng, type KitId } from './dsp';
import type { BandId } from './instruments';

export type Chan = 'lead' | 'harm' | 'comp' | 'pad' | 'bass' | 'drums';
/** t and d in beats. m is a midi note, or 0 for drums. */
export interface Note { t: number; d: number; m: number; v: number; ch: Chan; ins: BandId | KitId }
export interface Chord { root: number; bass: number; tones: number[]; name: string }

/* ---------------------------------------------------------------- reading */
const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const pc = (s: string) => (LETTER[s[0].toLowerCase()] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m: [0, 3, 7], m6: [0, 3, 7, 9], m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], '7sus': [0, 5, 7, 10], add9: [0, 4, 7, 14],
};
export function chord(name: string): Chord {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([a-g][#b]?))?$/.exec(name), q = m && QUALITY[m[2]];
  if (!m || !q) throw new Error(`Unknown chord ${name}`);
  const root = pc(m[1]);
  return { root, bass: m[3] ? pc(m[3]) : root, tones: q.map((x) => (root + x) % 12), name };
}
/** One bar of tune: "c5:3 -:1 f#4:4", lengths in eighths. */
export function bar(text: string): { u: number; d: number; m: number }[] {
  let u = 0; const out = [];
  for (const tok of text.trim().split(/\s+/)) {
    const m = /^(?:([a-g][#b]?)(\d)|-):(\d+)$/.exec(tok);
    if (!m) throw new Error(`Cannot read note ${tok}`);
    const d = Number(m[3]);
    if (m[1]) out.push({ u, d, m: LETTER[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0) + 12 * (Number(m[2]) + 1) });
    u += d;
  }
  return out;
}
export const barLength = (text: string) => text.trim().split(/\s+/).reduce((n, t) => n + Number(t.split(':')[1]), 0);

/* ---------------------------------------------------------------- writing */
export interface Section { mel: string; ch: string }
/** One pass through a section: who plays the tune, who follows below him, and how busy the band is (0 to 2). */
export interface Turn { s: string; lead: BandId; harm?: BandId; busy: 0 | 1 | 2; up?: number; soft?: number }
export type StyleId = 'stroll' | 'shuffle' | 'bossa' | 'waltz' | 'breeze' | 'tilt' | 'lull' | 'parade';
export interface TuneDef {
  bpm: number; /** Beats in a bar. */ beats: number; swing?: number; style: StyleId;
  /** Home note, 0 is C, and the notes the home chime climbs. */
  key: number; scale: number[];
  parts: Record<string, Section>; form: Turn[]; loop?: boolean; /** How much room, 0 to 1. */ wet: number; /** Loudness trim. */ gain: number;
}
export interface Tune { id: string; bpm: number; notes: Note[]; length: number; beats: number; loop: boolean; wet: number; gain: number; key: number; scale: number[] }

export const bars = (s: string) => s.split('|').map((x) => x.trim()).filter(Boolean);
/** The nearest octave of a pitch class to a centre note. */
const near = (p: number, centre: number) => { let m = centre - 6 + ((((p - centre + 6) % 12) + 12) % 12); if (m < centre - 6) m += 12; return m; };
/** Up to three notes around a centre. The bass has the root, so fuller chords leave it out. */
export function voicing(c: Chord, centre: number): number[] {
  const t = c.tones.length > 3 ? c.tones.slice(1) : c.tones;
  return t.map((p) => near(p, centre)).sort((a, b) => a - b);
}
/** Bass register: G sharp 1 to G 2, high enough for a laptop to carry. */
const low = (p: number) => 32 + ((p - 8 + 12) % 12);
/** The chord note that sits comfortably under a tune note. */
export function under(c: Chord, m: number): number {
  for (let n = m - 3; n > m - 12; n--) if (c.tones.includes(((n % 12) + 12) % 12)) return n;
  return m - 12;
}

interface Slot { at: number; len: number; c: Chord }
interface BarCtx { t0: number; i: number; last: boolean; slots: Slot[]; next: Chord; busy: number; put: (ch: Chan, ins: Note['ins'], beat: number, d: number, m: number, v: number) => void }
const at = (x: BarCtx, beat: number) => { let s = x.slots[0]; for (const y of x.slots) if (y.at <= beat + 0.01) s = y; return s.c; };
const fifth = (c: Chord) => { const r = low(c.bass), f = c.bass === c.root ? c.tones[2] : c.root; const m = near(f, r); return m < 32 ? m + 12 : m; };
/** A step into the next bass note from the side nearer to where the line is. */
const lead = (from: number, to: Chord) => { const n = low(to.bass); return n + (from > n ? 1 : -1); };
const drums = (x: BarCtx, ins: KitId, v: number, ...beats: number[]) => { for (const b of beats) x.put('drums', ins, b, 0.2, 0, v * (ins === 'kick' || ins === 'heart' ? 0.85 : 1.9)); };
const stab = (x: BarCtx, ins: BandId, beat: number, d: number, v: number, centre = 60, spread = 0) => voicing(at(x, beat), centre).forEach((m, k) => x.put('comp', ins, beat + k * spread, d, m, v * 1.15));

const STYLES: Record<StyleId, (x: BarCtx) => void> = {
  stroll(x) {
    for (const s of x.slots) {
      const r = low(s.c.bass), to = s === x.slots.at(-1) ? x.next : x.slots[1].c;
      x.put('bass', 'bass', s.at, 0.9, r, 0.9);
      if (s.len < 4) { x.put('bass', 'bass', s.at + 1, 0.8, x.busy ? lead(r, to) : fifth(s.c), 0.7); continue; }
      if (x.busy) { x.put('bass', 'bass', 1, 0.8, near(s.c.tones[1], r + 4), 0.62); x.put('bass', 'bass', 3, 0.8, lead(fifth(s.c), to), 0.72); }
      x.put('bass', 'bass', 2, 0.9, fifth(s.c), 0.8);
    }
    stab(x, 'piano', 1, 0.3, 0.42); stab(x, 'piano', 3, 0.3, 0.42);
    if (x.busy && x.i % 2) stab(x, 'piano', 2.5, 0.35, 0.34);
    drums(x, 'kick', 0.5, 0, 2); drums(x, 'brush', 0.36, 1, 3);
    if (x.busy) drums(x, 'hat', 0.16, 0, 1.5, 2, 3.5);
    if (x.busy > 1) drums(x, 'block', 0.2, x.i % 2 ? 2.5 : 0.5);
    if (x.last) drums(x, 'brush', 0.4, 2.5, 3.5);
  },
  shuffle(x) {
    const c = x.slots[0].c, r = low(c.bass);
    if (x.slots.length > 1) for (const s of x.slots) { x.put('bass', 'bass', s.at, 0.8, low(s.c.bass), 0.9); x.put('bass', 'bass', s.at + 1, 0.8, fifth(s.c), 0.75); }
    else { x.put('bass', 'bass', 0, 1.2, r, 0.95); x.put('bass', 'bass', 1.5, 0.45, fifth(c), 0.72); x.put('bass', 'bass', 2, 0.45, r, 0.8); x.put('bass', 'bass', 3, 0.8, x.i % 2 ? lead(r, x.next) : fifth(c), 0.72); }
    [0, 2, 1, 2, 0, 2, 1, 2].forEach((k, u) => { const n = voicing(at(x, u / 2), 60); x.put('comp', 'marimba', u / 2, 0.4, n[k % n.length], u % 3 ? 0.27 : 0.4); });
    if (x.busy) for (const b of [0.5, 2.5]) stab(x, 'pizz', b, 0.3, 0.3, 57);
    drums(x, 'kick', 0.62, 0, 2); drums(x, 'clank', 0.2, x.i % 2 ? 1.5 : 3.5);
    if (x.busy) { drums(x, 'shaker', 0.2, 0.5, 1.5, 2.5, 3.5); drums(x, x.busy > 1 ? 'clap' : 'brush', 0.3, 1, 3); }
    if (x.i % 4 === 3) drums(x, 'piston', 0.3, 3);
    if (x.last) drums(x, 'block', 0.3, 2, 2.5, 3, 3.5);
  },
  bossa(x) {
    const c = x.slots[0].c, e = at(x, 2), r = low(c.bass);
    x.put('bass', 'bass', 0, 1.4, r, 0.9); x.put('bass', 'bass', 1.5, 0.45, fifth(c), 0.6);
    x.put('bass', 'bass', 2, 1.4, x.slots.length > 1 ? low(e.bass) : fifth(c), 0.85); x.put('bass', 'bass', 3.5, 0.45, x.busy ? lead(r, x.next) : fifth(e), 0.55);
    for (const b of x.i % 2 ? [1, 1.5, 3] : [0, 1.5, 2, 3.5]) stab(x, 'nylon', b, 0.45, 0.42, 59, 0.012);
    if (x.busy) voicing(c, 64).forEach((m) => x.put('pad', 'pad', 0, x.slots.length > 1 ? 1.9 : 3.8, m, 0.5));
    if (x.busy && x.slots.length > 1) voicing(e, 64).forEach((m) => x.put('pad', 'pad', 2, 1.9, m, 0.5));
    drums(x, 'kick', 0.42, 0, 1.5, 2, 3.5); drums(x, 'rim', 0.24, ...(x.i % 2 ? [1, 2.5] : [0, 1.5, 3]));
    for (let u = 0; u < 8; u++) drums(x, 'shaker', x.busy ? (u % 2 ? 0.13 : 0.22) : 0.1, u / 2);
    if (x.last) drums(x, 'brush', 0.26, 3, 3.5);
  },
  waltz(x) {
    const c = x.slots[0].c, r = low(c.bass);
    x.put('bass', 'bass', 0, 2.6, x.i % 2 && c.name === x.slots[0].c.name ? fifth(c) : r, 0.85);
    const n = voicing(c, 62), run = [n[0] - 12, n[0], n[1], n[2], n[1], n[0]].map((m) => (m < 45 ? m + 12 : m));
    run.forEach((m, u) => x.put('comp', x.busy > 1 ? 'nylon' : 'marimba', u / 2, 0.6, m, u ? 0.32 : 0.42));
    if (x.busy) for (const b of [1, 2]) voicing(c, 59).forEach((m) => x.put('pad', 'accordion', b, 0.55, m, 0.4));
    drums(x, 'kick', 0.4, 0); drums(x, 'brush', x.busy ? 0.22 : 0.12, 1, 2);
    if (x.i % 4 === 0) drums(x, 'ding', 0.1, 0);
    if (x.i % 4 === 2) drums(x, 'drip', 0.16, 2.5); if (x.i % 8 === 5) drums(x, 'drip', 0.13, 1.5, 2);
    if (x.busy > 1) drums(x, 'shaker', 0.14, 0.5, 1.5, 2.5);
  },
  breeze(x) {
    for (const s of x.slots) {
      const r = low(s.c.bass); x.put('bass', 'bass', s.at, 1.4, r, 0.9);
      if (s.len === 4) { x.put('bass', 'bass', 1.5, 1.4, r, 0.66); x.put('bass', 'bass', 3, 0.9, x.busy ? near(s.c.tones[1], r + 5) : fifth(s.c), 0.68); }
      voicing(s.c, 57).forEach((m) => x.put('pad', 'pad', s.at, s.len - 0.1, m, 0.62));
    }
    for (const [b, v] of [[0, 0.44], [1, 0.36], [1.5, 0.26], [2.5, 0.38], [3, 0.3], [3.5, 0.26]]) stab(x, 'uke', b, 0.4, v, 64, b % 1 ? -0.018 : 0.018);
    for (let u = 0; u < 8; u++) drums(x, 'shaker', u % 2 ? 0.2 : 0.13, u / 2);
    drums(x, 'kick', 0.52, 0, 2.5);
    if (x.busy) drums(x, x.busy > 1 ? 'clap' : 'brush', 0.28, 1, 3);
    if (x.busy > 1) drums(x, 'tamb', 0.12, 0.5, 1.5, 2.5, 3.5);
    if (x.last) drums(x, 'splashy', 0.1, 3.5);
  },
  tilt(x) {
    const c = x.slots[0].c, r = low(c.bass);
    x.put('bass', 'bass', 0, 1.3, r, 0.9); x.put('bass', 'bass', 1.5, 1.3, x.i % 2 ? near(c.tones[1], r + 4) : fifth(c), 0.68);
    stab(x, 'pizz', 1, 0.3, 0.42, 59); stab(x, 'pizz', 2.5, 0.3, 0.42, 59);
    voicing(c, 55).slice(0, 2).forEach((m) => x.put('pad', 'pad', 0, 2.9, m, 0.62));
    drums(x, 'heart', 0.5, 0); drums(x, 'tick', 0.12, 0, 1); drums(x, 'tock', 0.13, 1.5, 2.5);
    if (x.busy) { drums(x, 'shaker', 0.16, 1, 2.5); drums(x, 'block', 0.14, x.i % 2 ? 2 : 0.5); }
    if (x.busy > 1) drums(x, 'brush', 0.24, 1.5);
    if (x.i % 8 === 3) drums(x, 'creak', 0.14, 0); if (x.last) drums(x, 'clank', 0.16, 1.5, 2, 2.5);
  },
  lull(x) {
    const c = x.slots[0].c;
    for (const s of x.slots) x.put('bass', 'bass', s.at, s.len - 0.2, low(s.c.bass), 0.7);
    for (let u = 0; u < 8; u++) { const n = voicing(at(x, u / 2), 60); x.put('comp', 'piano', u / 2, 0.9, n[[0, 1, 2, 1][u % 4]], u % 4 ? 0.3 : 0.4); }
    if (x.busy) voicing(c, 57).forEach((m) => x.put('pad', 'pad', 0, x.slots[0].len - 0.1, m, 0.6));
    if (x.busy && x.i % 2 === 0) drums(x, 'swish', 0.1, 1, 3);
  },
  parade(x) {
    for (const s of x.slots) for (let b = 0; b < s.len; b += 2) x.put('bass', 'tuba', s.at + b, 0.8, b ? fifth(s.c) : low(s.c.bass), 0.8);
    for (const b of [0.5, 1.5, 2.5, 3.5]) stab(x, 'piano', b, 0.3, 0.4, 60);
    if (x.busy) for (const s of x.slots) voicing(s.c, 57).forEach((m) => x.put('pad', 'accordion', s.at, s.len - 0.15, m, 0.42));
    drums(x, 'kick', 0.6, 0, 2); drums(x, 'brush', 0.36, 1, 3); drums(x, 'brush', 0.16, 1.5, 2.75, 3.5);
    if (x.busy > 1) { drums(x, 'clap', 0.24, 1, 3); drums(x, 'tamb', 0.14, 0.5, 1.5, 2.5, 3.5); }
    if (x.i === 0) drums(x, 'splashy', 0.16, 0);
    if (x.last) drums(x, 'brush', 0.3, 2, 2.25, 2.5, 3, 3.25);
  },
};

/** How strongly each player plays the tune, so the leads match each other by ear. */
export const LEAD: Partial<Record<BandId, number>> = { clarinet: 0.74, trumpet: 0.72, whistle: 0.66, hum: 0.78, vibes: 0.86, marimba: 1, bells: 0.8, piano: 0.72, accordion: 1.6, nylon: 1.3, pizz: 1.6 };

export function arrange(id: string, d: TuneDef): Tune {
  const notes: Note[] = [], r = rng(id.length * 41 + id.charCodeAt(1)), sw = d.swing ?? 0.5;
  const swing = (b: number) => { const w = Math.floor(b), f = b - w; return w + (f < 0.5 ? f * 2 * sw : sw + (f - 0.5) * 2 * (1 - sw)); };
  let t0 = 0;
  const all = d.form.map((f) => bars(d.parts[f.s].ch).map((b) => { const n = b.split(/\s+/); return n.map((c, i): Slot => ({ at: (i * d.beats) / n.length, len: d.beats / n.length, c: chord(c) })); }));
  d.form.forEach((f, fi) => {
    const mel = bars(d.parts[f.s].mel), up = f.up ?? 0;
    all[fi].forEach((slots, i) => {
      const next = (all[fi][i + 1] ?? all[(fi + 1) % all.length][0])[0].c, base = t0;
      const put: BarCtx['put'] = (ch, ins, beat, len, m, v) => {
        const human = ch === 'bass' || ins === 'kick' ? 0 : (r() - 0.5) * 0.014;
        notes.push({ t: Math.max(0, base + swing(beat) + human), d: len, m, v: v * (0.92 + r() * 0.16), ch, ins });
      };
      const x: BarCtx = { t0, i, last: i === all[fi].length - 1, slots, next, busy: f.busy, put };
      STYLES[d.style](x);
      for (const n of bar(mel[i])) {
        const b = n.u / 2, strong = b % 1 === 0, v = (strong ? 0.94 : 0.82) * (b === 0 ? 1.06 : 1) * (f.soft ?? 1), len = (n.d / 2) * (n.d === 1 ? 0.8 : 0.93);
        put('lead', f.lead, b, len, n.m + up, v * (LEAD[f.lead] ?? 1));
        if (f.harm && (strong || n.d > 1)) put('harm', f.harm, b, len, under(at(x, b), n.m) + up, v * 0.5 * (LEAD[f.harm] ?? 1));
      }
      t0 += d.beats;
    });
  });
  notes.sort((a, b) => a.t - b.t);
  return { id, bpm: d.bpm, notes, length: t0, beats: d.beats, loop: d.loop !== false, wet: d.wet, gain: d.gain, key: d.key, scale: d.scale };
}
