/** Levels from strangers: nothing may throw, hang, or get in half-checked. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { compileLevel, importLevel, LIMITS } from '../src/sim/level';
import { runScript } from '../src/sim/script';
import { ITEM_KINDS } from '../src/sim/types';
import { broken, jumble, print, rampage, rng } from './invariants';
import { createState, step } from '../src/sim/sim';

vi.setConfig({ testTimeout: 60_000 });

const good = readFileSync('levels/belts-2.json', 'utf8');
const full = JSON.stringify({
  ...JSON.parse(good), author: 'x', rescue: true, water: [{ x: 7, w: 4, surface: 2, current: 1, rise: [{ t: 3, surface: 3 }] }], blocks: [{ kind: 'crate', x: 4.5, y: 5 }],
  doors: [{ x: 13, y: 5, h: 2 }], dogs: [{ x: 14, y: 5 }], winds: [{ x: 0, y: 0, w: 9, h: 9, v: 1, on: 2, off: 2 }], banks: [{ t: 3, v: 1 }],
  tips: [{ text: 'Hello', bag: 1, when: '1 out', until: '1 open' }], hints: ['a', 'b', 'c'],
});
/** Imports text; anything accepted must also play, with its own answers and with random orders. */
function swallow(text: string): boolean {
  const p = importLevel(text);
  if (!p.level) { expect(p.errors.length).toBeGreaterThan(0); expect(p.errors.every((e) => typeof e === 'string' && e.length < 400)).toBe(true); return false; }
  const L = compileLevel(p.level), t = performance.now();
  for (const lines of [p.level.solutions?.gold ?? [], p.level.solutions?.ordinary ?? []]) runScript(L, lines);
  const r = rampage(L, rng(text.length), ITEM_KINDS, 0.02);
  // A hatch may be put anywhere, so only the plain sanity rules are asked of a stranger's level.
  if (r.bad && !/inside a wall|off the map/.test(r.bad)) throw new Error(`${r.bad}\n${text.slice(0, 2000)}`);
  expect(performance.now() - t).toBeLessThan(5000);
  expect(importLevel(JSON.stringify(p.level)).level).toEqual(p.level);
  return true;
}

describe('importing', () => {
  it('takes the good ones', () => { expect(swallow(good)).toBe(true); expect(swallow(full)).toBe(true); });
  it('refuses a file cut short anywhere', () => { for (let i = 0; i < full.length; i += 3) expect(importLevel(full.slice(0, i)).level).toBeNull(); });
  it('survives scrambled text', () => {
    const rand = rng(7), soup = '{}[]",:.-+0123456789eE\\ntrufalse#vk<>()\u0000é';
    for (let i = 0; i < 1500; i++) {
      let t = full;
      for (let k = 1 + Math.floor(rand() * 3); k--;) { const at = Math.floor(rand() * t.length); t = t.slice(0, at) + (rand() < 0.3 ? '' : soup[Math.floor(rand() * soup.length)]) + t.slice(at + (rand() < 0.7 ? 1 : 0)); }
      const p = importLevel(t);
      if (p.level && i % 10 === 0) swallow(t);
    }
  });
  it('survives any value in any place', () => {
    const rand = rng(11), odd: unknown[] = [null, true, false, 0, -1, 0.5, 1e9, -1e9, 1e308, 5e-324, 'NaN', 'Infinity', '', 'x'.repeat(5000), [], {}, [[]], [null], [1e9], { x: 1 }, '__proto__', 'constructor', 'toString', 1, 2, 7, 900];
    let took = 0;
    for (let i = 0; i < 2500; i++) {
      const o = JSON.parse(full);
      for (let k = 1 + Math.floor(rand() * 2); k--;) {
        let at = o, key = '';
        for (;;) {
          const keys = Object.keys(at);
          if (!keys.length) break;
          key = keys[Math.floor(rand() * keys.length)];
          if (typeof at[key] !== 'object' || at[key] === null || rand() < 0.2) break;
          at = at[key];
        }
        if (rand() < 0.15) delete at[key]; else at[key] = odd[Math.floor(rand() * odd.length)];
      }
      if (i % 5 ? importLevel(JSON.stringify(o)).level : swallow(JSON.stringify(o))) took++;
    }
    expect(took).toBeGreaterThan(20);
  });
  it.each([
    ['prototype keys', full.replace('"shelf":{', '"shelf":{"__proto__":3,"constructor":2,')],
    ['a prototype as the level', '{"__proto__":{"format":1,"map":["#"]}}'],
    ['a prototype as a tile map', full.replace('#######....#######', '##__proto__#######')],
    ['a bag kind from the prototype', full.replace('"regular"', '"constructor"')],
    ['numbers past the end of numbers', full.replace('"time":60', '"time":1e999')],
    ['a huge size', full.replace('"w":4', '"w":1000000000')],
    ['a huge crowd', JSON.stringify({ ...JSON.parse(good), bags: Array(5000).fill({ kind: 'regular' }) })],
    ['a huge map', JSON.stringify({ ...JSON.parse(good), map: Array(3000).fill('.'.repeat(30)) })],
    ['a huge file', ' '.repeat(LIMITS.maxBytes + 1)],
    ['deep nesting', '['.repeat(90_000) + ']'.repeat(90_000)],
    ['an answer for a bag that is not there', JSON.stringify({ ...JSON.parse(good), solutions: { ordinary: [], gold: ['wait 40 out'] } })],
    ['an answer for a bag that is not there, by order', JSON.stringify({ ...JSON.parse(good), solutions: { ordinary: ['close 9'], gold: [] } })],
    ['a tip about a bag that is not there', JSON.stringify({ ...JSON.parse(good), tips: [{ text: 'x', bag: 9 }] })],
    ['a hatch in the outer wall', JSON.stringify({ ...JSON.parse(good), hatch: { x: 18, y: 5, dir: 1, interval: 1 } })],
    ['times that land on the same moment', full.replace('[{"t":3,"surface":3}]', '[{"t":3,"surface":3},{"t":3,"surface":1}]')],
    ['nothing', ''], ['a list', '[]'], ['null', 'null'], ['a number', '7'],
  ])('refuses %s', (_, text) => { expect(importLevel(text).level).toBeNull(); expect(({} as Record<string, unknown>).format).toBeUndefined(); });
  it('plays the biggest level it accepts without trouble', () => {
    const o = { ...JSON.parse(good), map: Array(LIMITS.maxH).fill('.'.repeat(LIMITS.maxW)), bags: Array(LIMITS.maxBags).fill({ kind: 'little' }), time: 60, shelf: Object.fromEntries(ITEM_KINDS.map((k) => [k, LIMITS.maxItems])), solutions: undefined };
    o.map[o.map.length - 1] = '#'.repeat(LIMITS.maxW); o.hatch = { x: 1.5, y: 1, dir: 1, interval: 0.25 }; o.gate = { x: 40, y: 1 };
    expect(swallow(JSON.stringify(o))).toBe(true);
  });
  it('accepts every jumbled level, and it runs to the end', () => {
    for (let seed = 1; seed < 80; seed++) {
      const j = jumble(rng(seed)), p = importLevel(JSON.stringify({ ...JSON.parse(good), solutions: undefined, need: 1, ...j }));
      expect(p.errors).toEqual([]);
      const L = compileLevel(p.level!), S = createState(L);
      while (!S.over) { const was = S.tick; step(L, S); expect(S.tick).toBe(was + 1); }
      expect(broken(L, S)).toBeNull(); expect(print(S)).not.toContain('null,null');
    }
  });
});
