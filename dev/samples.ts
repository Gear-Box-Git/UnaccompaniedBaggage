import type { AreaId, BagSpec, LevelDef } from '../src/sim/types';

/** Made-up levels that show every kind of scenery, one per area, plus wide and crowded ones. For looking at only. */
const mix: BagSpec[] = [{ kind: 'regular' }, { kind: 'regular' }, { kind: 'trunk' }, { kind: 'little' }, { kind: 'regular' }, { kind: 'briefcase' }, { kind: 'regular' }, { kind: 'regular' }];
const all = { ladder: 4, umbrella: 4, spring: 4, fan: 4, duck: 4, balloons: 4, cactus: 4, magnet: 4, clock: 4 };
const make = (id: string, area: AreaId, map: string[], more: Partial<LevelDef>): LevelDef => ({
  format: 1, id, name: id, area, map, hatch: { x: 1.5, y: 3, dir: 1, interval: 1.4 }, gate: { x: map[0].length - 1.5, y: 3 }, bags: mix, need: 6, time: 120, shelf: all, solutions: { ordinary: [], gold: [] }, ...more,
});
const E = (n: number) => '.'.repeat(n);
export const SAMPLES: LevelDef[] = [
  make('x-checkin', 'checkin', [E(20), E(20), E(20), E(20), E(20), '..............######', '..............######', '..............######', '########...#########', '########...#########', E(20)].slice(0, 11), {
    hatch: { x: 1.5, y: 3, dir: 1, interval: 1.4 }, gate: { x: 18.5, y: 6 }, solutions: { ordinary: [], gold: ['pack 1 ladder', 'wait 1 out', 'wait 1 x>=7', 'open 1 right'] } }),
  make('x-belts', 'belts', [E(22), E(22), E(22), '....<<<<<<<.....######', E(22), E(22), E(22), '#####>>>>>>...))))####', E(22), E(22)], {
    hatch: { x: 1.5, y: 3, dir: 1, interval: 1.4 }, gate: { x: 20.5, y: 7 } }),
  make('x-dutyfree', 'dutyfree', [E(24), E(24), E(24), E(24), '...........v............', '...........#............', '###...######v###########', '###...##################', '########################'], {
    hatch: { x: 1.5, y: 3, dir: 1, interval: 1.4 }, gate: { x: 22.5, y: 3 }, blocks: [{ kind: 'trolley', x: 8.5, y: 3 }, { kind: 'crate', x: 9.5, y: 3 }], doors: [{ x: 16, y: 3, h: 2 }], dogs: [{ x: 19.5, y: 3 }] }),
  make('x-wetfloor', 'wetfloor', [E(22), E(22), E(22), E(22), E(22), E(22), E(22), '######k........k######', '######..........######', '######..........######'], {
    gate: { x: 20.5, y: 3 }, water: [{ x: 6, w: 10, surface: 2.2, current: 0.6 }], solutions: { ordinary: [], gold: ['pack 1 duck', 'wait 1 out', 'wait 1 x>=5.6', 'open 1 right'] } }),
  make('x-rooftop', 'rooftop', [E(24), E(24), E(24), E(24), '...................#####', E(24), E(24), '#######.......#####.....', E(24), E(24)], {
    gate: { x: 22.5, y: 6 }, winds: [{ x: 7, y: 1, w: 8, h: 7, v: 1.8, on: 3, off: 3, offset: 1 }], solutions: { ordinary: [], gold: ['pack 1 umbrella', 'pack 2 balloons'] } }),
  make('x-hold', 'hold', [E(20), E(20), E(20), E(20), E(20), E(20), E(20), '####################', E(20), E(20)], {
    blocks: [{ kind: 'crate', x: 9.5, y: 3 }, { kind: 'crate', x: 10.5, y: 3 }, { kind: 'crate', x: 10, y: 4 }], banks: [{ t: 3, v: 1 }, { t: 12, v: -1 }] }),
  make('x-wide', 'belts', [E(26), E(26), E(26), E(26), '..........#######.........', E(26), E(26), '##########.......#########', E(26), E(26), E(26)], {
    bags: Array.from({ length: 9 }, () => ({ kind: 'regular' as const })), hatch: { x: 1.5, y: 4, dir: 1, interval: 1.2 }, gate: { x: 24.5, y: 4 } }),
  make('x-flat', 'belts', Array.from({ length: 12 }, (_, i) => (i === 7 ? '#'.repeat(22) : E(22))), { hatch: { x: 1.5, y: 5, dir: 1, interval: 1 }, gate: { x: 20.5, y: 5 } }),
  make('x-crowd', 'belts', [E(28), E(28), E(28), E(28), E(28), E(28), '#'.repeat(28), E(28), E(28), E(28), '#'.repeat(28), E(28), E(28)], { hatch: { x: 1.5, y: 7, dir: 1, interval: 1 }, gate: { x: 26.5, y: 7 }, bags: Array.from({ length: 60 }, (_, i) => mix[i % 8]) }),
];
