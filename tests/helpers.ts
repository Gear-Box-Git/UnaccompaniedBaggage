import { compileLevel, parseLevel, type Level } from '../src/sim/level';
import { runScript, type RunResult } from '../src/sim/script';
import type { BagKind, LevelDef } from '../src/sim/types';

/** A small test world. Rows are top to bottom; the bottom row is y=0. */
export function world(map: string[], opts: Partial<LevelDef> & { kinds?: BagKind[] } = {}): Level {
  const { kinds, ...rest } = opts;
  const w = Math.max(...map.map((r) => r.length));
  const def = {
    format: 1, id: 't', name: 't', area: 'checkin', map: map.map((r) => r.padEnd(w, '.')),
    hatch: { x: 1.5, y: 1, dir: 1, interval: 2 }, gate: { x: w - 1.5, y: 1 },
    bags: (kinds ?? ['regular']).map((kind) => ({ kind })), need: 1, time: 60,
    shelf: { ladder: 9, umbrella: 9, spring: 9, fan: 9, duck: 9, balloons: 9, cactus: 9, magnet: 9, clock: 9 }, ...rest,
  };
  const p = parseLevel(def);
  if (!p.level) throw new Error(p.errors.join('; '));
  return compileLevel(p.level);
}
export const run = (L: Level, lines: string[]): RunResult => runScript(L, lines, { keepEvents: true });
export const count = (r: RunResult, type: string, bag?: number) => r.events.filter((e) => e.type === type && (bag === undefined || e.bag === bag - 1)).length;
