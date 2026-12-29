import { parseLevel } from '../sim/level';
import { AREAS, type AreaId, type LevelDef } from '../sim/types';

export interface AreaInfo { id: AreaId; name: string; gate: string; count: number }
export const AREA_INFO: Record<AreaId, AreaInfo> = {
  checkin: { id: 'checkin', name: 'Check-in', gate: 'Gate 1', count: 5 },
  belts: { id: 'belts', name: 'Baggage belts', gate: 'Gate 7', count: 6 },
  dutyfree: { id: 'dutyfree', name: 'Duty free', gate: 'Gate 12', count: 6 },
  wetfloor: { id: 'wetfloor', name: 'Wet floor', gate: 'Gate 20', count: 6 },
  rooftop: { id: 'rooftop', name: 'Rooftop', gate: 'Gate 28', count: 5 },
  hold: { id: 'hold', name: 'The hold', gate: 'Straps', count: 5 },
};

const files = import.meta.glob('../../levels/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const all = Object.entries(files).map(([path, raw]) => {
  const p = parseLevel(raw);
  if (!p.level) throw new Error(`${path}: ${p.errors.join(' ')}`);
  return p.level;
});
const num = (l: LevelDef) => (l.rescue ? 99 : Number(l.id.split('-')[1]));
/** Every built-in level, area by area; each area's rescue level comes last. Files are levels/<area>-<n>.json and levels/<area>-rescue.json. */
export const LEVELS: LevelDef[] = AREAS.flatMap((a) => all.filter((l) => l.area === a).sort((x, y) => num(x) - num(y)));
export const levelsOf = (a: AreaId) => LEVELS.filter((l) => l.area === a);
export const levelById = (id: string) => LEVELS.find((l) => l.id === id);
