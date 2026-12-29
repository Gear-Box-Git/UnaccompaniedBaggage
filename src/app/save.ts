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
  /** How many times progress was erased. A copy with a lower count is from before, and is not brought back. */
  erased: number;
  settings: Settings;
}
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const KEY = 'unaccompanied-baggage', CUSTOM = 'unaccompanied-baggage-levels', /** The editor's own notes: half-built levels and which ones are solved. */ DRAFTS = 'unaccompanied-baggage-editor', MAX_CUSTOM = 100, /** Ending of the key that keeps text the game could not read. */ DAMAGED = '-damaged';

export const defaultSettings = (): Settings => ({ master: 0.8, music: 0.7, effects: 0.9, steps: 0.8, textSize: 1, contrast: 'auto', calm: 'auto', clock: true, rewind: 'hold', quality: 'high', bindings: defaultBindings() });
export const freshSave = (): Save => ({ version: 1, levels: {}, last: '', seen: [], worn: {}, admired: 0, erased: 0, settings: defaultSettings() });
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
  out.admired = Math.floor(num(raw.admired, 0, 999, 0)); out.erased = Math.floor(num(raw.erased, 0, 1e9, 0));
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

const parse = (text: string | null): unknown => { try { return JSON.parse(text ?? 'null'); } catch { return undefined; } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const least = (a: number, b: number) => (a > 0 && b > 0 ? Math.min(a, b) : a || b);
/** The better half of each. */
const bestOf = (a: Best, b: Best): Best => ({ passed: a.passed || b.passed, gold: a.gold || b.gold, home: Math.max(a.home, b.home), time: least(a.time, b.time), goldTime: least(a.goldTime, b.goldTime), hints: Math.max(a.hints, b.hints) });
/** Takes over whatever they changed since `was` and we did not. */
function adopt<T extends object>(mine: T, was: T, theirs: T, keys: readonly (keyof T)[]) { for (const k of keys) if (same(mine[k], was[k])) mine[k] = theirs[k]; }

/**
 * Progress and settings. Every change goes straight to storage; a broken or missing store only means nothing is remembered.
 * The game may be open twice, so what the other one stored is taken in before anything is written.
 */
export class Saves {
  data: Save;
  /** The stored text this copy last read or wrote. */
  private text: string | null;
  constructor(private readonly store: Store | null) { this.text = this.get(KEY); this.data = cleanSave(this.readable(KEY, this.text)); }
  get remembers() { return this.store !== null; }
  private get(k: string): string | null { try { return this.store?.getItem(k) ?? null; } catch { return null; } }
  private set(k: string, text: string): boolean { try { this.store?.setItem(k, text); return this.store !== null; } catch { return false; } }
  /** Reads stored text. What makes no sense is put aside first, because the next write would lose it for good. */
  private readable(k: string, text: string | null): unknown {
    const v = parse(text);
    if (text && v !== null && (k === CUSTOM ? !Array.isArray(v) : !isObj(v))) this.set(k + DAMAGED, text);
    return v;
  }
  /** Takes in what another tab has stored since. Returns true if there was anything. */
  refresh(): boolean {
    const text = this.get(KEY);
    if (text === null || text === this.text) return false;
    const raw = this.readable(KEY, text), was = cleanSave(parse(this.text)), mine = this.data; this.text = text;
    if (!isObj(raw)) return false;
    const theirs = cleanSave(raw), S = mine.settings, T = theirs.settings;
    adopt(S, was.settings, T, (Object.keys(T) as (keyof Settings)[]).filter((k) => k !== 'bindings'));
    if (same(S.bindings, was.settings.bindings)) Object.assign(S.bindings, T.bindings);
    if (theirs.erased > mine.erased) { const { settings: _, ...rest } = theirs; Object.assign(mine, rest); } else if (theirs.erased === mine.erased) {
      for (const [id, b] of Object.entries(theirs.levels)) mine.levels[id] = bestOf(this.best(id), b);
      mine.seen = SCENES.filter((s) => mine.seen.includes(s) || theirs.seen.includes(s)); mine.admired = Math.max(mine.admired, theirs.admired);
      adopt(mine, was, theirs, ['last']); adopt(mine.worn, was.worn, theirs.worn, BAG_COLOURS);
    }
    return true;
  }
  /** Whether a change to this key in storage is about progress or settings. Null means everything. */
  concerns(key: string | null) { return key === null || key === KEY; }
  write() { this.refresh(); const text = JSON.stringify(this.data); if (!this.set(KEY, text)) return false; this.text = text; return true; }

  best(id: string): Best { return this.data.levels[id] ?? noBest(); }
  /** Keeps the best of everything. Returns whether it was the quickest yet. */
  result(id: string, r: { passed: boolean; gold: boolean; home: number; seconds: number }): { faster: boolean } {
    this.refresh();
    const b = this.best(id), was = r.gold ? b.goldTime : b.time, t = Math.max(0.01, r.seconds);
    this.data.levels[id] = bestOf(b, { passed: r.passed, gold: r.gold, home: r.home, time: r.passed ? t : 0, goldTime: r.gold ? t : 0, hints: 0 });
    this.write();
    return { faster: r.passed && was > 0 && t < was };
  }
  hint(id: string, n: number) { this.refresh(); const b = this.best(id); if (n > b.hints) { this.data.levels[id] = { ...b, hints: Math.min(3, n) }; this.write(); } }
  saw(s: SceneId) { this.refresh(); if (!this.data.seen.includes(s)) { this.data.seen.push(s); this.write(); } }
  /** Forgets progress and the editor's notes, but keeps settings and finished levels the player has made. */
  erase() { this.refresh(); this.data = { ...freshSave(), settings: this.data.settings, erased: this.data.erased + 1 }; this.write(); try { this.store?.removeItem(DRAFTS); } catch { /* storage is blocked, so there is nothing to forget */ } }

  /** Levels made in the editor, newest first. Anything damaged is left out. */
  custom(): LevelDef[] {
    const text = this.get(CUSTOM), raw = this.readable(CUSTOM, text); if (!Array.isArray(raw)) return [];
    const good = raw.slice(0, MAX_CUSTOM).flatMap((r) => parseLevel(r).level ?? []);
    if (good.length < raw.length) this.set(CUSTOM + DAMAGED, text!);
    return good;
  }
  keepCustom(levels: LevelDef[]) { return this.set(CUSTOM, JSON.stringify(levels.slice(0, MAX_CUSTOM))); }
}
