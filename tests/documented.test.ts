/** What docs/DESIGN.md promises, line by line, and bugs that must not come back. */
import { describe, expect, it } from 'vitest';
import { applyCommand, createState, step } from '../src/sim/sim';
import type { Level } from '../src/sim/level';
import type { Bag, SimState } from '../src/sim/types';
import { count, run, world } from './helpers';

const sky = (n: number, rows: number) => Array<string>(rows).fill('.'.repeat(n));
const flat = (n: number, rows = 6) => [...sky(n, rows), '#'.repeat(n)];
const two = { kinds: ['regular' as const, 'regular' as const] };
/** Stands the hatch and the gate on whatever floor is at each end. */
const land = (map: string[], o: Parameters<typeof world>[1] = {}) => {
  const top = (x: number) => map.length - map.findIndex((r) => r[x] !== '.');
  return world(map, { hatch: { x: 1.5, y: top(1), dir: 1, interval: 2 }, gate: { x: map[0].length - 1.5, y: top(map[0].length - 2) }, ...o });
};
/** Puts bags straight where a test needs them. */
function set(L: Level, ...bags: Partial<Bag>[]): SimState {
  const S = createState(L);
  bags.forEach((b, i) => Object.assign(S.bags[i], { phase: 'walk', peak: b.y ?? 1000, y: 1000, slide: b.x }, b));
  return S;
}
const go = (L: Level, S: SimState, ticks: number) => { for (let i = 0; i < ticks; i++) step(L, S); return S; };
/** Runs until something is true, and gives up loudly if it never is. */
const until = (L: Level, S: SimState, test: () => boolean) => { for (let i = 0; !test(); i++) { if (i > 3000) throw new Error('It never happened'); step(L, S); } };
const open = (L: Level, S: SimState, bag: number, dir: 1 | -1) => expect(applyCommand(L, S, { type: 'open', bag, dir })).toBe(true);

describe('bags', () => {
  it.each([['regular', 1200], ['little', 1200], ['briefcase', 1920], ['trunk', 720]] as const)('%s covers %i in a second', (kind, d) => {
    const L = world(flat(20), { kinds: [kind] }), S = set(L, { x: 3000 });
    expect(go(L, S, 60).bags[0].x).toBe(3000 + d);
  });
  it('flicking never changes the way he walks afterwards, and flicking again re-aims him', () => {
    const L = world(flat(20)), S = set(L, { x: 8000, items: ['fan'] });
    open(L, S, 0, -1); go(L, S, 30);
    expect(S.bags[0]).toMatchObject({ x: 8000, dir: 1, openDir: -1 });
    open(L, S, 0, 1);
    expect(S.bags[0]).toMatchObject({ dir: 1, openDir: 1, open: true });
    applyCommand(L, S, { type: 'close', bag: 0 }); go(L, S, 10);
    expect(S.bags[0].x).toBe(8200);
  });
  it('little ones jog after the nearest bag within six units, and only that far', () => {
    const at = (x: number) => { const L = world(flat(30), { kinds: ['little', 'regular'] }), S = set(L, { x: 5000 }, { x, dir: 1 }); return go(L, S, 60).bags[0].x - 5000; };
    expect(at(10000)).toBe(27 * 60); expect(at(12000)).toBe(20 * 60);
  });
  it('an empty bag cannot open, and a full one takes no more', () => {
    const L = world(flat(20), { kinds: ['regular', 'trunk'] }), S = set(L, { x: 3000 }, { x: 5000 });
    expect(applyCommand(L, S, { type: 'open', bag: 0, dir: 1 })).toBe(false);
    const pack = (bag: number) => applyCommand(L, S, { type: 'pack', bag, item: 'fan' });
    expect([pack(0), pack(0), pack(1), pack(1), pack(1)]).toEqual([true, false, true, true, false]);
    expect(S.shelf.fan).toBe(6);
  });
  it('leaving early works only once enough are home', () => {
    const L = world(flat(12), two), S = set(L, { x: 9900 }, { x: 2000 });
    expect(applyCommand(L, S, { type: 'finish' })).toBe(false);
    go(L, S, 40);
    expect(S.bags[0].phase).toBe('home');
    expect(applyCommand(L, S, { type: 'finish' })).toBe(true);
    expect(S).toMatchObject({ over: 'finished' }); expect(S.bags[1].lost).toBe('flight');
  });
});

describe('items', () => {
  it('wind moves an umbrella on the ground, but not other open bags', () => {
    const L = world(flat(20), { ...two, winds: [{ x: 0, y: 0, w: 20, h: 6, v: 1.2, on: 99, off: 0 }] });
    const S = set(L, { x: 5000, items: ['umbrella'] }, { x: 8000, items: ['cactus'] });
    open(L, S, 0, 1); open(L, S, 1, 1); go(L, S, 60);
    expect(S.bags.map((b) => b.x)).toEqual([6200, 8000]);
  });
  it('a fan reaches six units in front, stops at walls, and never moves its own owner', () => {
    const map = [...sky(24, 4), '............#...........', '............#...........', '#'.repeat(24)];
    const L = world(map, { kinds: ['trunk', 'regular', 'regular', 'regular'] });
    const S = set(L, { x: 8000, items: ['fan', 'umbrella'] }, { x: 11000, items: ['umbrella'] }, { x: 13500, items: ['umbrella'] }, { x: 5000, items: ['umbrella'] });
    for (let i = 0; i < 4; i++) open(L, S, i, 1);
    go(L, S, 10);
    expect(S.bags.map((b) => b.x)).toEqual([8000, 11300, 13500, 5000]);
  });
  it('a duck waits three seconds at a bank for a friend, or leaves as soon as one is aboard', () => {
    const map = [...sky(18, 4), '######......######', '######......######', '#'.repeat(18)];
    const base = { ...two, water: [{ x: 6, w: 6, surface: 2.5 }] };
    const ride = (friend: number) => { const L = land(map, base), S = set(L, { x: 6900, y: 3000, phase: 'float', items: ['duck'], open: true }, { x: friend, y: 3000 }); open(L, S, 0, 1); let t = 0; while (S.bags[0].x === 6900 && t < 999) { step(L, S); t++; } return t; };
    expect(ride(1000)).toBe(181); expect(ride(5000)).toBeLessThan(70);
  });
  it('balloons rise 1.2 a second, 0.6 for a trunk, and stop two units under a ceiling', () => {
    const map = ['#'.repeat(12), ...sky(12, 7), '#'.repeat(12)], L = world(map, { kinds: ['regular', 'trunk'] });
    const S = set(L, { x: 3000, items: ['balloons'] }, { x: 7000, items: ['balloons'] });
    open(L, S, 0, 1); open(L, S, 1, 1); go(L, S, 60);
    expect(S.bags.map((b) => b.y)).toEqual([2200, 1600]);
    go(L, S, 600);
    expect(S.bags[0].y).toBe(6000);
  });
  it('a cactus turns walkers 0.7 away on both sides', () => {
    const L = world(flat(20), { kinds: ['regular', 'regular', 'regular'] }), S = set(L, { x: 10000, items: ['cactus'] }, { x: 7000, dir: 1 }, { x: 13000, dir: -1 });
    open(L, S, 0, 1);
    let near = 9999;
    for (let i = 0; i < 200; i++) { step(L, S); near = Math.min(near, ...[1, 2].map((k) => Math.abs(S.bags[k].x - 10000))); }
    expect(near).toBeGreaterThanOrEqual(680); expect(near).toBeLessThanOrEqual(720); expect(S.bags[1].dir).toBe(-1); expect(S.bags[2].dir).toBe(1);
  });
  it('a cactus pops an umbrella above it', () => {
    const L = world(flat(12, 9), two), S = set(L, { x: 5000, items: ['cactus'] }, { x: 5300, y: 5000, phase: 'air', items: ['umbrella'] });
    open(L, S, 0, 1); open(L, S, 1, 1); go(L, S, 150);
    expect(S.bags[1].items).toEqual([]); expect(S.shelf.umbrella).toBe(9);
  });
  it('a magnet pulls only what is in front of it', () => {
    const L = world(flat(24), { blocks: [{ kind: 'trolley', x: 14, y: 1 }, { kind: 'trolley', x: 7, y: 1 }] }), S = set(L, { x: 10000, items: ['magnet'] });
    open(L, S, 0, 1); go(L, S, 300);
    expect(S.blocks.map((b) => b.x)).toEqual([11000, 7000]);
  });
  it('a metal gate waits for whoever is under it', () => {
    const L = world(flat(20), { ...two, doors: [{ x: 10, y: 1, h: 2 }] }), S = set(L, { x: 6000, items: ['magnet'] }, { x: 9000 });
    open(L, S, 0, 1);
    until(L, S, () => S.bags[1].x >= 10500);
    applyCommand(L, S, { type: 'close', bag: 0 }); step(L, S);
    expect(S.doors).toEqual([true]);
    until(L, S, () => S.bags[1].x >= 11600);
    expect(S.doors).toEqual([false]);
  });
  it('every ring freezes for five seconds, and only a dog within eight wakes', () => {
    const L = world(flat(30), { ...two, dogs: [{ x: 13, y: 1 }, { x: 24, y: 1 }] }), S = set(L, { x: 10000, items: ['clock'] }, { x: 7000 });
    open(L, S, 0, 1);
    expect(S.dogs.map((d) => d.phase)).toEqual(['run', 'sleep']);
    go(L, S, 299); expect(S.bags[1].x).toBe(7000);
    go(L, S, 11); expect(S.bags[1].x).toBeGreaterThan(7100);
  });
});

describe('world', () => {
  it('blocks turn bags from the side and hold them from above', () => {
    const L = world(flat(16), { ...two, blocks: [{ kind: 'crate', x: 8.5, y: 1 }] }), S = set(L, { x: 5000 }, { x: 8500, y: 4000, phase: 'air' });
    let top = 0;
    for (let i = 0; i < 180; i++) { step(L, S); if (S.bags[1].phase === 'walk') top ||= S.bags[1].y; }
    expect(top).toBe(2000); expect(S.bags[0].dir).toBe(-1);
  });
  it('a kerb lets him step on to a ladder', () => {
    const map = [...sky(16, 5), '#####k....######', '.'.repeat(16)], o = { ...two, hatch: { x: 1.5, y: 2, dir: 1 as const, interval: 2 }, gate: { x: 14, y: 2 }, time: 30 };
    const r = run(world(map, o), ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5', 'open 1 right', 'wait 2 home']);
    expect(r.problem).toBeNull(); expect(r.lost).toBe(1);
  });
  it('gusts keep to their timetable', () => {
    const r = run(world(flat(40), { winds: [{ x: 0, y: 0, w: 5, h: 5, v: 1, on: 2, off: 3, offset: 1 }], time: 20 }), []);
    expect(r.events.filter((e) => e.type === 'gust').map((e) => e.tick)).toEqual([60, 360, 660, 960]);
  });
  it('banking makes floating bags drift downhill', () => {
    const L = world(flat(24, 12), { banks: [{ t: 0, v: -1 }] }), S = set(L, { x: 12000, items: ['balloons'] });
    open(L, S, 0, 1); go(L, S, 200);
    expect(S.bags[0].x).toBeLessThan(11000);
  });
});

describe('bugs that must not come back', () => {
  it('a bag swept on to a ledge a hair below its top lands on it', () => {
    const L = land([...sky(14, 5), '......########', '......########', '#'.repeat(14)]);
    const S = set(L, { x: 5990, y: 2960, phase: 'air', thrown: { x0: 3490, y0: 0, dx: 5000, up: 3000, ticks: 70, t0: -35 } });
    S.bags[0].thrown = null; S.bags[0].slide = 6400; S.bags[0].vy = -5;
    go(L, S, 3);
    expect(S.bags[0]).toMatchObject({ phase: 'walk', y: 3000 });
  });
  it('swinging a ladder round drops the climber instead of whisking him to the other side', () => {
    const map = [...sky(14, 5), '#####...######', '#####...######', '#'.repeat(14)], L = land(map, two);
    const S = set(L, { x: 6500, items: ['ladder'] }, { x: 6600 });
    open(L, S, 0, 1);
    until(L, S, () => S.bags[1].phase === 'climb' && S.bags[1].y >= 2000);
    const x = S.bags[1].x;
    open(L, S, 0, -1); step(L, S);
    expect(S.bags[1].phase).toBe('air'); expect(Math.abs(S.bags[1].x - x)).toBeLessThan(50);
  });
  it('a spring under a floor does not catch bags through it', () => {
    const map = [...sky(12, 6), '...vvvvvv...', '############', '############'], L = land(map, { kinds: ['little', 'regular'] });
    const S = set(L, { x: 5500, y: 2000, items: ['spring'] }, { x: 5500, y: 3010, vy: -145, peak: 6000, phase: 'air' });
    open(L, S, 0, 1); step(L, S);
    expect(S.bags[1]).toMatchObject({ phase: 'walk', y: 3000 });
  });
  it('a bag that bonks off a wall beside a spring falls to the floor before he is thrown again', () => {
    const map = [...sky(12, 5), '......######', '......######', '......######', '#'.repeat(12)], L = land(map, two);
    const S = set(L, { x: 5200, items: ['spring'] }, { x: 4800 });
    open(L, S, 0, 1);
    const throws: number[] = [], ev: Parameters<typeof step>[2] = [];
    for (let i = 0; i < 240; i++) { step(L, S, ev); for (const e of ev!) if (e.type === 'throw') throws.push(e.tick); ev!.length = 0; }
    expect(throws.length).toBeGreaterThan(0);
    for (let i = 1; i < throws.length; i++) expect(throws[i] - throws[i - 1]).toBeGreaterThan(8);
  });
  const hall = (rise: { t: number; surface: number }[], ceiling = false) => land([...sky(16, 3), ceiling ? '......####......' : '.'.repeat(16), ...sky(16, 2), '######....######', '######....######', '#'.repeat(16)], { ...two, water: [{ x: 6, w: 4, surface: 2.5, rise }] });
  it('a duck is left standing when the water drains, and floats again when it returns', () => {
    const L = hall([{ t: 4, surface: 0.2 }, { t: 6, surface: 0.2 }, { t: 12, surface: 2.5 }]), S = set(L, { x: 8000, y: 3000, phase: 'float', items: ['duck'], open: true });
    go(L, S, 300); expect(S.bags[0]).toMatchObject({ phase: 'walk', y: 1000, open: true });
    go(L, S, 420); expect(S.bags[0]).toMatchObject({ phase: 'float', y: 3000 });
  });
  it('a rising duck stops at the ceiling', () => {
    const L = hall([{ t: 10, surface: 6 }], true), S = set(L, { x: 8000, y: 3000, phase: 'float', items: ['duck'], open: true });
    go(L, S, 700); expect(S.bags[0].y + 950).toBeLessThanOrEqual(5000);
  });
  it('a friend on a duck never sits inside a wall', () => {
    const map = [...sky(14, 3), ...Array<string>(3).fill('....#.....####'), '#'.repeat(14)], L = land(map, { ...two, water: [{ x: 5, w: 5, surface: 1.5 }] });
    const S = set(L, { x: 5400, y: 2000, phase: 'float', items: ['duck'], open: true, openDir: -1 }, { x: 5400, y: 3000, phase: 'air' });
    let rode = 0;
    for (let i = 0; i < 120; i++) { step(L, S); if (S.bags[1].phase === 'ride') { rode++; expect(S.bags[1].x).toBeGreaterThanOrEqual(5000); } }
    expect(rode).toBeGreaterThan(0);
  });
  it('counts only what happened: a refused order leaves no trace', () => {
    const r = run(world(flat(12)), ['pack 1 ladder']);
    expect(r.problem).toContain('could not be done'); expect(r.state.shelf.ladder).toBe(9); expect(count(r, 'pack')).toBe(0);
  });
});
