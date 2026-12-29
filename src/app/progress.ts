import { AREAS, type AreaId, type LevelDef } from '../sim/types';
import { AREA_INFO, LEVELS } from '../levels';
import type { SceneId } from '../story';
import type { Saves } from './save';

/** Passes that open the next area, and the area's own rescue level. */
export const TO_OPEN = 4;
export type Status = 'boarded' | 'open' | 'delayed' | 'closed';
export const STATUS_TEXT: Record<Status, string> = { boarded: 'Boarded', open: 'Now boarding', delayed: 'Delayed', closed: 'Gate closed' };

/** What the save means for the menu: what is open, what comes next, which scenes are due. */
export class Progress {
  constructor(private readonly saves: Saves, private readonly all: LevelDef[] = LEVELS) {}
  normal(a: AreaId) { return this.all.filter((l) => l.area === a && !l.rescue); }
  rescue(a: AreaId) { return this.all.find((l) => l.area === a && l.rescue); }
  passes(a: AreaId) { return this.normal(a).filter((l) => this.saves.best(l.id).passed).length; }
  needed(a: AreaId) { return Math.max(0, Math.min(TO_OPEN, this.normal(a).length) - this.passes(a)); }
  open(a: AreaId): boolean { const i = AREAS.indexOf(a); return i === 0 || (this.open(AREAS[i - 1]) && this.needed(AREAS[i - 1]) === 0); }
  playable(l: LevelDef) { return this.open(l.area) && (!l.rescue || this.needed(l.area) === 0); }
  status(a: AreaId): Status { const n = this.normal(a); return !this.open(a) ? (a === 'hold' ? 'closed' : 'delayed') : n.length > 0 && this.passes(a) === n.length ? 'boarded' : 'open'; }
  count(a: AreaId) { return this.normal(a).length || AREA_INFO[a].count; }
  isGold = (l: LevelDef) => this.saves.best(l.id).gold;
  get gold() { return this.all.filter((l) => this.saves.best(l.id).gold).length; }
  get total() { return this.all.length; }
  /** Where to go after a level: the next one along, then any skipped, then the rescue level, then the next area. */
  after(l: LevelDef): LevelDef | null {
    const n = this.normal(l.area), i = n.findIndex((q) => q.id === l.id), left = (q: LevelDef | undefined) => (q && this.playable(q) && !this.saves.best(q.id).passed ? q : undefined);
    const next = AREAS[AREAS.indexOf(l.area) + 1] as AreaId | undefined;
    return (i >= 0 ? n[i + 1] : undefined) ?? n.find((q) => q.id !== l.id && left(q)) ?? (l.rescue ? undefined : left(this.rescue(l.area))) ?? (next && this.open(next) ? this.normal(next)[0] : undefined) ?? this.all.find((q) => q.id !== l.id && left(q)) ?? null;
  }
  /** Where Continue goes. */
  resume(): LevelDef | null {
    const last = this.all.find((l) => l.id === this.saves.data.last);
    if (last && this.playable(last)) return this.saves.best(last.id).passed ? (this.after(last) ?? last) : last;
    return this.all.find((l) => this.playable(l) && !this.saves.best(l.id).passed) ?? this.all[0] ?? null;
  }
  /** Scenes earned but not yet watched, in order. */
  due(): SceneId[] {
    const seen = this.saves.data.seen, out: SceneId[] = [];
    AREAS.forEach((a) => { const s: SceneId = a === 'hold' ? 'ending' : a; if (!seen.includes(s) && this.open(a) && this.normal(a).length > 0 && this.needed(a) === 0) out.push(s); });
    if (!seen.includes('goldending') && this.total >= 39 && this.gold === this.total) out.push('goldending');
    return out;
  }
}
