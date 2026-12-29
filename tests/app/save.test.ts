import { describe, expect, it } from 'vitest';
import { Saves, cleanSave, freshSave, type Store } from '../../src/app/save';
import { Progress } from '../../src/app/progress';
import type { LevelDef } from '../../src/sim/types';

const shelf = (start: Record<string, string> = {}) => { const m = new Map(Object.entries(start)); const s: Store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; return { s, m }; };
const KEY = 'unaccompanied-baggage';
const pass = { passed: true, gold: false, home: 6, seconds: 40 }, gold = { passed: true, gold: true, home: 7, seconds: 50 };

describe('save', () => {
  it('survives anything in storage', () => {
    for (const bad of ['', '{', 'null', '[]', '7', '"x"', '{"levels":[1],"settings":4,"seen":{},"worn":[]}', '{"levels":{"a":null,"__proto__":{"gold":true}}}']) expect(new Saves(shelf({ [KEY]: bad }).s).data).toEqual(freshSave());
  });
  it('keeps good fields beside bad ones', () => {
    const d = cleanSave({ version: 99, last: 'belts-2', seen: ['intro', 'nope'], worn: { blue: 'star', red: 5, green: 'star' }, levels: { 'belts-2': { gold: true, home: 'x', time: -4 }, 'BAD ID': { passed: true } }, settings: { master: 7, music: 'loud', textSize: 1.2, calm: 'maybe', clock: false } });
    expect(d.levels).toEqual({ 'belts-2': { passed: true, gold: true, home: 0, time: 0, goldTime: 0, hints: 0 } });
    expect(d.last).toBe('belts-2'); expect(d.seen).toEqual(['intro']); expect(d.worn).toEqual({ blue: 'star' });
    expect(d.settings).toMatchObject({ master: 1, music: 0.7, textSize: 1.2, calm: 'auto', clock: false });
  });
  it('works with no storage, or storage that throws', () => {
    const none = new Saves(null); none.result('a', pass); expect(none.best('a').passed).toBe(true); expect(none.remembers).toBe(false);
    const boom = () => { throw new Error('full'); }, s = new Saves({ getItem: boom, setItem: boom, removeItem: boom });
    expect(() => s.result('a', gold)).not.toThrow(); expect(s.best('a').gold).toBe(true); expect(s.custom()).toEqual([]); expect(s.keepCustom([])).toBe(false);
  });
  it('writes every result at once and never loses a better one', () => {
    const { s } = shelf(), a = new Saves(s);
    expect(a.result('belts-2', gold)).toEqual({ faster: false });
    expect(a.result('belts-2', pass)).toEqual({ faster: true });
    a.result('belts-2', { passed: false, gold: false, home: 2, seconds: 3 });
    expect(new Saves(s).best('belts-2')).toMatchObject({ passed: true, gold: true, home: 7, time: 40, goldTime: 50 });
  });
  it('erases progress but not settings, home-made levels or half-built ones', () => {
    const { s, m } = shelf(), a = new Saves(s); m.set('unaccompanied-baggage-levels', '[]'); m.set('unaccompanied-baggage-editor', '{}'); a.data.settings.music = 0.1; a.result('x', gold); a.saw('intro'); a.erase();
    const b = new Saves(s); expect(b.data.levels).toEqual({}); expect(b.data.seen).toEqual([]); expect(b.data.settings.music).toBe(0.1); expect(m.has('unaccompanied-baggage-levels')).toBe(true); expect(m.get('unaccompanied-baggage-editor')).toBe('{}');
  });
  it('keeps what two tabs did, in either order', () => {
    const { s } = shelf(), a = new Saves(s), b = new Saves(s);
    a.result('x', gold); a.saw('intro'); b.result('y', pass); b.result('x', { ...pass, seconds: 30 }); b.saw('checkin'); b.hint('x', 2); a.write();
    for (const d of [a.data, new Saves(s).data]) { expect(d.levels.x).toEqual({ passed: true, gold: true, home: 7, time: 30, goldTime: 50, hints: 2 }); expect(d.levels.y.passed).toBe(true); expect(d.seen).toEqual(['intro', 'checkin']); }
  });
  it('shares settings, bindings and stickers between tabs, each keeping its own last change', () => {
    const { s } = shelf(), a = new Saves(s), b = new Saves(s), keys = b.data.settings.bindings;
    a.data.settings.music = 0.2; a.data.settings.bindings.keys.rewind = 'KeyT'; a.data.worn.blue = 'star'; a.write(); b.data.settings.effects = 0.3; b.data.worn.red = 'moon'; b.write();
    expect(b.data.settings).toMatchObject({ music: 0.2, effects: 0.3 }); expect(keys.keys.rewind).toBe('KeyT'); expect(b.data.worn).toEqual({ blue: 'star', red: 'moon' });
    expect(a.refresh()).toBe(true); expect(a.data).toEqual(b.data); expect(a.refresh()).toBe(false);
    delete a.data.worn.blue; a.write(); b.write(); expect(new Saves(s).data.worn).toEqual({ red: 'moon' });
  });
  it('does not bring back erased progress from another tab', () => {
    const { s } = shelf(), a = new Saves(s), b = new Saves(s); a.result('x', gold); b.refresh(); b.saw('intro'); a.erase(); b.write();
    expect(b.data.levels).toEqual({}); expect(new Saves(s).data).toMatchObject({ levels: {}, seen: [] });
    b.result('y', pass); a.write(); expect(Object.keys(new Saves(s).data.levels)).toEqual(['y']);
  });
  it('puts text it cannot read aside before writing over it', () => {
    const torn = '{"version":1,"levels":{"checkin-1":{"passed":true}', { s, m } = shelf({ [KEY]: torn }), a = new Saves(s); a.result('x', pass);
    expect(m.get(`${KEY}-damaged`)).toBe(torn); expect(new Saves(s).best('x').passed).toBe(true);
    m.set(KEY, '{oh'); a.saw('intro'); expect(m.get(`${KEY}-damaged`)).toBe('{oh'); expect(new Saves(s).best('x').passed).toBe(true);
    m.set(`${KEY}-levels`, '[null]'); a.custom(); a.keepCustom([]); expect(m.get(`${KEY}-levels-damaged`)).toBe('[null]');
    const fine = shelf(); new Saves(fine.s).write(); expect([...fine.m.keys()]).toEqual([KEY]);
  });
  it('drops damaged home-made levels', () => { expect(new Saves(shelf({ 'unaccompanied-baggage-levels': '[{"format":1},null,3]' }).s).custom()).toEqual([]); });
});

describe('progress', () => {
  const lv = (area: string, n: number | 'rescue') => ({ id: `${area}-${n}`, area, ...(n === 'rescue' ? { rescue: true } : {}) }) as LevelDef;
  const all = [...[1, 2, 3, 4, 5].map((n) => lv('checkin', n)), lv('checkin', 'rescue'), ...[1, 2, 3, 4, 5, 6].map((n) => lv('belts', n))];
  it('opens the next area and the rescue level after four passes', () => {
    const s = new Saves(null), p = new Progress(s, all);
    expect(p.status('checkin')).toBe('open'); expect(p.status('belts')).toBe('delayed'); expect(p.status('hold')).toBe('closed');
    [1, 2, 3].forEach((n) => s.result(`checkin-${n}`, pass)); expect(p.open('belts')).toBe(false); expect(p.needed('checkin')).toBe(1); expect(p.playable(all[5])).toBe(false); expect(p.due()).toEqual([]);
    s.result('checkin-4', pass); expect(p.open('belts')).toBe(true); expect(p.playable(all[5])).toBe(true); expect(p.due()).toEqual(['checkin']); expect(p.status('checkin')).toBe('open');
    s.saw('checkin'); expect(p.due()).toEqual([]); s.result('checkin-5', pass); expect(p.status('checkin')).toBe('boarded');
  });
  it('knows where to go next', () => {
    const s = new Saves(null), p = new Progress(s, all);
    expect(p.resume()?.id).toBe('checkin-1'); s.data.last = 'checkin-3'; expect(p.resume()?.id).toBe('checkin-3');
    s.result('checkin-3', pass); expect(p.resume()?.id).toBe('checkin-4');
    [2, 4, 5].forEach((n) => s.result(`checkin-${n}`, pass)); expect(p.after(all[4])?.id).toBe('checkin-1');
    s.result('checkin-1', pass); expect(p.after(all[4])?.id).toBe('checkin-rescue'); expect(p.after(all[5])?.id).toBe('belts-1');
  });
});
