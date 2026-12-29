/** Every item with every item, every kind of bag and every hazard, under random orders. */
import { describe, expect, it, vi } from 'vitest';
import { cloneState, createState, step } from '../src/sim/sim';
import { Session } from '../src/sim/session';
import type { Level } from '../src/sim/level';
import { BAG_KINDS, ITEM_KINDS, type BagKind, type ItemKind, type LevelDef } from '../src/sim/types';
import { world } from './helpers';
import { jumble, print, rampage, replay, rng } from './invariants';

vi.setConfig({ testTimeout: 60_000 });

type Opts = Partial<LevelDef>;
const sky = (n: number, rows: number) => Array<string>(rows).fill('.'.repeat(n));
const pit = [...sky(20, 6), '#######....#########', '#######....#########', '####################'];
const start: Opts = { hatch: { x: 1.5, y: 3, dir: 1, interval: 0.8 }, gate: { x: 18.5, y: 3 }, time: 22 };
const floor = (row: string): string[] => [...sky(20, 6), row, '####################', '####################'];
const HAZARDS: Record<string, [string[], Opts]> = {
  'an open gap': [[...sky(20, 6), '#######....#########', ...sky(20, 2)], {}],
  'steps up and down': [[...sky(20, 4), '........####........', '.......######.......', '####################', '####################', '####################'], {}],
  'a belt with the crowd': [floor('####>>>>))))>>######'), {}],
  'a belt against the crowd': [floor('####<<<<((((<<######'), {}],
  water: [pit, { water: [{ x: 7, w: 4, surface: 2.5 }] }],
  'rising water': [pit, { water: [{ x: 7, w: 4, surface: 0.8, rise: [{ t: 8, surface: 2.6 }, { t: 14, surface: 1.2 }, { t: 18, surface: 4 }] }] }],
  'a current': [pit, { water: [{ x: 7, w: 4, surface: 2.5, current: -1.5 }] }],
  'a kerb': [[...sky(20, 6), '######k....k########', '#######....#########', '####################'], { water: [{ x: 7, w: 4, surface: 2.5 }] }],
  'a vent': [[...sky(20, 4), '........####........', '........vvvv........', '####################', '####################', '####################'], {}],
  'a trolley': [floor('####################'), { blocks: [{ kind: 'trolley', x: 8.5, y: 3 }, { kind: 'trolley', x: 13.5, y: 5 }] }],
  'a trolley and a pit': [pit, { blocks: [{ kind: 'trolley', x: 13.5, y: 3 }, { kind: 'trolley', x: 5.5, y: 3 }] }],
  'crates on a slope': [pit, { blocks: [{ kind: 'crate', x: 13.5, y: 3 }, { kind: 'crate', x: 14.5, y: 3 }], banks: [{ t: 2, v: -1 }, { t: 10, v: 1 }] }],
  'a door': [floor('####################'), { doors: [{ x: 9, y: 3, h: 3 }] }],
  'a dog': [floor('####################'), { dogs: [{ x: 11.5, y: 3 }] }],
  wind: [pit, { winds: [{ x: 0, y: 3, w: 20, h: 6, v: 2, on: 3, off: 2 }, { x: 8, y: 0, w: 6, h: 9, v: -3, on: 2, off: 3, offset: 1 }] }],
  'a banking plane': [pit, { banks: [{ t: 2, v: 1 }, { t: 7, v: -1 }, { t: 14, v: 0.4 }] }],
  'a low ceiling': [[...sky(20, 3), '....############....', ...sky(20, 2), '####################', '####################', '####################'], {}],
  'a very low ceiling': [[...sky(20, 4), '....############....', '....................', '####################', '####################', '####################'], {}],
};
const MIX: BagKind[] = ['regular', 'little', 'briefcase', 'trunk'];

/** Runs one world several times with different random orders and holds it to every rule. */
function hold(name: string, L: Level, items: ItemKind[], runs: number, salt: number) {
  for (let i = 0; i < runs; i++) {
    const seed = salt * 1000 + i, r = rampage(L, rng(seed), items);
    expect(r.bad, `${name}, seed ${seed}`).toBeNull();
    if (i) continue;
    const end = print(r.end);
    expect(print(replay(L, r.log)), `${name}: same orders, same ending`).toBe(end);
    // Rewinding to a few moments, in a jumbled order, gives exactly those moments; replaying gives the same end.
    const s = new Session(L);
    for (const l of r.log) { s.advance(l.tick - s.state.tick); s.order(l.cmd); }
    s.advance(99999);
    expect(print(s.state), `${name}: a session agrees`).toBe(end);
    const at = [...r.marks.keys()].reverse().slice(0, 6);
    for (const t of at) { s.rewindTo(t); expect(print(s.state), `${name}: rewound to ${t}`).toBe(r.marks.get(t)); }
    for (const l of r.log) if (l.tick >= s.state.tick) { s.advance(l.tick - s.state.tick); s.order(l.cmd); }
    s.advance(99999);
    expect(print(s.state), `${name}: played again after rewinding`).toBe(end);
  }
}

let salt = 1;
const pairs = ITEM_KINDS.flatMap((a, i) => ITEM_KINDS.slice(i).map((b) => [a, b] as const));
describe('pairs', () => {
  it.each(ITEM_KINDS.map((a) => [a]))('%s with every other item', (a) => {
    for (const [x, y] of pairs) if (x === a) for (const place of ['water', 'wind', 'steps up and down']) {
      const [map, o] = HAZARDS[place];
      hold(`${x} and ${y} at ${place}`, world(map, { ...start, ...o, kinds: ['regular', 'trunk', 'regular', 'regular'] }), [x, y], 3, salt++);
    }
  });
  it.each(ITEM_KINDS.map((a) => [a]))('%s with every kind of bag', (a) => {
    for (const kind of BAG_KINDS) for (const place of ['an open gap', 'water', 'a vent']) {
      const [map, o] = HAZARDS[place];
      hold(`${a} and ${kind} at ${place}`, world(map, { ...start, ...o, kinds: [kind, kind, 'regular', kind] }), [a], 4, salt++);
    }
  });
  it.each(Object.keys(HAZARDS).map((h) => [h]))('every item at %s', (h) => {
    const [map, o] = HAZARDS[h], L = world(map, { ...start, ...o, kinds: MIX });
    for (const a of ITEM_KINDS) hold(`${a} at ${h}`, L, [a], 4, salt++);
    hold(`everything at ${h}`, L, [...ITEM_KINDS], 8, salt++);
  });
});

describe('anything goes', () => {
  it('jumbled worlds keep every rule', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = rng(seed), { map, ...o } = jumble(rand), r = rampage(world(map, o), rand, ITEM_KINDS);
      expect(r.bad, `jumble ${seed}`).toBeNull();
    }
  });
  it('a clone and its original never touch each other', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rand = rng(seed), { map, ...o } = jumble(rand), L = world(map, o), { log } = rampage(L, rand, ITEM_KINDS);
      const S = replay(L, log, 300 + Math.floor(rand() * 900)), before = print(S), C = cloneState(S);
      expect(print(C)).toBe(before);
      const end = print(replay(L, log, Infinity, C));
      expect(print(S)).toBe(before);
      expect(print(replay(L, log, Infinity, S))).toBe(end);
    }
  });
  it('a finished game stays finished', () => {
    const L = world(floor('####################'), start), S = createState(L);
    while (!S.over) step(L, S);
    const end = print(S);
    step(L, S);
    expect(print(S)).toBe(end);
  });
});
