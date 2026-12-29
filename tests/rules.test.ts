import { describe, expect, it } from 'vitest';
import { count, run, world } from './helpers';

const flat = (n: number, rows = 6) => [...Array(rows).fill('.'.repeat(n)), '#'.repeat(n)];
const E = (n: number, rows: number) => Array(rows).fill('.'.repeat(n));

describe('walking and falling', () => {
  it('walks to the gate, turning at walls', () => {
    expect(run(world(flat(12)), []).gold).toBe(true);
    const r = run(world(flat(12), { hatch: { x: 5, y: 1, dir: -1, interval: 1 } }), []);
    expect(r.gold).toBe(true); expect(count(r, 'turn')).toBe(1);
  });
  it('survives a drop of 3 and not of 4', () => {
    for (const [h, ok] of [[3, true], [4, false]] as const) {
      const map = [...E(12, 5), ...Array(h).fill('####........'), '############'];
      const r = run(world(map, { hatch: { x: 1.5, y: h + 1, dir: 1, interval: 1 } }), []);
      expect(r.gold).toBe(ok);
      if (!ok) expect(r.state.bags[0].lost).toBe('fall');
    }
  });
  it('is lost in water', () => {
    const r = run(world([...E(12, 4), '####....####', '############'], { hatch: { x: 1.5, y: 2, dir: 1, interval: 1 }, gate: { x: 10, y: 2 }, water: [{ x: 4, w: 4, surface: 1.5 }] }), []);
    expect(r.state.bags[0].lost).toBe('water');
  });
  it('lets closed bags pass through each other', () => {
    const r = run(world(flat(14), { kinds: ['trunk', 'briefcase', 'regular'] }), []);
    expect(r.gold).toBe(true); expect(count(r, 'turn')).toBe(0);
  });
  it('kerbs turn bags round', () => {
    const r = run(world([...E(12, 4), '###k....####', '............'], { hatch: { x: 1.5, y: 2, dir: 1, interval: 1 }, gate: { x: 10, y: 2 }, time: 20 }), []);
    expect(r.state.bags[0].lost).toBe('flight'); expect(count(r, 'turn')).toBeGreaterThan(3);
  });
});

describe('ladder', () => {
  const up = (h: number) => world([...E(14, 6), ...Array(h).fill('.......#######'), '##############'], { kinds: ['regular', 'regular', 'trunk'], gate: { x: 12, y: h + 1 } });
  it.each([1, 2, 3, 4])('climbs %i', (h) => {
    const r = run(up(h), ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5.8', 'open 1 right']);
    expect(r.home).toBe(2);
  });
  it('does not climb 5', () => { expect(run(up(5), ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5.8', 'open 1 right']).home).toBe(0); });
  it('descends 4 for bags above, and carries bags up from below', () => {
    const map = [...E(16, 5), ...Array(4).fill('######..........'), '################'];
    const L = world(map, { kinds: ['regular', 'regular'], hatch: { x: 1.5, y: 5, dir: 1, interval: 2 } });
    const r = run(L, ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5', 'open 1 right']);
    expect(r.home).toBe(1); expect(r.state.bags[1].phase).toBe('home');
  });
  it('drops whoever is on it when closed', () => {
    const map = [...E(16, 4), '######....######', '................'];
    const L = world(map, { kinds: ['regular', 'regular'], hatch: { x: 1.5, y: 2, dir: 1, interval: 2 }, gate: { x: 14, y: 2 } });
    const r = run(L, ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5', 'open 1 right', 'wait 2 x>=8', 'close 1']);
    expect(r.lost).toBe(2);
  });
  it('bridges 4 and not 5', () => {
    for (const [gap, home] of [[4, 1], [5, 0]]) {
      const row = '######' + '.'.repeat(gap) + '######';
      const L = world([...E(row.length, 4), row, '.'.repeat(row.length)], { kinds: ['regular', 'regular'], hatch: { x: 1.5, y: 2, dir: 1, interval: 2 }, gate: { x: row.length - 2, y: 2 } });
      expect(run(L, ['wait 1 out', 'pack 1 ladder', 'wait 1 x>=5.1', 'open 1 right']).home).toBe(home);
    }
  });
});

describe('umbrella', () => {
  it('is the only way to brake: opening and closing anything else in the air does not soften a fall', () => {
    const w = [...E(14, 8), '######........', ...E(14, 6), '#'.repeat(14)];
    for (const item of ['spring', 'ladder', 'cactus']) {
      const r = run(world(w, { hatch: { x: 1.5, y: 8, dir: 1, interval: 2 } }), ['wait 1 out', `pack 1 ${item}`, 'wait 1 air y<=6', 'open 1 right', 'wait 1 y<=3', 'close 1']);
      expect(r.problem).toBe(null); expect(r.state.bags[0].lost).toBe('fall');
    }
  });
  const map = [...E(12, 5), ...Array(8).fill('####........'), '############'];
  const L = (o = {}) => world(map, { hatch: { x: 1.5, y: 9, dir: 1, interval: 1 }, ...o });
  it('makes a long drop soft, then stands until closed', () => {
    expect(run(L(), ['wait 1 out', 'pack 1 umbrella', 'wait 1 air x>=4', 'open 1 right', 'wait 1 ground', 'close 1']).gold).toBe(true);
    expect(run(L(), ['wait 1 out', 'pack 1 umbrella', 'wait 1 air x>=4', 'open 1 right']).state.bags[0].lost).toBe('flight');
  });
  it('drifts clear of the ledge he stepped off, however early he opens', () => {
    const r = run(L({ time: 12 }), ['wait 1 out', 'pack 1 umbrella', 'wait 1 air x>=4', 'open 1 right', 'wait 1 ground']);
    expect(r.state.bags[0].x).toBeGreaterThanOrEqual(4450);
  });
  it('is moved by wind, in the air and on the ground', () => {
    const w = { winds: [{ x: 0, y: 0, w: 12, h: 14, v: 1, on: 99, off: 0 }] };
    const r = run(L(w), ['wait 1 out', 'pack 1 umbrella', 'wait 1 air x>=4', 'open 1 right', 'wait 1 ground x>=10', 'close 1']);
    expect(r.gold).toBe(true);
  });
  it('closing in mid-air means falling', () => {
    expect(run(L(), ['wait 1 out', 'pack 1 umbrella', 'wait 1 air x>=4', 'open 1 right', 'wait 1 y<=6', 'close 1']).state.bags[0].lost).toBe('fall');
  });
});

describe('spring', () => {
  it('throws 5 along and 3 up; trunks 2 along', () => {
    const L = world(flat(20, 9), { kinds: ['regular', 'regular', 'trunk'], time: 14 });
    const xs: number[] = [];
    const r = run(L, ['wait 1 out', 'pack 1 spring', 'wait 1 x>=5', 'open 1 right']);
    const x0 = r.state.bags[0].x;
    for (const e of r.events) if (e.type === 'land' && e.value! > 0) xs.push(e.x - x0);
    expect(xs).toEqual([5000, 2000]);
  });
  it('sends bags the way it was flicked', () => {
    const r = run(world(flat(20, 9), { kinds: ['regular', 'regular'], time: 20 }), ['wait 1 out', 'pack 1 spring', 'wait 1 x>=8', 'open 1 left', 'wait 2 air left']);
    expect(r.problem).toBeNull();
  });
  it('bonks on a low ceiling', () => {
    const r = run(world(['.'.repeat(20), '.'.repeat(20), '#'.repeat(20), ...flat(20, 2)], { kinds: ['regular', 'regular'] }), ['wait 1 out', 'pack 1 spring', 'wait 1 x>=8', 'open 1 right']);
    expect(count(r, 'bonk')).toBeGreaterThan(0); expect(r.home).toBe(0);
  });
});

describe('fan and balloons', () => {
  const map = [...E(20, 8), '...............#####', '...............#####', '...............#####', '...............#####', '...............#####', '#'.repeat(20)];
  const L = (o = {}) => world(map, { kinds: ['regular', 'regular'], gate: { x: 18, y: 6 }, time: 40, ...o });
  it('balloons lift until closed, a fan pushes the airship, and forces add up', () => {
    const answer = ['wait 1 out', 'pack 1 fan', 'wait 2 out', 'pack 2 balloons', 'wait 1 x>=9.5', 'open 1 right', 'wait 2 x>=10', 'open 2 right', 'wait 2 x>=15.6', 'close 2'];
    const r = run(L(), answer);
    // The breeze only reaches three units up, so he drifts and then rises out of it.
    expect(r.state.bags[1].x).toBeGreaterThan(13000);
    const still = run(L({ winds: [{ x: 0, y: 0, w: 20, h: 14, v: -1.8, on: 99, off: 0 }] }), answer.slice(0, -2));
    expect(still.state.bags[1].x).toBeLessThan(10200);
  });
});

describe('duck', () => {
  const map = [...E(18, 4), '######......######', '######......######', '##################'];
  const L = (o = {}) => world(map, { kinds: ['regular', 'regular', 'regular'], hatch: { x: 1.5, y: 3, dir: 1, interval: 2 }, gate: { x: 16, y: 3 }, water: [{ x: 6, w: 6, surface: 2.5 }], ...o });
  it('hops in, waits for one friend, crosses, and both get off', () => {
    const r = run(L(), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'wait 1 docked x>=9', 'close 1']);
    expect(r.home).toBe(2); expect(r.lost).toBe(1);
    expect(count(r, 'board')).toBe(1);
  });
  it('comes back for more', () => {
    const kerb = map.map((row, i) => (i === 4 ? '#####k......######' : row));
    const r = run(world(kerb, { ...L().def, map: kerb }), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'wait 2 home', 'open 1 left', 'wait 1 docked x<=8', 'wait 3 x>=4 right', 'open 1 right', 'wait 3 home', 'close 1']);
    expect(r.problem).toBeNull(); expect(r.gold).toBe(true);
  });
  it('is useless on land', () => {
    const r = run(world(flat(12)), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right']);
    expect(r.state.bags[0].lost).toBe('flight');
  });
  it('is filled by a trunk', () => {
    const r = run(L({ kinds: ['trunk', 'regular'] }), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'wait 1 docked x>=9', 'close 1']);
    expect(r.state.bags[0].phase).toBe('home'); expect(count(r, 'board')).toBe(0);
  });
  it('drifts with the current and floats up as water rises', () => {
    const r = run(L({ water: [{ x: 6, w: 6, surface: 2.5, current: -1.2 }], time: 30 }), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right']);
    expect(r.state.bags[0].x).toBeLessThan(7100);
    const up = run(L({ water: [{ x: 6, w: 6, surface: 1.5, rise: [{ t: 10, surface: 2.5 }] }], time: 40 }), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'wait 1 docked x>=9 y>=2.9', 'close 1', 'wait 1 home']);
    expect(up.problem).toBeNull();
  });
  it('lets a friend off where the bank is only damp', () => {
    for (const surface of [2.5, 3, 3.1]) {
      const r = run(L({ kinds: ['regular', 'regular'], water: [{ x: 6, w: 12, surface }], time: 40 }), ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'wait 2 home']);
      expect(r.problem, `${surface}`).toBeNull();
    }
  });
  describe('and rising water', () => {
    const tide = (t: number) => world([...E(18, 4), '............######', '............######', '######......######', '######......######', '##################'], {
      kinds: ['regular', 'regular'], hatch: { x: 1.5, y: 3, dir: 1, interval: 2 }, gate: { x: 16, y: 5 }, time: 60, water: [{ x: 0, w: 12, surface: 2.5, rise: [{ t, surface: 2.5 }, { t: t + 12, surface: 4.5 }] }] });
    const start = ['wait 1 out', 'pack 1 duck', 'wait 1 x>=5', 'open 1 right', 'after 0.6'];
    it('keeps a friend who stepped on at the bank it faces', () => {
      const r = run(tide(10), [...start, 'open 1 left', 'wait 2 ride', 'after 25', 'wait 2 ride', 'open 1 right', 'wait 2 home', 'close 1']);
      expect(r.problem).toBeNull(); expect(r.gold).toBe(true); expect(count(r, 'board', 2)).toBe(1); expect(count(r, 'ashore', 2)).toBe(1);
    });
    it('never puts a friend ashore on a floor that is flooding, only on a dry one', () => {
      // Out to the middle and back again: at 12 seconds the floor is safe or about to go under.
      const back = [...start, 'wait 2 ride', 'wait 1 x>=8.5', 'open 1 left', 'after 6'];
      const dry = run(tide(40), back), wet = run(tide(7), [...back, 'wait 2 ride', 'after 15', 'wait 2 ride', 'open 1 right', 'wait 2 home', 'close 1']);
      expect(count(dry, 'ashore', 2)).toBe(1);
      expect(wet.problem).toBeNull(); expect(wet.gold).toBe(true); expect(count(wet, 'ashore', 2)).toBe(1);
    });
  });
});

describe('cactus', () => {
  it('turns the crowd round', () => {
    const r = run(world(flat(14), { kinds: ['regular', 'regular', 'trunk'], hatch: { x: 1.5, y: 1, dir: 1, interval: 2 }, time: 20 }), ['wait 1 out', 'pack 1 cactus', 'wait 1 x>=8', 'open 1 right']);
    expect(r.home).toBe(0); expect(count(r, 'turn')).toBeGreaterThan(2);
  });
  it('pops balloons, and what is popped is gone', () => {
    const r = run(world(flat(14, 9), { kinds: ['regular', 'regular'], time: 20 }), ['wait 1 out', 'pack 1 cactus', 'wait 2 out', 'pack 2 balloons', 'wait 1 x>=8', 'open 1 right', 'wait 2 x>=7.1', 'open 2 right']);
    expect(count(r, 'pop', 2)).toBe(1); expect(r.state.bags[1].items).toEqual([]); expect(r.state.shelf.balloons).toBe(8);
  });
});

describe('magnet', () => {
  it('drags briefcases back', () => {
    const r = run(world(flat(20), { kinds: ['regular', 'briefcase'], time: 20 }), ['wait 1 out', 'pack 1 magnet', 'wait 1 x>=5', 'open 1 right']);
    expect(r.home).toBe(0); expect(r.state.bags[1].x - r.state.bags[0].x).toBeLessThan(1000);
  });
  it('rolls a trolley into a pit to make a floor, and leaves crates alone', () => {
    const map = [...E(20, 5), '########.###########', '####################'];
    const base = { kinds: ['regular' as const, 'regular' as const], hatch: { x: 1.5, y: 2, dir: 1 as const, interval: 3 }, gate: { x: 18, y: 2 }, time: 40 };
    const r = run(world(map, { ...base, blocks: [{ kind: 'trolley', x: 11.5, y: 2 }] }), ['wait 1 out', 'pack 1 magnet', 'wait 1 x>=6', 'open 1 right', 'after 6', 'close 1']);
    expect(r.state.blocks[0]).toMatchObject({ x: 8500, y: 1000 }); expect(r.gold).toBe(true);
    const c = run(world(map, { ...base, blocks: [{ kind: 'crate', x: 11.5, y: 2 }] }), ['wait 1 out', 'pack 1 magnet', 'wait 1 x>=6', 'open 1 right']);
    expect(c.state.blocks[0].x).toBe(11500);
  });
  it('holds a metal gate open only while it is out', () => {
    const L = world(flat(20, 4), { kinds: ['regular', 'regular'], doors: [{ x: 10, y: 1, h: 2 }], time: 40 });
    expect(run(L, []).home).toBe(0);
    const r = run(L, ['wait 1 out', 'pack 1 magnet', 'wait 1 x>=7', 'open 1 right', 'wait 2 x>=12', 'close 1']);
    expect(r.state.bags[1].phase).toBe('home'); expect(r.home).toBe(1);
  });
});

describe('clock and dog', () => {
  it('freezes nearby bags for five seconds but not its owner', () => {
    const r = run(world(flat(16), { kinds: ['regular', 'regular'] }), ['wait 1 out', 'pack 1 clock', 'wait 2 x>=2', 'open 1 right', 'wait 2 frozen', 'close 1', 'after 4.5', 'wait 2 frozen']);
    expect(r.problem).toBeNull(); expect(r.gold).toBe(true);
    expect(r.state.bags[1].doneAt - r.state.bags[0].doneAt).toBeGreaterThan(300);
  });
  it('wakes the dog, who carries a bag back to the hatch with his item', () => {
    const r = run(world(flat(24), { kinds: ['regular', 'regular'], dogs: [{ x: 14, y: 1 }] }), ['wait 1 out', 'pack 1 clock', 'wait 1 x>=8', 'open 1 right']);
    expect(count(r, 'doggrab')).toBe(1); expect(count(r, 'spawn', 1)).toBe(2);
    expect(r.gold).toBe(true); expect(r.state.bags[0].items).toEqual(['clock']); expect(r.state.dogs[0].phase).toBe('sleep');
  });
});

describe('belts, slopes and little ones', () => {
  it('a fast belt carries walkers back; an open bag stays put', () => {
    const L = (row: string) => world([...E(16, 4), row], { time: 20 });
    expect(run(L('####(((((((#####'), []).home).toBe(0);
    expect(run(L('####<<<<<<<#####'), []).home).toBe(1);
    const r = run(L('####)))))))#####'), ['wait 1 out', 'pack 1 cactus', 'wait 1 x>=7', 'open 1 right']);
    expect(r.state.bags[0].x).toBeLessThan(7100);
  });
  it('banking makes downhill quicker, and crates slide', () => {
    const t = (v: number) => run(world(flat(16), { banks: [{ t: 0, v }] }), []).seconds;
    expect(t(1)).toBeLessThan(t(0)); expect(t(-1)).toBeGreaterThan(t(0));
    const r = run(world(flat(16), { banks: [{ t: 0, v: 1 }], blocks: [{ kind: 'crate', x: 6.5, y: 1 }], time: 20 }), []);
    expect(r.state.blocks[0].x).toBe(15500);
  });
  it('little ones fit vents and follow the nearest bag', () => {
    const map = [...E(16, 3), '......##########', '......vv........', '################'];
    const L = world(map, { kinds: ['regular', 'little'], time: 20 });
    expect(run(L, []).state.bags.map((b) => b.phase === 'home')).toEqual([false, false]);
    expect(run(world(map, { kinds: ['little'] }), []).gold).toBe(true);
  });
  it('trunks carry two items and both come out', () => {
    const r = run(world(flat(16, 9), { kinds: ['trunk', 'regular'], time: 20 }), ['wait 1 out', 'pack 1 cactus', 'pack 1 balloons', 'after 1', 'open 1 right']);
    expect(r.state.bags[0].items).toEqual(['cactus']); expect(count(r, 'pop', 1)).toBe(1);
  });
});

describe('review findings', () => {
  it('a ladder comes down when its owner is blown off his spot', () => {
    const map = [...E(20, 6), '############....####', '....................'];
    const L = world(map, { kinds: ['trunk', 'regular'], hatch: { x: 1.5, y: 2, dir: 1, interval: 15 }, gate: { x: 18, y: 2 }, time: 50, winds: [{ x: 0, y: 2, w: 20, h: 5, v: -1, on: 99, off: 0, offset: 18 }] });
    const r = run(L, ['wait 1 out', 'pack 1 ladder', 'pack 1 umbrella', 'wait 1 x>=11', 'open 1 right']);
    expect(r.state.bags[0].x).toBeLessThan(9000);
    const still = run(world(map, { ...L.def, winds: [] }), ['wait 1 out', 'pack 1 ladder', 'pack 1 umbrella', 'wait 1 x>=11', 'open 1 right']);
    expect(still.state.bags[1].phase).toBe('home');
  });
  it('bags can walk under a raised tank of water', () => {
    const L = world([...E(14, 4), '.....####.....', ...E(14, 3), '#'.repeat(14)], { water: [{ x: 5, w: 4, surface: 6, bottom: 5 }] });
    expect(run(L, []).gold).toBe(true);
  });
  it('a tip cannot name a bag that is not there, however it is spaced', () => {
    expect(() => world(flat(12), { tips: [{ text: 'x', bag: 1, when: ' 99 x>=1' }] })).toThrow(/no bag 99/);
  });
});
