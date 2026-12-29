import { describe, expect, it } from 'vitest';
import { LIMITS, compileLevel, parseLevel } from '../../src/sim/level';
import { describe as describe_, runScript } from '../../src/sim/script';
import type { LevelDef } from '../../src/sim/types';
import * as M from '../../src/editor/model';
import { SHAPES, fromShape } from '../../src/editor/shapes';

const full = (): LevelDef => ({
  format: 1, id: 'my-test', name: 'Test', area: 'wetfloor',
  map: ['............', '............', '....vv......', '............', '####....####', '####....####', '############'],
  hatch: { x: 1.5, y: 3, dir: 1, interval: 2 }, gate: { x: 10.5, y: 3 },
  bags: [{ kind: 'regular', colour: 'blue' }, { kind: 'trunk', colour: 'red' }, { kind: 'little', colour: 'pink' }], need: 2, time: 60, shelf: { ladder: 1 },
  water: [{ x: 4, w: 4, surface: 2.6, bottom: 1, rise: [{ t: 5, surface: 2 }, { t: 9, surface: 3 }] }],
  blocks: [{ kind: 'crate', x: 9.5, y: 3 }], doors: [{ x: 8, y: 3, h: 2 }], dogs: [{ x: 2.5, y: 3 }],
  winds: [{ x: 3, y: 3, w: 6, h: 3, v: 1, on: 4, off: 4, offset: 0 }], banks: [{ t: 5, v: 1 }],
  tips: [{ text: 'Him', bag: 2, when: '2 x>=3.5 closed', until: 'home>=1' }, { text: 'There', x: 5, y: 3 }],
  solutions: { ordinary: ['pack 1 ladder'], gold: ['pack 1 ladder'] },
});
const ok = (d: LevelDef) => expect(parseLevel(d).errors).toEqual([]);
const edit = (fn: (d: LevelDef) => void) => { const d = full(); fn(d); return d; };

describe('history', () => {
  it('undoes and redoes, and forgets the future after a new change', () => {
    const doc = new M.Doc(full()), a = doc.def;
    expect(doc.change((d) => { d.name = 'B'; })).toBe(true); doc.change((d) => { d.name = 'C'; });
    expect(a.name).toBe('Test');
    doc.undo(); expect(doc.def.name).toBe('B'); doc.undo(); expect(doc.def).toBe(a); expect(doc.undo()).toBe(false);
    doc.redo(); expect(doc.def.name).toBe('B'); doc.change((d) => { d.name = 'D'; }); expect(doc.redo()).toBe(false);
  });
  it('ignores changes that change nothing', () => { const doc = new M.Doc(full()); expect(doc.change((d) => M.paint(d, [[0, 0]], '#'))).toBe(false); expect(doc.canUndo).toBe(false); });
  it('treats a drag as one step', () => {
    const doc = new M.Doc(full());
    for (let c = 4; c < 8; c++) doc.change((d) => M.paint(d, [[c, 3]], '#'), 'drag');
    doc.seal(); doc.change((d) => M.paint(d, [[0, 5]], '#'), 'drag');
    doc.undo(); expect(M.charAt(doc.def, 7, 3)).toBe('#'); doc.undo(); expect(M.charAt(doc.def, 4, 3)).toBe('.'); expect(doc.canUndo).toBe(false);
  });
  it('leaves no trace of a drag that came back or was cancelled', () => {
    const doc = new M.Doc(full()), g = { kind: 'gate', i: 0 } as const;
    doc.change((d) => M.moveThing(d, g, 9.5, 3), 'g'); doc.change((d) => M.moveThing(d, g, 10.5, 3), 'g'); doc.seal(); expect(doc.canUndo).toBe(false);
    doc.change((d) => M.moveThing(d, g, 9.5, 3), 'g'); doc.cancel('g'); expect(doc.def.gate.x).toBe(10.5); expect(doc.canUndo).toBe(false);
    doc.cancel('g'); expect(doc.def.gate.x).toBe(10.5);
  });
  it('drops written answers only when play changes', () => {
    const doc = new M.Doc(full());
    doc.change((d) => { d.name = 'New'; d.hints = ['x']; d.bags[0].colour = 'teal'; }); expect(doc.def.solutions).toBeDefined();
    doc.change((d) => { d.time = 50; }); expect(doc.def.solutions).toBeUndefined();
    doc.undo(); expect(doc.def.solutions).toBeDefined();
  });
  it('keeps thousands of steps and follows the camera shift', () => {
    const doc = new M.Doc(full());
    for (let i = 0; i < 3000; i++) doc.change((d) => { d.time = 60 + (i % 2 ? 0 : 1) + i / 1000; });
    let n = 0; while (doc.undo()) n++; expect(n).toBe(3000);
    doc.change((d) => { M.resize(d, 'left', 2); }, '', { x: 2, y: 0 }); expect(doc.origin.x).toBe(2); doc.undo(); expect(doc.origin.x).toBe(0);
  });
});

describe('tiles', () => {
  it('paints from the bottom up and ignores cells outside', () => {
    const d = edit((d) => M.paint(d, [[0, 6], [-1, 2], [12, 2], [3, 99]], '>'));
    expect(d.map[0]).toBe('>...........'); expect(d.map.every((r) => r.length === 12)).toBe(true); expect(d.map.join('').split('>').length).toBe(2);
  });
  it('fills lines without holes and boxes in any direction', () => {
    const l = M.lineCells([0, 0], [7, 3]); expect(l.length).toBe(8); l.slice(1).forEach(([c, r], i) => { expect(Math.abs(c - l[i][0])).toBeLessThan(2); expect(Math.abs(r - l[i][1])).toBeLessThan(2); });
    expect(M.lineCells([2, 2], [2, 2])).toEqual([[2, 2]]); expect(M.rectCells([3, 4], [1, 2])).toHaveLength(9);
  });
  it('rubs out things standing in the cells too', () => {
    const d = edit((d) => M.erase(d, M.rectCells([8, 3], [9, 3]))); expect(d.blocks).toBeUndefined(); expect(d.doors).toBeUndefined(); expect(d.dogs).toHaveLength(1); expect(d.water).toHaveLength(1);
  });
});

describe('things', () => {
  it('adds every kind and stays valid', () => {
    const d = full();
    for (const k of ['block', 'door', 'dog', 'wind', 'water', 'gate'] as const) expect(M.addThing(d, k, 5.2, 4.1)).not.toBeNull();
    d.gate = { x: 10.5, y: 3 }; ok(d);
  });
  it('fills a pit with water just under its banks', () => {
    const d = full(); delete d.water; const r = M.addThing(d, 'water', 5.5, 1.5)!;
    expect(d.water![r.i]).toEqual({ x: 4, w: 4, surface: 2.6, bottom: 1 });
    const o = full(); delete o.water; o.map[5] = '............'; M.addThing(o, 'water', 5.5, 1.5); expect(o.water![0]).toEqual({ x: 4, w: 4, surface: 2.6, bottom: 1 });
  });
  it('puts things on the floor, on top of crates and out of walls', () => {
    const d = full(); M.addThing(d, 'block', 9.5, 6, 'crate'); expect(d.blocks![1]).toEqual({ kind: 'crate', x: 9.5, y: 4 });
    M.addThing(d, 'dog', 0.5, 1); expect(d.dogs![1].y).toBe(3); expect(M.settle(d, 5.5, 3)).toBe(1);
  });
  it('stops at the limits', () => { const d = full(); while (M.addThing(d, 'wind', 3, 3)); expect(d.winds).toHaveLength(LIMITS.maxEntities); while (M.addThing(d, 'dog', 3, 3)); expect(d.dogs).toHaveLength(4); ok(d); });
  it('moves and sizes everything anywhere without leaving the map', () => {
    for (const [x, y] of [[-50, -50], [50, 50], [-3, 4], [6.3, 2.2], [NaN, 1]].slice(0, 4)) {
      const d = full(); for (const t of M.things(d)) { M.moveThing(d, t, x, y); for (const [hx, hy] of M.handlesOf(t.kind)) M.sizeThing(d, t, hx, hy, x, y); }
      expect(parseLevel(d).errors.filter((e) => !/inside a wall|needs a floor/.test(e))).toEqual([]);
      expect(M.readDraft(d)!.water).toEqual(d.water);
    }
  });
  it('moves a pool with its bottom and its tide', () => {
    const d = edit((d) => M.moveThing(d, { kind: 'water', i: 0 }, 5, 2)); expect(d.water![0]).toEqual({ x: 5, w: 4, surface: 3.6, bottom: 2, rise: [{ t: 5, surface: 3 }, { t: 9, surface: 4 }] });
  });
  it('drags one edge and leaves the other three', () => {
    const d = edit((d) => M.sizeThing(d, { kind: 'wind', i: 0 }, -1, 1, 1.2, 5.1)); expect(d.winds![0]).toMatchObject({ x: 1, y: 3, w: 8, h: 2 });
  });
  it('picks the smallest thing first', () => { expect(M.thingsAt(full(), 9.7, 3.5).map((t) => t.kind)).toEqual(['block', 'gate']); expect(M.thingsAt(full(), 6, 0.5)).toEqual([]); });
  it('copies beside and removes', () => {
    const d = full(), t = M.copyThing(d, { kind: 'block', i: 0 })!; expect(d.blocks![t.i].x).toBe(10.5); d.blocks![1].kind = 'trolley'; expect(d.blocks![0].kind).toBe('crate');
    M.removeThing(d, t); M.removeThing(d, { kind: 'block', i: 0 }); expect(d.blocks).toBeUndefined(); M.removeThing(d, { kind: 'gate', i: 0 }); expect(d.gate).toBeDefined(); expect(M.copyThing(d, { kind: 'gate', i: 0 })).toBeNull();
  });
});

describe('resizing', () => {
  it('shifts every single thing with the picture', () => {
    const d = edit((d) => { expect(M.resize(d, 'left', 3)).toBe(3); expect(M.resize(d, 'bottom', 2)).toBe(2); });
    expect(d.map).toHaveLength(9); expect(d.map[8]).toBe('.'.repeat(15)); expect(d.map[4]).toBe('...####....####');
    expect(d.hatch).toMatchObject({ x: 4.5, y: 5 }); expect(d.gate).toEqual({ x: 13.5, y: 5 }); expect(d.blocks![0]).toMatchObject({ x: 12.5, y: 5 }); expect(d.doors![0]).toEqual({ x: 11, y: 5, h: 2 }); expect(d.dogs![0]).toEqual({ x: 5.5, y: 5 });
    expect(d.winds![0]).toMatchObject({ x: 6, y: 5, w: 6, h: 3 }); expect(d.water![0]).toEqual({ x: 7, w: 4, surface: 4.6, bottom: 3, rise: [{ t: 5, surface: 4 }, { t: 9, surface: 5 }] });
    expect(d.tips![0].when).toBe('2 x>=6.5 closed'); expect(d.tips![0].until).toBe('home>=1'); expect(d.tips![1]).toMatchObject({ x: 8, y: 5 }); ok(d);
  });
  it('comes back exactly when undone the other way', () => { const d = edit((d) => { for (const s of ['left', 'right', 'top', 'bottom'] as const) M.resize(d, s, 2); for (const s of ['left', 'right', 'top', 'bottom'] as const) M.resize(d, s, -2); }); expect(JSON.stringify(d)).toBe(JSON.stringify({ ...full() })); });
  it('grows right and up without moving anything', () => { const d = edit((d) => { M.resize(d, 'right', 2); M.resize(d, 'top', 2); }); expect(d.gate).toEqual(full().gate); expect(d.water).toEqual(full().water); ok(d); });
  it('trims or removes what falls off, and keeps the hatch and gate', () => {
    const d = edit((d) => { d.map = d.map.map((r) => r + '....'); d.blocks!.push({ kind: 'crate', x: 15.5, y: 0 }); d.gate.x = 14.5; M.resize(d, 'right', -8); });
    expect(M.sizeOf(d).w).toBe(8); expect(d.gate.x).toBe(7.5); expect(d.blocks).toBeUndefined(); expect(d.doors).toBeUndefined(); expect(d.winds![0]).toMatchObject({ x: 3, w: 5 });
    expect(parseLevel(d).errors.filter((e) => !/gate/i.test(e))).toEqual([]);
  });
  it('drops a pool cut away from below', () => { const d = edit((d) => { d.map = ['............', '............', ...d.map]; M.resize(d, 'bottom', -3); }); expect(d.water).toBeUndefined(); expect(d.hatch.y).toBe(0); });
  it('obeys the limits', () => { const d = full(); expect(M.resize(d, 'left', 999)).toBe(36); expect(M.resize(d, 'left', 1)).toBe(0); expect(M.resize(d, 'right', -999)).toBe(-40); expect(M.resize(d, 'top', -9)).toBe(-2); expect(M.sizeOf(d)).toEqual({ w: LIMITS.minW, h: LIMITS.minH }); });
  it('never makes a level that cannot be read, whatever the order', () => {
    let s = 7; const rnd = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
    const d = full(), sides = ['left', 'right', 'top', 'bottom'] as const;
    for (let i = 0; i < 400; i++) {
      M.resize(d, sides[rnd(4)], rnd(9) - 4); if (rnd(3) === 0) M.addThing(d, (['block', 'door', 'dog', 'wind', 'water'] as const)[rnd(5)], rnd(48), rnd(24));
      const t = M.things(d); M.moveThing(d, t[rnd(t.length)], rnd(60) - 6, rnd(30) - 3);
      expect(parseLevel(d).errors.filter((e) => !/inside a wall|floor/.test(e))).toEqual([]);
    }
  });
});

describe('bags and steps', () => {
  it('renumbers every half of a two-part tip', () => {
    const tip = (when: string) => edit((d) => { d.tips = [{ text: 'Him', x: 5, y: 3, when }]; }), two = tip('1 open and 3 home');
    M.removeBag(two, 1); expect(two.tips![0].when).toBe('1 open and 2 home'); ok(two);
    const gone = tip('1 open and 2 home'); M.removeBag(gone, 1); expect(gone.tips).toBeUndefined();
    const any = tip('any open and home>=1'); M.removeBag(any, 1); expect(any.tips![0].when).toBe('any open and home>=1');
  });
  it('keeps how many may be missed', () => { const d = full(); M.addBag(d); expect(d.need).toBe(3); M.removeBag(d, 0); expect(d.need).toBe(2); while (d.bags.length) M.removeBag(d, 0); expect(d.need).toBe(1); M.addBag(d); M.addBag(d); expect(d.need).toBe(2); });
  it('keeps tips pointing at the same bag', () => {
    const d = full(); M.moveBag(d, 1, 0); expect(d.bags[0].kind).toBe('trunk'); expect(d.tips![0]).toMatchObject({ bag: 1, when: '1 x>=3.5 closed' }); M.moveBag(d, 0, 9); expect(d.bags[0].kind).toBe('trunk');
    M.removeBag(d, 0); expect(d.tips).toHaveLength(1); ok(d);
  });
  it('stops at sixty', () => { const d = full(); for (let i = 0; i < 99; i++) M.addBag(d); expect(d.bags).toHaveLength(LIMITS.maxBags); ok(d); });
  it('orders steps and separates equal ones', () => { expect(M.sortSteps([{ t: 9 }, { t: 3 }, { t: 3 }]).map((s) => s.t)).toEqual([3, 3.5, 9]); expect(M.sortSteps([{ t: 900 }, { t: 900 }, { t: 2000 }]).map((s) => s.t)).toEqual([899, 899.5, 900]); });
  it('drops a shelf item at zero', () => { const d = full(); M.setShelf(d, 'ladder', 0); M.setShelf(d, 'fan', 99); expect(d.shelf).toEqual({ fan: LIMITS.maxItems }); });
});

describe('problems', () => {
  const said = (fn: (d: LevelDef) => void) => M.problems(edit(fn));
  it('is quiet about a good level', () => expect(said(() => {})).toEqual([]));
  it('says what is wrong and where', () => {
    expect(said((d) => { d.name = ' '; })[0]).toMatchObject({ text: 'Give your level a name.', stops: true, panel: 'level' });
    expect(said((d) => { d.bags = []; })[0]).toMatchObject({ text: 'Add at least one bag.', panel: 'bags' });
    expect(said((d) => { d.gate.y = 1; })[0]).toMatchObject({ stops: true, ref: { kind: 'gate' } });
    expect(said((d) => { d.gate.y = 5; })[0].text).toBe('The gate has no floor to stand on.');
    expect(said((d) => { d.dogs![0].y = 5; })).toEqual([{ text: 'A dog has no floor to sleep on.', stops: true, ref: { kind: 'dog', i: 0 } }]);
    expect(said((d) => { d.shelf = {}; })[0]).toMatchObject({ stops: false, panel: 'shelf' });
    expect(said((d) => { d.banks![0].t = 80; })[0].stops).toBe(false);
  });
  it('agrees with the reader about what is ready', () => { for (const fn of [(d: LevelDef) => { d.gate.y = 1; }, (d: LevelDef) => { d.dogs![0].y = 5; }, (d: LevelDef) => { d.hatch.y = 0; }, () => {}]) { const d = edit(fn); expect(M.problems(d).some((p) => p.stops)).toBe(!M.ready(d)); } });
});

describe('files', () => {
  it('makes ids and names nobody has', () => {
    let n = 0; expect(M.freshId(['my-000000'], () => (n++ ? 0.5 : 0))).toBe('my-i00000');
    expect(M.freshName('A', [])).toBe('A'); expect(M.freshName('A', ['A', 'A 2'])).toBe('A 3'); expect(M.freshName('A 2', ['A 2'])).toBe('A 3'); expect(M.freshName('x'.repeat(60), ['x'.repeat(60)]).length).toBeLessThanOrEqual(60);
  });
  it('goes out and comes back the same', () => { const p = M.takeIn(M.exportText(full())!, []); expect(p.level).toEqual(parseLevel(full()).level); expect(M.exportText(edit((d) => { d.bags = []; }))).toBeNull(); });
  it('never takes an id that is in use', () => { const p = M.takeIn(M.exportText(full())!, ['my-test']); expect(p.level!.id).toMatch(/^my-[a-z0-9]{6}$/); expect(p.level!.name).toBe('Test'); });
  it('is friendly about rubbish', () => {
    for (const t of ['', '  ', 'hello', '{', '[]', 'null', '{"format":2}', '{"format":1,"map":["<img src=x onerror=alert(1)>"]}', 'x'.repeat(LIMITS.maxBytes + 1), '{"__proto__":{"a":1}}']) { const p = M.takeIn(t, []); expect(p.level).toBeNull(); expect(p.errors.length).toBeGreaterThan(0); }
  });
  it('makes safe file names', () => { expect(M.fileName({ ...full(), name: '../../Été & <b>' })).toBe('ete-b.json'); expect(M.fileName({ ...full(), name: '???' })).toBe('level.json'); });
  it('copies a built-in level without its lessons', () => { const c = M.copyLevel({ ...full(), rescue: true }, 'my-1', 'Mine', false); expect(c.tips ?? c.solutions ?? c.rescue).toBeUndefined(); expect(M.copyLevel(full(), 'my-1', 'Mine', true).tips).toBeDefined(); });
  it('keeps the tips and answers of an unfinished draft, but only sound ones', () => {
    for (const fn of [(d: LevelDef) => { d.name = ''; }, (d: LevelDef) => { d.gate.y = 1; }]) { const d = edit(fn), r = M.readDraft(JSON.parse(JSON.stringify(d)))!; expect(parseLevel(d).level).toBeNull(); expect(r.tips).toEqual(d.tips); expect(r.solutions).toEqual(d.solutions); }
    const odd = M.readDraft({ ...full(), name: '', tips: [{ text: 4 }, { text: 'a', bag: 1, when: '9 open' }, { text: 'b', bag: 1, when: 'nonsense' }, { text: 'Good', bag: 1, extra: 1 }], solutions: { ordinary: ['explode 1'], gold: [] } })!;
    expect(odd.tips).toEqual([{ text: 'Good', bag: 1 }]); expect(odd.solutions).toBeUndefined();
  });
  it('drops the answers of a copied level: at once for a built-in one, and on the first edit of play for your own', () => {
    expect(M.copyLevel(full(), 'my-1', 'Mine', false).solutions).toBeUndefined();
    const doc = new M.Doc(M.copyLevel(full(), 'my-1', 'Mine', true)); expect(doc.def.solutions).toBeDefined(); doc.change((d) => M.paint(d, [[5, 6]], '#')); expect(doc.def.solutions).toBeUndefined();
  });
  it('mends saved drafts that are unfinished or damaged', () => {
    const d = edit((d) => { d.gate.y = 1; d.bags = []; d.need = 1; d.name = ''; delete d.tips; delete d.solutions; }); expect(M.readDraft(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(M.readDraft(null)).toBeNull(); expect(M.readDraft({ map: [] })).toBeNull();
    const odd = M.readDraft({ map: ['#?', 'abc'], bags: [{ kind: 'zebra' }, 4], hatch: { x: 1e9 }, water: [{}], banks: [{ t: 'x' }, {}], shelf: { gun: 3, fan: 2 } })!; compileLevel(odd);
    expect(M.sizeOf(odd)).toEqual({ w: LIMITS.minW, h: LIMITS.minH }); expect(odd.bags).toEqual([{ kind: 'regular' }]); expect(odd.shelf).toEqual({ fan: 2 });
    odd.name = 'x'; expect(parseLevel(odd).errors.filter((e) => !/gate|hatch/i.test(e))).toEqual([]);
  });
});

describe('starting shapes', () => {
  const ladder = (x: number) => ['wait 1 out', 'pack 1 ladder', `wait 1 x>=${x}`, 'open 1 right'];
  const answers: Record<string, string[]> = {
    Blank: [], Gap: ladder(6), Step: ladder(9), 'Two floors': ladder(9), Banking: ladder(6),
    Pool: ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5 right', 'open 1 right', 'wait 1 x>=9 docked', 'close 1', 'wait 3 out', 'pack 3 duck', 'wait 3 x>=5 right', 'open 3 right', 'wait 3 x>=9 docked', 'close 3'],
  };
  for (const s of SHAPES) it(`${s.name} works as it is`, () => {
    const d = fromShape(s, 'my-1', s.name); expect(M.problems(d)).toEqual([]);
    const r = runScript(compileLevel(d), answers[s.name]); expect(r.problem).toBeNull(); expect(r.passed, r.state.bags.map(describe_).join('; ')).toBe(true);
  });
});
