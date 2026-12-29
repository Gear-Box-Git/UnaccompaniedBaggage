import { BAG_COLOURS, type LevelDef } from '../sim/types';

export interface Shape { name: string; about: string; def: Omit<LevelDef, 'format' | 'id' | 'name'> }
const bags = (n: number): LevelDef['bags'] => BAG_COLOURS.slice(0, n).map((colour) => ({ kind: 'regular', colour }));
const air = (n: number, w = 18) => Array<string>(n).fill('.'.repeat(w));

/** Starting points that already work, so there is always something to press Test on. */
export const SHAPES: Shape[] = [
  { name: 'Blank', about: 'One long floor', def: { area: 'checkin', map: [...air(8), '#'.repeat(18), ...air(3)], hatch: { x: 1.5, y: 4, dir: 1, interval: 2 }, gate: { x: 16.5, y: 4 }, bags: bags(5), need: 4, time: 60, shelf: { ladder: 1 } } },
  { name: 'Gap', about: 'A hole to get across', def: { area: 'belts', map: [...air(7), '#######...########', ...air(4)], hatch: { x: 1.5, y: 5, dir: 1, interval: 1.6 }, gate: { x: 16.5, y: 5 }, bags: bags(5), need: 4, time: 60, shelf: { ladder: 1, spring: 1 } } },
  { name: 'Step', about: 'A wall to climb', def: { area: 'dutyfree', map: [...air(6), '..........########', '..........########', '..........########', '#'.repeat(18), ...air(2)], hatch: { x: 1.5, y: 3, dir: 1, interval: 1.6 }, gate: { x: 16.5, y: 6 }, bags: bags(5), need: 4, time: 60, shelf: { ladder: 1, spring: 1 } } },
  { name: 'Two floors', about: 'A long way down', def: { area: 'rooftop', map: [...air(5), '##########........', ...air(3), '#'.repeat(18), ...air(2)], hatch: { x: 1.5, y: 7, dir: 1, interval: 2 }, gate: { x: 16.5, y: 3 }, bags: bags(5), need: 4, time: 60, shelf: { ladder: 1, umbrella: 1 } } },
  { name: 'Pool', about: 'Water in the way', def: { area: 'wetfloor', map: [...air(7), '#####k.....k######', '######.....#######', '#'.repeat(18), ...air(2)], hatch: { x: 1.5, y: 5, dir: 1, interval: 2 }, gate: { x: 16.5, y: 5 }, bags: bags(4), need: 3, time: 90, shelf: { duck: 2 }, water: [{ x: 6, w: 5, surface: 4.6, bottom: 3 }] } },
  { name: 'Banking', about: 'The floor tips over', def: { area: 'hold', map: [...air(7), '#######...########', ...air(4)], hatch: { x: 1.5, y: 5, dir: 1, interval: 2 }, gate: { x: 16.5, y: 5 }, bags: bags(5), need: 4, time: 60, shelf: { ladder: 1, cactus: 1 }, banks: [{ t: 6, v: -1 }, { t: 16, v: 0 }, { t: 24, v: 1 }] } },
];
export const fromShape = (s: Shape, id: string, name: string): LevelDef => ({ format: 1, id, name, ...structuredClone(s.def) });
