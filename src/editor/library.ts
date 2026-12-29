import { parseLevel } from '../sim/level';
import type { LevelDef } from '../sim/types';
import { LEVELS } from '../levels';
import { freshId, playKey, readDraft } from './model';

const KEY = 'unaccompanied-baggage-editor';
/** As many as the game keeps. */
export const MAX_LEVELS = 100;
export interface Shelf { load(): LevelDef[]; save(levels: LevelDef[]): void }
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }

/**
 * The player's own levels. The game itself only keeps levels that can be played, so half-built
 * ones are also kept here, along with which levels the author has solved and in what form.
 */
export class Library {
  levels: LevelDef[] = [];
  private solved: Record<string, string> = {};
  constructor(private readonly shelf: Shelf, private readonly store: Store | null) {
    let own: { solved?: unknown; drafts?: unknown } = {};
    try { own = JSON.parse(store?.getItem(KEY) ?? '{}') ?? {}; } catch { /* nothing remembered */ }
    if (typeof own.solved === 'object' && own.solved) for (const [k, v] of Object.entries(own.solved)) if (typeof v === 'string') this.solved[k] = v;
    const drafts = (Array.isArray(own.drafts) ? own.drafts : []).flatMap((r: { at?: unknown; def?: unknown }) => { const def = readDraft(r?.def); return def ? [{ at: Number(r.at) || 0, def }] : []; });
    const saved = shelf.load().flatMap((l) => readDraft(l) ?? []).filter((l) => !drafts.some((d) => d.def.id === l.id));
    for (const { at, def } of drafts.sort((a, b) => a.at - b.at)) saved.splice(Math.min(at, saved.length), 0, def);
    this.levels = saved.filter((l, i) => saved.findIndex((o) => o.id === l.id) === i);
  }
  get full() { return this.levels.length >= MAX_LEVELS; }
  get names() { return this.levels.map((l) => l.name); }
  /** Every id in use, the game's own levels included. */
  get ids() { return [...this.levels, ...LEVELS].map((l) => l.id); }
  newId() { return freshId(this.ids); }
  get(id: string) { return this.levels.find((l) => l.id === id); }
  /** Saves a level at the front of the list. Returns false if it could not be stored. */
  put(def: LevelDef): boolean { this.levels = [def, ...this.levels.filter((l) => l.id !== def.id)]; return this.write(); }
  /** Changes a level where it stands. */
  swap(def: LevelDef): boolean { this.levels = this.levels.map((l) => (l.id === def.id ? def : l)); return this.write(); }
  remove(id: string): boolean { this.levels = this.levels.filter((l) => l.id !== id); delete this.solved[id]; return this.write(); }

  /** True while the level still plays exactly as it did when its author got every bag home. */
  isSolved(def: LevelDef) { return this.solved[def.id] === hash(playKey(def)); }
  setSolved(def: LevelDef) { this.solved[def.id] = hash(playKey(def)); this.write(); }

  private write(): boolean {
    const drafts = this.levels.flatMap((def, at) => (parseLevel(def).level ? [] : [{ at, def }]));
    try { this.shelf.save(this.levels); this.store?.setItem(KEY, JSON.stringify({ solved: this.solved, drafts })); return true; } catch { return false; }
  }
}
/** Short fingerprint (two rounds of FNV-1a). */
function hash(s: string): string {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
