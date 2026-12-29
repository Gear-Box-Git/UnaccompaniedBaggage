import { parseLevel } from '../sim/level';
import { BAG_COLOURS, type BagColour, type LevelDef } from '../sim/types';
import { SCENES, type SceneId } from '../story';
import { cleanBindings, defaultBindings, type Bindings } from './bindings';

export type Auto = 'auto' | 'on' | 'off';
export interface Settings {
  master: number; music: number; effects: number; steps: number;
  textSize: 1 | 1.2 | 1.45;
  contrast: Auto; calm: Auto;
  /** Off means the flight waits for as long as it takes. */
  clock: boolean;
  rewind: 'hold' | 'toggle';
  quality: 'low' | 'medium' | 'high';
  bindings: Bindings;
}
export interface Best { passed: boolean; gold: boolean; /** Most bags home. */ home: number; /** Quickest pass in seconds, or 0. */ time: number; /** Quickest gold in seconds, or 0. */ goldTime: number; /** Hints seen. */ hints: number }
export interface Save {
  version: 1;
  levels: Record<string, Best>;
  /** Last level played. */
  last: string;
  seen: SceneId[];
  /** Sticker worn by each colour of bag. */
  worn: Partial<Record<BagColour, string>>;
  /** Most gold tags whose stickers have been looked at, for the "new" dot. */
  admired: number;
  settings: Settings;
}
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const KEY = 'unaccompanied-baggage', CUSTOM = 'unaccompanied-baggage-levels', /** The editor's own notes: half-built levels and which ones are solved. */ DRAFTS = 'unaccompanied-baggage-editor', MAX_CUSTOM = 100;

export const defaultSettings = (): Settings => ({ master: 0.8, music: 0.7, effects: 0.9, steps: 0.8, textSize: 1, contrast: 'auto', calm: 'auto', clock: true, rewind: 'hold', quality: 'high', bindings: defaultBindings() });
export const freshSave = (): Save => ({ version: 1, levels: {}, last: '', seen: [], worn: {}, admired: 0, settings: defaultSettings() });
export const noBest = (): Best => ({ passed: false, gold: false, home: 0, time: 0, goldTime: 0, hints: 0 });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const pick = <T>(v: unknown, from: readonly T[], d: T): T => (from.includes(v as T) ? (v as T) : d);
const ID = /^[a-z0-9-]{1,40}$/;

/** Turns anything at all into a good save, keeping every field that makes sense. */
export function cleanSave(raw: unknown): Save {
  const out = freshSave();
  if (!isObj(raw)) return out;
  if (isObj(raw.levels)) for (const [id, v] of Object.entries(raw.levels).slice(0, 500)) {
    if (!ID.test(id) || !isObj(v)) continue;
    const passed = v.passed === true || v.gold === true;
    out.levels[id] = { passed, gold: v.gold === true, home: Math.floor(num(v.home, 0, 60, 0)), time: num(v.time, 0, 36000, 0), goldTime: num(v.goldTime, 0, 36000, 0), hints: Math.floor(num(v.hints, 0, 3, 0)) };
  }
  if (typeof raw.last === 'string' && ID.test(raw.last)) out.last = raw.last;
  if (Array.isArray(raw.seen)) out.seen = SCENES.filter((s) => (raw.seen as unknown[]).includes(s));
  if (isObj(raw.worn)) for (const c of BAG_COLOURS) { const v = raw.worn[c]; if (typeof v === 'string' && ID.test(v)) out.worn[c] = v; }
  out.admired = Math.floor(num(raw.admired, 0, 999, 0));
  if (isObj(raw.settings)) {
    const s = raw.settings, d = out.settings;
    for (const k of ['master', 'music', 'effects', 'steps'] as const) d[k] = num(s[k], 0, 1, d[k]);
    d.textSize = pick(s.textSize, [1, 1.2, 1.45] as const, d.textSize);
    d.contrast = pick(s.contrast, ['auto', 'on', 'off'] as const, d.contrast);
    d.calm = pick(s.calm, ['auto', 'on', 'off'] as const, d.calm);
    d.clock = pick(s.clock, [true, false], d.clock);
    d.rewind = pick(s.rewind, ['hold', 'toggle'] as const, d.rewind);
    d.quality = pick(s.quality, ['low', 'medium', 'high'] as const, d.quality);
    d.bindings = cleanBindings(s.bindings);
  }
  return out;
}

/** The browser's storage, or null when it is blocked. */
export function browserStore(): Store | null {
  try { const s = window.localStorage; s.setItem(`${KEY}-test`, '1'); s.removeItem(`${KEY}-test`); return s; } catch { return null; }
}

/** Progress and settings. Every change goes straight to storage; a broken or missing store only means nothing is remembered. */
export class Saves {
  data: Save;
  constructor(private readonly store: Store | null) { this.data = cleanSave(this.read(KEY)); }
  get remembers() { return this.store !== null; }
  private read(k: string): unknown { try { return JSON.parse(this.store?.getItem(k) ?? 'null'); } catch { return null; } }
  private put(k: string, v: unknown): boolean { try { this.store?.setItem(k, JSON.stringify(v)); return this.store !== null; } catch { return false; } }
  write() { return this.put(KEY, this.data); }

  best(id: string): Best { return this.data.levels[id] ?? noBest(); }
  /** Keeps the best of everything. Returns what was better than before. */
  result(id: string, r: { passed: boolean; gold: boolean; home: number; seconds: number }): { firstPass: boolean; firstGold: boolean; faster: boolean } {
    const b = this.best(id), was = r.gold ? b.goldTime : b.time, t = Math.max(0.01, r.seconds);
    const news = { firstPass: r.passed && !b.passed, firstGold: r.gold && !b.gold, faster: r.passed && was > 0 && t < was };
    const quick = (old: number) => (old > 0 ? Math.min(old, t) : t);
    this.data.levels[id] = { ...b, passed: b.passed || r.passed, gold: b.gold || r.gold, home: Math.max(b.home, r.home), time: r.passed ? quick(b.time) : b.time, goldTime: r.gold ? quick(b.goldTime) : b.goldTime };
    this.write();
    return news;
  }
  hint(id: string, n: number) { const b = this.best(id); if (n > b.hints) { this.data.levels[id] = { ...b, hints: Math.min(3, n) }; this.write(); } }
  saw(s: SceneId) { if (!this.data.seen.includes(s)) { this.data.seen.push(s); this.write(); } }
  /** Forgets progress and the editor's notes, but keeps settings and finished levels the player has made. */
  erase() { this.data = { ...freshSave(), settings: this.data.settings }; this.write(); try { this.store?.removeItem(DRAFTS); } catch { /* storage is blocked, so there is nothing to forget */ } }

  /** Levels made in the editor, newest first. Anything damaged is left out. */
  custom(): LevelDef[] {
    const raw = this.read(CUSTOM);
    return Array.isArray(raw) ? raw.slice(0, MAX_CUSTOM).flatMap((r) => parseLevel(r).level ?? []) : [];
  }
  keepCustom(levels: LevelDef[]) { return this.put(CUSTOM, levels.slice(0, MAX_CUSTOM)); }
}
