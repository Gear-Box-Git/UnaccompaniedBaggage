/** Every built-in level: whole, fair, solvable, forgiving, and exactly replayable. */
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { compileLevel, importLevel, LIMITS, type Level } from '../src/sim/level';
import { parseCondition, runScript, type RunResult } from '../src/sim/script';
import { Session } from '../src/sim/session';
import { AREAS, type AreaId } from '../src/sim/types';
import { broken, print, rng } from './invariants';

vi.setConfig({ testTimeout: 60_000 });

const COUNT: Record<AreaId, number> = { checkin: 5, belts: 6, dutyfree: 6, wetfloor: 6, rooftop: 5, hold: 5 };
const expected = AREAS.flatMap((a) => [...Array.from({ length: COUNT[a] }, (_, i) => `${a}-${i + 1}`), `${a}-rescue`]);
const files = readdirSync('levels').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

it('all 39 levels are here, and nothing else', () => { expect(expected).toHaveLength(39); expect([...files].sort()).toEqual([...expected].sort()); });

describe.each(files)('%s', (id) => {
  const parsed = importLevel(readFileSync(`levels/${id}.json`, 'utf8'));
  let L: Level, ordinary: RunResult, gold: RunResult;
  beforeAll(() => {
    if (!parsed.level?.solutions) return;
    L = compileLevel(parsed.level);
    ordinary = runScript(L, parsed.level.solutions.ordinary); gold = runScript(L, parsed.level.solutions.gold, { keepEvents: true });
  });
  it('is a proper level', () => {
    expect(parsed.errors).toEqual([]);
    const d = parsed.level!;
    expect(d.id).toBe(id); expect(id.startsWith(`${d.area}-`)).toBe(true); expect(!!d.rescue).toBe(id.endsWith('-rescue'));
    expect(d.bags.length).toBeGreaterThanOrEqual(5); expect(d.bags.length).toBeLessThanOrEqual(14);
    expect(d.bags.length - d.need).toBeGreaterThanOrEqual(1); expect(d.bags.length - d.need).toBeLessThanOrEqual(3);
    expect(d.map.length).toBeLessThanOrEqual(LIMITS.maxH); expect(d.map[0].length).toBeLessThanOrEqual(LIMITS.maxW);
    for (const h of [ ...(d.tips ?? []).map((t) => t.text), d.name]) { expect(h.trim()).not.toBe(''); expect(h, 'no em dashes').not.toContain('\u2014'); }
    for (const t of d.tips ?? []) for (const c of [t.when, t.until]) if (c) expect(() => parseCondition(c)).not.toThrow();
    expect(d.solutions, 'written answers').toBeDefined();
  });
  it('has three hints', () => {
    expect(parsed.level!.hints ?? []).toHaveLength(3);
    for (const h of parsed.level!.hints!) { expect(h.trim()).not.toBe(''); expect(h, 'no em dashes').not.toContain('\u2014'); }
  });
  it('can be passed and won, but not by doing nothing', () => {
    expect(ordinary.problem).toBeNull(); expect(ordinary.passed).toBe(true);
    expect(gold.problem).toBeNull(); expect(gold.gold).toBe(true);
    expect(runScript(L, []).passed).toBe(false);
  });
  it('gives about twice the time a clean run needs', () => {
    const ratio = L.def.time / gold.seconds;
    expect(ratio).toBeGreaterThanOrEqual(1.6); expect(ratio).toBeLessThanOrEqual(3);
  });
  it('forgives a quarter of a second', () => {
    for (const k of ['ordinary', 'gold'] as const) {
      const lines = L.def.solutions![k], n = (k === 'gold' ? gold : ordinary).log.filter((l) => l.cmd.type !== 'pack').length;
      for (let i = -1; i < n; i++) {
        const r = runScript(L, lines, { delay: 15, delayAt: i });
        expect(r.problem === null && (k === 'gold' ? r.gold : r.passed), `${k}: ${i < 0 ? 'every order late' : `order ${i + 1} late`}, ${r.home} of ${r.total} home, ${r.problem ?? ''}`).toBe(true);
      }
    }
  });
  it('replays and rewinds exactly', () => {
    const s = new Session(L), rand = rng(id.length * 7919 + L.def.time);
    const play = () => { for (const l of gold.log) if (l.tick >= s.state.tick) { s.advance(l.tick - s.state.tick); expect(s.order(l.cmd)).toBe(true); } s.advance(99999); };
    play();
    const end = print(s.state);
    expect(end).toBe(print(gold.state)); expect(broken(L, s.state, gold.events.filter((e) => e.type === 'pop'))).toBeNull();
    for (let i = 0; i < 6; i++) { s.rewindTo(Math.floor(rand() * s.state.tick)); play(); expect(print(s.state)).toBe(end); }
  });
});
