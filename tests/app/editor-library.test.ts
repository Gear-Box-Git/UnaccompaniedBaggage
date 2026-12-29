import { describe, expect, it } from 'vitest';
import { parseLevel } from '../../src/sim/level';
import type { LevelDef } from '../../src/sim/types';
import { Library, MAX_LEVELS } from '../../src/editor/library';
import { SHAPES, fromShape } from '../../src/editor/shapes';

/** A game that, like the real one, only gives back levels that can be played. */
function game() {
  let kept = '[]'; const own = new Map<string, string>();
  const host = { load: () => (JSON.parse(kept) as unknown[]).flatMap((r) => parseLevel(r).level ?? []), save: (l: LevelDef[]) => { kept = JSON.stringify(l); } };
  const store = { getItem: (k: string) => own.get(k) ?? null, setItem: (k: string, v: string) => void own.set(k, v) };
  return { host, store, own, open: () => new Library(host, store) };
}
const level = (id: string) => fromShape(SHAPES[0], id, id);

describe('my levels', () => {
  it('keeps levels newest first, renames in place and deletes', () => {
    const g = game(), l = g.open(); l.put(level('a')); l.put(level('b')); l.put(level('c')); l.put(level('a')); l.swap({ ...level('b'), name: 'New' });
    expect(g.open().levels.map((x) => x.name)).toEqual(['a', 'c', 'New']); l.remove('c'); expect(g.open().levels).toHaveLength(2);
  });
  it('keeps unfinished levels in their place even though the game drops them', () => {
    const g = game(), l = g.open(); l.put(level('a')); l.put({ ...level('b'), bags: [] }); l.put(level('c')); expect(g.host.load()).toHaveLength(2);
    expect(g.open().levels.map((x) => x.id)).toEqual(['c', 'b', 'a']); const again = g.open(); again.put(level('b')); expect(g.open().levels.map((x) => x.id)).toEqual(['b', 'c', 'a']); again.remove('b'); expect(g.open().get('b')).toBeUndefined();
  });
  it('remembers a solved level until it plays differently', () => {
    const g = game(), l = g.open(), a = level('a'); l.put(a); l.setSolved(a); expect(g.open().isSolved({ ...a, name: 'Other', hints: ['x'] })).toBe(true); expect(g.open().isSolved({ ...a, time: 61 })).toBe(false);
    l.remove('a'); expect(g.open().isSolved(a)).toBe(false);
  });
  it('survives damaged or missing storage', () => {
    const g = game(); for (const bad of ['{', 'null', '[]', '{"solved":4,"drafts":[null,{"def":3}]}']) { g.own.set('unaccompanied-baggage-editor', bad); expect(g.open().levels).toEqual([]); }
    expect(new Library(g.host, null).put(level('a'))).toBe(true); expect(new Library({ ...g.host, save: () => { throw new Error('full'); } }, null).put(level('a'))).toBe(false);
  });
  it('knows when it is full and never reuses an id', () => { const l = game().open(); for (let i = 0; i < MAX_LEVELS; i++) l.put(level(l.newId())); expect(l.full).toBe(true); expect(new Set(l.ids).size).toBe(l.ids.length); });
});
