import { describe, expect, it } from 'vitest';
import { HEAR, SOUNDS } from '../src/audio/fx';
import { bar, barLength, bars, chord, voicing } from '../src/audio/score';
import { initAudio, setSuspended, setVolume } from '../src/audio';
import { emit } from '../src/app/bus';
import { ITEM_KINDS, type SimEventType } from '../src/sim/types';
import { TUNE_DEFS, TUNE_IDS, tune } from '../src/audio/tunes';
import type { TuneDef } from '../src/audio/score';

const defs = TUNE_DEFS as Record<string, TuneDef>;
const NAMES = 'C C# D Eb E F F# G Ab A Bb B'.split(' ');
describe('tunes', () => {
  for (const id of TUNE_IDS) {
    const d = defs[id];
    it(`${id}: bars add up and the tune fits its chords`, () => {
      const odd: string[] = [];
      for (const [s, p] of Object.entries(d.parts)) {
        const mel = bars(p.mel), ch = bars(p.ch);
        expect(mel.length, `${id} ${s}`).toBe(ch.length);
        mel.forEach((b, i) => {
          expect(barLength(b), `${id} ${s} bar ${i + 1}`).toBe(d.beats * 2);
          const cs = ch[i].split(/\s+/).map(chord), ns = bar(b);
          ns.forEach((n, k) => {
            const c = cs[Math.min(cs.length - 1, Math.floor((n.u / (d.beats * 2)) * cs.length))];
            expect(n.m).toBeGreaterThanOrEqual(60); expect(n.m).toBeLessThanOrEqual(83);
            const on = c.tones.includes(n.m % 12), step = ns[k + 1] ? Math.abs(ns[k + 1].m - n.m) <= 2 : true, from = k ? Math.abs(ns[k - 1].m - n.m) <= 2 : true;
            // Notes outside the chord must be short, or lean by step on to a neighbour.
            if (!on) { odd.push(`${s}${i + 1} ${NAMES[n.m % 12]} over ${c.name} (${n.d})`); expect(n.d <= 2 || step || from, odd.at(-1)).toBe(true); }
            // A held note a semitone above a chord note would grate.
            if (n.d >= 3) expect(voicing(c, 60).some((v) => n.m - v === 1 || n.m - v === 13), `${id} ${s}${i + 1}: ${NAMES[n.m % 12]} held against ${c.name}`).toBe(false);
            if (n.d >= 3) expect(c.tones.some((t) => (n.m - t + 144) % 12 === 1) && !on, `${id} ${s}${i + 1} rubs`).toBe(false);
          });
        });
      }
    });
  }
  it('every area has 32 or more bars before it repeats, for well over a minute and a half', () => {
    for (const id of ['title', 'checkin', 'belts', 'dutyfree', 'wetfloor', 'rooftop', 'hold'] as const) {
      const t = tune(id), own = new Set(Object.values(defs[id].parts).flatMap((p) => bars(p.mel)));
      expect(own.size, id).toBeGreaterThanOrEqual(28);
      expect(t.length / t.beats, id).toBeGreaterThanOrEqual(64);
      expect((t.length / t.bpm) * 60, id).toBeGreaterThan(95);
      expect(t.notes.at(-1)!.t).toBeLessThan(t.length);
    }
  });
});

describe('effects', () => {
  /** Heard some other way, on purpose: the bell is a loop, and the end of a level has a fanfare. */
  const elsewhere: SimEventType[] = ['ring', 'over'];
  it('every event makes a sound that exists, and every item its own', () => {
    const c = { heavy: false, home: 3, need: 3, block: 'crate' as const };
    for (const type of Object.keys(HEAR) as SimEventType[]) {
      const seen = new Set<string>();
      for (const item of ITEM_KINDS) for (const h of HEAR[type]({ type, tick: 0, bag: 0, x: 0, y: 0, item, value: 2000 }, { ...c, items: [item] })) { expect(SOUNDS, `${type} ${h.id}`).toHaveProperty(h.id); seen.add(h.id); }
      if (elsewhere.includes(type)) expect(seen.size, type).toBe(0); else expect(seen.size, type).toBeGreaterThan(0);
      if (type === 'open' || type === 'close' || type === 'pack') expect(seen.size, type).toBe(ITEM_KINDS.length);
    }
  });
  it('is silent and harmless where there is no audio at all', () => {
    (globalThis as { window?: object }).window ??= {};
    initAudio(); initAudio(); setVolume('music', 0.4); setVolume('steps', NaN); setSuspended(true); setSuspended(false);
    emit('music', 'checkin'); emit('ui', 'press'); emit('sim', { events: [{ type: 'home', tick: 1, bag: 0, x: 0, y: 0 }], state: { bags: [], blocks: [], dogs: [] } as never });
  });
});
