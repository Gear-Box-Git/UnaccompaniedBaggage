/**
 * Everything the level editor knows about changing a level, with no page or picture involved.
 * Functions here change the draft they are given; Doc copies the draft first and keeps the history.
 * Columns count from the left and rows from the bottom, like level units.
 */
import { CELL_CHARS, Cell, LIMITS, importLevel, parseLevel } from '../sim/level';
import { AREAS, BAG_COLOURS, BAG_KINDS, ITEM_KINDS, type BagSpec, type ItemKind, type LevelDef, type TipDef } from '../sim/types';

export type ThingKind = 'hatch' | 'gate' | 'water' | 'block' | 'door' | 'dog' | 'wind';
/** Points at one thing in a level. Hatch and gate always have index 0. */
export interface Ref { kind: ThingKind; i: number }
export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type CellPos = [c: number, r: number];

const LISTS = { water: 'water', block: 'blocks', door: 'doors', dog: 'dogs', wind: 'winds' } as const;
type ListKind = keyof typeof LISTS;
const isList = (k: ThingKind): k is ListKind => k !== 'hatch' && k !== 'gate';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const tidyNum = (v: number) => Math.round(v * 1000) / 1000;
export const snap = (v: number, step: number) => tidyNum(Math.round(v / step) * step);
export const sizeOf = (d: LevelDef) => ({ w: d.map[0].length, h: d.map.length });
export const sameRef = (a: Ref | null, b: Ref | null) => a?.kind === b?.kind && a?.i === b?.i;

/* ----------------------------------------------------------------- history */

/** What makes a level play the way it does. Two drafts with the same key play the same. */
export function playKey(d: LevelDef): string {
  const { map, hatch, gate, bags, need, time, shelf, water, blocks, doors, dogs, winds, banks } = d, some = <T>(l: T[] | undefined) => (l?.length ? l : 0);
  return JSON.stringify([map, hatch, gate, bags.map((b) => b.kind), need, time, ITEM_KINDS.map((k) => shelf[k] ?? 0), some(water), some(blocks), some(doors), some(dogs), some(winds), some(banks)]);
}

const plain = (d: LevelDef) => JSON.stringify(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)));
interface Version { def: LevelDef; origin: { x: number; y: number } }
/** A draft with undo and redo. Changes sharing a group name (one drag, one spell of typing) undo as one. */
export class Doc {
  private now: Version; private past: Version[] = []; private future: Version[] = []; private group = '';
  constructor(def: LevelDef) { this.now = { def, origin: { x: 0, y: 0 } }; }
  get def() { return this.now.def; }
  /** How far the level has been shifted by growing it on the left or bottom, so that a camera can follow. */
  get origin() { return this.now.origin; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Applies a change to a copy. Returns whether anything is different. */
  change(fn: (d: LevelDef) => void, group = '', shift = { x: 0, y: 0 }): boolean {
    const old = this.now.def, d = structuredClone(old);
    fn(d);
    if (JSON.stringify(d) === JSON.stringify(old)) return false;
    // A written answer is only true for the level it was written for.
    const base = group && group === this.group ? this.past.at(-1)!.def : old;
    if (base.solutions) { if (playKey(d) !== playKey(base)) delete d.solutions; else d.solutions = structuredClone(base.solutions); }
    if (!group || group !== this.group) this.past.push(this.now);
    this.group = group; this.future = [];
    this.now = { def: d, origin: { x: this.now.origin.x + shift.x, y: this.now.origin.y + shift.y } };
    return true;
  }
  /** Ends the current group. A group that came back to where it began leaves no trace. */
  seal() {
    if (this.group && this.past.length && plain(this.past.at(-1)!.def) === plain(this.now.def)) this.past.pop();
    this.group = '';
  }
  /** Whether a group is still open and has changed something. */
  open(group: string) { return group !== '' && group === this.group; }
  /** Abandons the current group, as if it never happened. */
  cancel(group: string) { if (this.open(group)) { this.now = this.past.pop()!; this.group = ''; } }
  undo(): boolean { this.seal(); const p = this.past.pop(); if (!p) return false; this.future.push(this.now); this.now = p; return true; }
  redo(): boolean { this.seal(); const f = this.future.pop(); if (!f) return false; this.past.push(this.now); this.now = f; return true; }
}

/* ------------------------------------------------------------------- tiles */

export const cellAt = (d: LevelDef, c: number, r: number): Cell => CELL_CHARS[d.map[d.map.length - 1 - r]?.[c] ?? '.'] ?? Cell.Empty;
export const charAt = (d: LevelDef, c: number, r: number) => d.map[d.map.length - 1 - r]?.[c] ?? '.';
export const inside = (d: LevelDef, c: number, r: number) => r >= 0 && r < d.map.length && c >= 0 && c < d.map[0].length;

export function paint(d: LevelDef, cells: CellPos[], ch: string) {
  const rows = d.map.map((r) => [...r]);
  for (const [c, r] of cells) if (inside(d, c, r)) rows[rows.length - 1 - r][c] = ch;
  d.map = rows.map((r) => r.join(''));
}
/** Every cell between two, so that a fast drag leaves no holes. */
export function lineCells([c0, r0]: CellPos, [c1, r1]: CellPos): CellPos[] {
  const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)), out: CellPos[] = [];
  for (let i = 0; i <= n; i++) out.push([Math.round(c0 + ((c1 - c0) * i) / (n || 1)), Math.round(r0 + ((r1 - r0) * i) / (n || 1))]);
  return out;
}
export function rectCells([c0, r0]: CellPos, [c1, r1]: CellPos): CellPos[] {
  const out: CellPos[] = [];
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) out.push([c, r]);
  return out;
}
/** Rubs out tiles, and any trolley, crate, door or dog standing in those cells. */
export function erase(d: LevelDef, cells: CellPos[]) {
  paint(d, cells, '.');
  const hit = (ref: Ref) => { const b = boxOf(d, ref); return cells.some(([c, r]) => c + 0.5 > b.x && c + 0.5 < b.x + b.w && r + 0.5 > b.y && r + 0.5 < b.y + b.h); };
  for (const ref of things(d).filter((t) => t.kind === 'block' || t.kind === 'door' || t.kind === 'dog').filter(hit).sort((a, b) => b.i - a.i)) removeThing(d, ref);
}

/* ------------------------------------------------------------------ things */

export function things(d: LevelDef): Ref[] {
  const out: Ref[] = [{ kind: 'hatch', i: 0 }, { kind: 'gate', i: 0 }];
  for (const k of Object.keys(LISTS) as ListKind[]) d[LISTS[k]]?.forEach((_, i) => out.push({ kind: k, i }));
  return out;
}
export const exists = (d: LevelDef, t: Ref) => !isList(t.kind) || !!d[LISTS[t.kind]]?.[t.i];

/** The space a thing takes up on screen, for outlines and picking. */
export function boxOf(d: LevelDef, { kind, i }: Ref): Box {
  switch (kind) {
    case 'hatch': return { x: d.hatch.x - 0.9, y: d.hatch.y, w: 1.8, h: 1.9 };
    case 'gate': return { x: d.gate.x - 1, y: d.gate.y, w: 2, h: 3 };
    case 'block': { const b = d.blocks![i]; return { x: b.x - 0.5, y: b.y, w: 1, h: 1 }; }
    case 'door': { const o = d.doors![i]; return { x: o.x, y: o.y, w: 1, h: o.h }; }
    case 'dog': { const o = d.dogs![i]; return { x: o.x - 0.8, y: o.y, w: 1.6, h: 1 }; }
    case 'wind': { const { x, y, w, h } = d.winds![i]; return { x, y, w, h }; }
    case 'water': { const o = d.water![i], y = Math.min(o.bottom ?? 0, o.surface - 0.2); return { x: o.x, y, w: o.w, h: o.surface - y }; }
  }
}
/** Things under a point, smallest first, so that a crate in a pool is easy to pick. */
export function thingsAt(d: LevelDef, x: number, y: number, slack = 0): Ref[] {
  return things(d).map((t) => ({ t, b: boxOf(d, t) }))
    .filter(({ b }) => x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack)
    .sort((p, q) => p.b.w * p.b.h - q.b.w * q.b.h).map((p) => p.t);
}

/** Where something put down at (x, y) comes to rest: out of the wall, then down to the first floor, if there is one. Blocks also stack on each other (all but `block` itself). */
export function settle(d: LevelDef, x: number, y: number, block?: number): number {
  const c = clamp(Math.floor(x), 0, sizeOf(d).w - 1), top = d.map.length;
  const solid = (r: number) => cellAt(d, c, r) !== Cell.Empty || (block !== undefined && !!d.blocks?.some((b, i) => i !== block && Math.abs(b.x - x) < 0.95 && Math.floor(b.y) === r));
  let r = clamp(Math.floor(y), 0, top - 1);
  while (r < top - 1 && solid(r)) r++;
  for (let q = r; q > 0; q--) if (solid(q - 1)) return q;
  return r;
}

export const canAdd = (d: LevelDef, kind: ThingKind) => !isList(kind) || (d[LISTS[kind]]?.length ?? 0) < (kind === 'dog' ? 4 : LIMITS.maxEntities);

/** Puts a new thing near (x, y), or moves the hatch or gate there. A click in a pit fills it with water. */
export function addThing(d: LevelDef, kind: ThingKind, x: number, y: number, block: 'trolley' | 'crate' = 'trolley'): Ref | null {
  if (!canAdd(d, kind)) return null;
  const { w: W, h: H } = sizeOf(d), c = clamp(Math.floor(x), 0, W - 1), r = clamp(Math.floor(y), 0, H - 1), cx = c + 0.5;
  switch (kind) {
    case 'hatch': d.hatch.x = cx; d.hatch.y = r; return { kind, i: 0 };
    case 'gate': d.gate.x = cx; d.gate.y = settle(d, cx, r); return { kind, i: 0 };
    case 'block': return push(d, 'block', { kind: block, x: cx, y: settle(d, cx, r, -1) });
    case 'dog': return push(d, 'dog', { x: cx, y: settle(d, cx, r) });
    case 'door': {
      const y0 = settle(d, cx, r); let h = 1;
      while (h < 3 && y0 + h < H && cellAt(d, c, y0 + h) === Cell.Empty) h++;
      return push(d, 'door', { x: c, y: y0, h });
    }
    case 'wind': { const w = Math.min(6, W), h = Math.min(3, H); return push(d, 'wind', { x: clamp(c - 2, 0, W - w), y: clamp(r - 1, 0, H - h), w, h, v: 1.5, on: 4, off: 4, offset: 0 }); }
    case 'water': return push(d, 'water', pitAt(d, c, r) ?? { x: clamp(c - 1, 0, Math.max(0, W - 4)), w: 4, surface: Math.max(1, r + 1), bottom: Math.max(0, r - 1) });
  }
}
function push(d: LevelDef, kind: ListKind, o: object): Ref {
  const list = ((d as unknown as Record<string, object[]>)[LISTS[kind]] ??= []);
  list.push(o);
  return { kind, i: list.length - 1 };
}
/** The pool that would fit the pit around a cell, a little below its banks, or null in the open. */
function pitAt(d: LevelDef, c: number, r: number) {
  const span = (q: number): [number, number] | null => {
    if (!inside(d, c, q) || cellAt(d, c, q) !== Cell.Empty) return null;
    let a = c, b = c;
    while (a > 0 && cellAt(d, a - 1, q) === Cell.Empty) a--;
    while (b < d.map[0].length - 1 && cellAt(d, b + 1, q) === Cell.Empty) b++;
    return a > 0 && b < d.map[0].length - 1 ? [a, b] : null;
  };
  // Clicking low in a pit with an open bottom still finds the banks above.
  let top = r, low = r, s = span(top);
  while (!s && top < r + 4 && inside(d, c, top + 1) && cellAt(d, c, top + 1) === Cell.Empty) s = span(++top);
  if (!s || cellAt(d, c, r) !== Cell.Empty) return null;
  for (let n = span(top + 1); n && n[0] === s[0] && n[1] === s[1]; n = span(top + 1)) top++;
  while (low > 0 && cellAt(d, c, low - 1) === Cell.Empty) low--;
  return { x: s[0], w: s[1] - s[0] + 1, surface: tidyNum(top + 0.6), bottom: low };
}
/** Makes a region cover a dragged rectangle. */
export function setBox(d: LevelDef, ref: Ref, b: Box) {
  const { w: W, h: H } = sizeOf(d), x = clamp(b.x, 0, W - 0.5), y = clamp(b.y, 0, H - 0.5), w = clamp(b.w, 0.5, W - x), h = clamp(b.h, 0.5, H - y);
  if (ref.kind === 'wind') Object.assign(d.winds![ref.i], { x, y, w, h });
  if (ref.kind === 'water') { Object.assign(d.water![ref.i], { x, w, bottom: y, surface: tidyNum(y + h) }); }
}

/** Moves a thing so that its anchor is at (x, y). Regions are held by their lower left corner. */
export function moveThing(d: LevelDef, ref: Ref, x: number, y: number) {
  const { w: W, h: H } = sizeOf(d); x = tidyNum(x); y = tidyNum(y);
  switch (ref.kind) {
    case 'hatch': d.hatch.x = clamp(x, 0.5, W - 0.5); d.hatch.y = clamp(Math.round(y), 0, H - 1); break;
    case 'gate': d.gate.x = clamp(x, 0.5, W - 0.5); d.gate.y = settle(d, d.gate.x, Math.round(y)); break;
    case 'block': { const o = d.blocks![ref.i]; o.x = clamp(x, 0.5, W - 0.5); o.y = settle(d, o.x, Math.round(y), ref.i); break; }
    case 'dog': { const o = d.dogs![ref.i]; o.x = clamp(x, 0.5, W - 0.5); o.y = settle(d, o.x, Math.round(y)); break; }
    case 'door': { const o = d.doors![ref.i]; o.x = clamp(Math.round(x), 0, W - 1); o.y = clamp(Math.round(y), 0, H - o.h); break; }
    case 'wind': { const o = d.winds![ref.i]; o.x = clamp(x, 0, W - o.w); o.y = clamp(y, 0, H - o.h); break; }
    case 'water': {
      const o = d.water![ref.i], from = boxOf(d, ref).y, dy = tidyNum(clamp(y, 0, H - (o.surface - from)) - from);
      o.x = clamp(x, 0, W - o.w); o.surface = tidyNum(o.surface + dy);
      if (o.bottom !== undefined || dy) o.bottom = tidyNum(from + dy);
      o.rise?.forEach((s) => (s.surface = clamp(tidyNum(s.surface + dy), 0, H)));
    }
  }
}
export function anchorOf(d: LevelDef, ref: Ref): { x: number; y: number } {
  if (ref.kind === 'hatch' || ref.kind === 'gate') { const { x, y } = d[ref.kind]; return { x, y }; }
  if (ref.kind === 'water') { const b = boxOf(d, ref); return { x: b.x, y: b.y }; }
  const { x, y } = d[LISTS[ref.kind]]![ref.i] as { x: number; y: number };
  return { x, y };
}
/** Which edges of a thing can be dragged. */
export const handlesOf = (kind: ThingKind): [number, number][] =>
  kind === 'wind' || kind === 'water' ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] : kind === 'door' ? [[0, 1], [0, -1]] : [];
/** Drags the edge or corner (hx, hy) of a thing to (x, y). */
export function sizeThing(d: LevelDef, ref: Ref, hx: number, hy: number, x: number, y: number) {
  const { w: W, h: H } = sizeOf(d), b = boxOf(d, ref), step = ref.kind === 'door' ? 1 : 0.5, least = step;
  let x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = tidyNum(b.y + b.h);
  if (hx < 0) x0 = clamp(snap(x, step), 0, x1 - least); if (hx > 0) x1 = clamp(snap(x, step), x0 + least, W);
  if (hy < 0) y0 = clamp(snap(y, step), 0, y1 - least); if (hy > 0) y1 = clamp(snap(y, ref.kind === 'water' ? 0.2 : step), y0 + least, H);
  if (ref.kind === 'door') Object.assign(d.doors![ref.i], { y: y0, h: y1 - y0 });
  else if (ref.kind === 'wind') Object.assign(d.winds![ref.i], { x: x0, y: y0, w: tidyNum(x1 - x0), h: tidyNum(y1 - y0) });
  else if (ref.kind === 'water') { const o = d.water![ref.i]; Object.assign(o, { x: x0, w: tidyNum(x1 - x0) }); if (hy > 0) o.surface = y1; if (hy < 0) o.bottom = y0; }
}
export function removeThing(d: LevelDef, ref: Ref) {
  if (!isList(ref.kind)) return;
  const k = LISTS[ref.kind];
  d[k]?.splice(ref.i, 1);
  if (!d[k]?.length) delete d[k];
}
export function copyThing(d: LevelDef, ref: Ref): Ref | null {
  if (!isList(ref.kind) || !canAdd(d, ref.kind)) return null;
  const b = boxOf(d, ref), made = push(d, ref.kind, structuredClone(d[LISTS[ref.kind]]![ref.i])), a = anchorOf(d, made), { w } = sizeOf(d), by = Math.ceil(b.w);
  moveThing(d, made, b.x + b.w + by <= w ? a.x + by : a.x - by, a.y);
  return made;
}

/* -------------------------------------------------------------------- size */

/** Adds (n > 0) or cuts (n < 0) rows or columns on one side. Everything stays where it was in the picture. Returns how many were really added or cut. */
export function resize(d: LevelDef, side: Side, n: number): number {
  const { w: W, h: H } = sizeOf(d), wide = side === 'left' || side === 'right';
  n = wide ? clamp(W + n, LIMITS.minW, LIMITS.maxW) - W : clamp(H + n, LIMITS.minH, LIMITS.maxH) - H;
  if (!n) return 0;
  const blank = '.'.repeat(Math.max(0, n)), row = '.'.repeat(W), rows = Array<string>(Math.max(0, n)).fill(row);
  if (side === 'left') d.map = d.map.map((r) => blank + r.slice(Math.max(0, -n)));
  if (side === 'right') d.map = d.map.map((r) => r.slice(0, W + Math.min(0, n)) + blank);
  if (side === 'top') d.map = [...rows, ...d.map.slice(Math.max(0, -n))];
  if (side === 'bottom') d.map = [...d.map.slice(0, H + Math.min(0, n)), ...rows];
  shift(d, side === 'left' ? n : 0, side === 'bottom' ? n : 0);
  return n;
}
/** Moves everything that is not a tile, then trims what no longer fits. */
function shift(d: LevelDef, dx: number, dy: number) {
  const { w: W, h: H } = sizeOf(d), within = (o: { x: number; y: number }) => o.x >= 0 && o.x <= W && o.y >= 0 && o.y < H;
  const move = <T extends { x: number; y: number }>(o: T): T => { o.x = tidyNum(o.x + dx); o.y = tidyNum(o.y + dy); return o; };
  for (const o of [d.hatch, d.gate]) { move(o); o.x = clamp(o.x, 0.5, W - 0.5); o.y = clamp(o.y, 0, H - 1); }
  d.blocks = d.blocks?.map(move).filter((o) => within(o) && o.x >= 0.5 && o.x <= W - 0.5);
  d.dogs = d.dogs?.map(move).filter(within);
  d.doors = d.doors?.map(move).filter((o) => within(o) && o.x < W);
  d.doors?.forEach((o) => (o.h = Math.min(o.h, H - o.y)));
  const clip = (lo: number, len: number, max: number): [number, number] => { const a = clamp(lo, 0, max), b = clamp(lo + len, 0, max); return [tidyNum(a), tidyNum(b - a)]; };
  d.winds = d.winds?.map(move).filter((o) => { [o.x, o.w] = clip(o.x, o.w, W); [o.y, o.h] = clip(o.y, o.h, H); return o.w >= 0.5 && o.h >= 0.5; });
  d.water = d.water?.filter((o) => {
    [o.x, o.w] = clip(o.x + dx, o.w, W);
    const low = o.bottom === undefined ? 0 : clamp(o.bottom + dy, 0, H), gone = o.surface + dy <= 0 || low >= H;
    if (o.bottom !== undefined) o.bottom = tidyNum(low);
    o.surface = clamp(tidyNum(o.surface + dy), 0, H); o.rise?.forEach((s) => (s.surface = clamp(tidyNum(s.surface + dy), 0, H)));
    return o.w >= 0.5 && !gone;
  });
  for (const k of Object.values(LISTS)) if (!d[k]?.length) delete d[k];
  d.tips?.forEach((t) => {
    if (t.x !== undefined) t.x = clamp(t.x + dx, 0, W); if (t.y !== undefined) t.y = clamp(t.y + dy, 0, H);
    for (const k of ['when', 'until'] as const) if (t[k]) t[k] = t[k]!.replace(/\b([xy])(>=|<=)(-?\d+(?:\.\d+)?)/g, (_, a: string, op: string, v: string) => a + op + tidyNum(Number(v) + (a === 'x' ? dx : dy)));
  });
}

/* -------------------------------------------------------------- bags, steps */

/** Puts a new list of bags in place. `from[i]` is where bag i used to be, or -1. Tips follow their bags, and as many may miss the flight as before. */
function setBags(d: LevelDef, bags: BagSpec[], from: number[]) {
  const spare = d.bags.length - d.need;
  d.bags = bags; d.need = clamp(bags.length - spare, 1, Math.max(1, bags.length));
  const now = (n: number) => from.indexOf(n - 1) + 1;
  d.tips = d.tips?.filter((t: TipDef) => {
    if (typeof t.bag === 'number' && !(t.bag = now(t.bag))) return false;
    for (const k of ['when', 'until'] as const) {
      if (t[k] === undefined) continue;
      const parts = t[k]!.split(/ and /).map((c) => { const m = /^\s*(\d+) (.*)$/.exec(c), n = m && now(Number(m[1])); return m ? n && `${n} ${m[2]}` : c; });
      if (parts.some((c) => !c)) return false;
      t[k] = parts.join(' and ');
    }
    return true;
  });
  if (!d.tips?.length) delete d.tips;
}
export function addBag(d: LevelDef, spec?: BagSpec) {
  const n = d.bags.length; if (n >= LIMITS.maxBags) return;
  setBags(d, [...d.bags, spec ?? { kind: d.bags.at(-1)?.kind ?? 'regular', colour: BAG_COLOURS[n % BAG_COLOURS.length] }], [...d.bags.map((_, i) => i), -1]);
}
export function removeBag(d: LevelDef, i: number) { setBags(d, d.bags.filter((_, j) => j !== i), d.bags.map((_, j) => j).filter((j) => j !== i)); }
export function moveBag(d: LevelDef, i: number, to: number) {
  if (to < 0 || to >= d.bags.length) return;
  const order = d.bags.map((_, j) => j); order.splice(to, 0, ...order.splice(i, 1));
  setBags(d, order.map((j) => d.bags[j]), order);
}
export function setShelf(d: LevelDef, k: ItemKind, n: number) { if (n > 0) d.shelf[k] = clamp(Math.round(n), 0, LIMITS.maxItems); else delete d.shelf[k]; }

/** Puts timeline steps in order and nudges apart any two at the same moment. */
export function sortSteps<T extends { t: number }>(steps: T[]): T[] {
  steps.sort((a, b) => a.t - b.t);
  let last = -0.5; for (const s of steps) { s.t = tidyNum(Math.max(clamp(s.t, 0, 900), last + 0.5)); last = s.t; }
  for (let i = steps.length - 1, most = 900; i >= 0; i--, most -= 0.5) steps[i].t = Math.min(steps[i].t, most);
  return steps;
}
export const MAX_STEPS = 60;

/* ---------------------------------------------------------------- problems */

export type Panel = 'thing' | 'bags' | 'shelf' | 'level';
export interface Problem { text: string; stops: boolean; ref?: Ref; panel?: Panel }

const PLAIN: [RegExp, string, Partial<Problem>][] = [
  [/^"name" must/, 'Give your level a name.', { panel: 'level' }], [/^"name" is too/, 'The name is too long.', { panel: 'level' }],
  [/^The gate is inside/, 'The gate is stuck in a wall. Drag it out.', { ref: { kind: 'gate', i: 0 } }],
  [/^The gate needs/, 'The gate has no floor to stand on.', { ref: { kind: 'gate', i: 0 } }],
  [/^The hatch is inside/, 'The hatch is stuck in a wall. Drag it out.', { ref: { kind: 'hatch', i: 0 } }],
  [/^A level needs at least one bag/, 'Add at least one bag.', { panel: 'bags' }],
];
/** Everything wrong with a draft in plain words. `stops` marks what must be fixed first; the rest is advice. */
export function problems(d: LevelDef): Problem[] {
  const out: Problem[] = [], { w: W, h: H } = sizeOf(d);
  const say = (text: string, more: Partial<Problem> = {}) => { if (!out.some((p) => p.text === text)) out.push({ text, stops: false, ...more }); };
  for (const e of parseLevel(d).errors) {
    if (e.startsWith('A dog needs')) continue;
    const p = PLAIN.find(([re]) => re.test(e));
    say(p ? p[1] : e, { stops: true, ...p?.[2] });
  }
  d.dogs?.forEach((o, i) => { if (o.y < 1 || cellAt(d, Math.floor(o.x), Math.floor(o.y) - 1) === Cell.Empty) say('A dog has no floor to sleep on.', { stops: true, ref: { kind: 'dog', i } }); });
  d.blocks?.forEach((b, i) => { if (cellAt(d, Math.floor(b.x), Math.floor(b.y)) !== Cell.Empty) say(`A ${b.kind} is stuck in a wall.`, { ref: { kind: 'block', i } }); });
  const hc = Math.floor(d.hatch.x), hr = Math.floor(d.hatch.y);
  if (hc >= 0 && hc < W && hr >= 0 && hr < H && !d.map.some((_, q) => q < hr && cellAt(d, hc, q) !== Cell.Empty)) say('There is no floor under the hatch.', { ref: { kind: 'hatch', i: 0 } });
  if (Math.abs(d.hatch.x - d.gate.x) < 2 && d.hatch.y === d.gate.y) say('The hatch and the gate are on top of each other.', { ref: { kind: 'gate', i: 0 } });
  if (d.bags.length && !ITEM_KINDS.some((k) => d.shelf[k])) say('The shelf is empty, so there is nothing to pack.', { panel: 'shelf' });
  if (d.banks?.some((b) => b.t >= d.time)) say('The plane banks after the flight has left.', { panel: 'level' });
  return out;
}
export const ready = (d: LevelDef) => parseLevel(d).level !== null;

/* ------------------------------------------------------- names, ids, files */

export function freshId(taken: Iterable<string>, random = Math.random): string {
  const used = new Set(taken);
  for (;;) { const id = `my-${Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0')}`; if (!used.has(id)) return id; }
}
/** "Name", then "Name 2", "Name 3"... */
export function freshName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  const base = name.replace(/ \d+$/, '').slice(0, 55);
  for (let i = 2; ; i++) if (!taken.includes(`${base} ${i}`)) return `${base} ${i}`;
}
/** A copy to edit. Teaching callouts, written answers and credit belong to the original. */
export function copyLevel(src: LevelDef, id: string, name: string, own: boolean): LevelDef {
  const d = structuredClone(src); d.id = id; d.name = name;
  if (!own) { delete d.rescue; delete d.solutions; delete d.tips; delete d.author; }
  return d;
}
export const fileName = (d: LevelDef) => `${d.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'level'}.json`;
/** The text of a level file, or null while it is broken. */
export function exportText(d: LevelDef): string | null { const { level } = parseLevel(d); return level && JSON.stringify(level, null, 1); }

/** Reads a level someone was given. An id that is already used gets replaced, so nothing is overwritten. */
export function takeIn(text: string, taken: string[]): { level: LevelDef; errors: [] } | { level: null; errors: string[] } {
  if (!text.trim()) return { level: null, errors: ['There is nothing here to import.'] };
  const p = importLevel(text.replace(/^\uFEFF/, ''));
  if (p.level && taken.includes(p.level.id)) p.level.id = freshId(taken);
  // Missing pieces mean it is some other kind of file, which is clearer than naming the pieces.
  if (!p.level && p.errors.some((e) => /^"(map|hatch|gate|shelf)" (must|is missing)/.test(e))) return { level: null, errors: ['This is not a level, or part of it is missing.'] };
  return p;
}

/** Reads a saved draft, which may be unfinished, and mends anything that could not even be drawn. Null if there is no level in it. */
export function readDraft(raw: unknown): LevelDef | null {
  const p = parseLevel(raw); if (p.level) return p.level;
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObj(raw) || !Array.isArray(raw.map) || !raw.map.length || raw.map.some((r) => typeof r !== 'string')) return null;
  const width = clamp(Math.max(...(raw.map as string[]).slice(0, LIMITS.maxH).map((r) => r.length)), LIMITS.minW, LIMITS.maxW);
  const map = (raw.map as string[]).slice(0, LIMITS.maxH).map((r) => [...r.slice(0, width).padEnd(width, '.')].map((c) => (c !== ' ' && Object.hasOwn(CELL_CHARS, c) ? c : '.')).join(''));
  while (map.length < LIMITS.minH) map.unshift('.'.repeat(width));
  const W = width, H = map.length;
  const num = (o: Record<string, unknown>, k: string, lo: number, hi: number, or: number) => { const v = o[k]; return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or; };
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : ''), obj = (v: unknown) => (isObj(v) ? v : {});
  const list = (k: string, max: number = LIMITS.maxEntities) => (Array.isArray(raw[k]) ? (raw[k] as unknown[]).filter(isObj).slice(0, max) : []);
  const steps = <K extends string>(v: unknown, key: K, lo: number, hi: number) => sortSteps((Array.isArray(v) ? v.filter(isObj) : []).slice(0, MAX_STEPS).map((s) => ({ t: num(s, 't', 0, 900, 0), [key]: num(s, key, lo, hi, 0) }) as { t: number } & Record<K, number>));
  const hatch = obj(raw.hatch), gate = obj(raw.gate), shelf = obj(raw.shelf), id = text(raw.id, 40);
  const bags = list('bags', LIMITS.maxBags).map((b): BagSpec => ({ kind: BAG_KINDS.find((k) => k === b.kind) ?? 'regular', ...(BAG_COLOURS.find((k) => k === b.colour) ? { colour: b.colour as BagSpec['colour'] } : {}) }));
  const d: LevelDef = {
    format: 1, id: /^[a-z0-9-]+$/.test(id) ? id : freshId([]), name: text(raw.name, 60), area: AREAS.find((a) => a === raw.area) ?? 'checkin', map,
    hatch: { x: num(hatch, 'x', 0, W, 1.5), y: num(hatch, 'y', 0, H, 1), dir: hatch.dir === -1 ? -1 : 1, interval: num(hatch, 'interval', 0.25, 30, 2) },
    gate: { x: num(gate, 'x', 0, W, W - 1.5), y: num(gate, 'y', 0, H, 1) },
    bags, need: Math.round(num(raw, 'need', 1, Math.max(1, bags.length), 1)), time: num(raw, 'time', 10, 900, 60), shelf: {},
    water: list('water').map((o) => ({ x: num(o, 'x', 0, W, 0), w: num(o, 'w', 0.5, W, 4), surface: num(o, 'surface', 0, H, 1), ...(o.bottom !== undefined ? { bottom: num(o, 'bottom', 0, H, 0) } : {}), ...(o.current !== undefined ? { current: num(o, 'current', -3, 3, 0) } : {}), ...(Array.isArray(o.rise) ? { rise: steps(o.rise, 'surface', 0, H) } : {}) })),
    blocks: list('blocks').map((o) => ({ kind: o.kind === 'crate' ? 'crate' : 'trolley', x: num(o, 'x', 0.5, W - 0.5, 0.5), y: num(o, 'y', 0, H, 0) })),
    doors: list('doors').map((o) => ({ x: Math.round(num(o, 'x', 0, W - 1, 0)), y: Math.round(num(o, 'y', 0, H, 0)), h: Math.round(num(o, 'h', 1, H, 2)) })),
    dogs: list('dogs', 4).map((o) => ({ x: num(o, 'x', 0, W, 0), y: num(o, 'y', 0, H, 0) })),
    winds: list('winds').map((o) => ({ x: num(o, 'x', 0, W, 0), y: num(o, 'y', 0, H, 0), w: num(o, 'w', 0.5, W, 4), h: num(o, 'h', 0.5, H, 3), v: num(o, 'v', -4, 4, 1), on: num(o, 'on', 0.5, 900, 4), off: num(o, 'off', 0, 900, 4), offset: num(o, 'offset', 0, 900, 0) })),
    banks: steps(raw.banks, 'v', -1, 1),
  };
  for (const k of ITEM_KINDS) setShelf(d, k, num(shelf, k, 0, LIMITS.maxItems, 0));
  for (const k of ['water', 'blocks', 'doors', 'dogs', 'winds', 'banks'] as const) if (!d[k]!.length) delete d[k];
  const hints = Array.isArray(raw.hints) ? raw.hints.slice(0, 3).map((s) => text(s, LIMITS.maxText)) : [];
  if (hints.length) d.hints = hints;
  // Tips and answers are judged by the usual reader, in a plain level of the same size that has nothing else wrong with it.
  const judge = (part: object) => parseLevel({ format: 1, id: 'x', name: 'x', area: d.area, map: [...Array<string>(H - 1).fill('.'.repeat(W)), '#'.repeat(W)], hatch: { x: 1, y: 1, dir: 1, interval: 1 }, gate: { x: 5, y: 1 }, bags: bags.length ? bags : [{ kind: 'regular' }], need: 1, time: 60, shelf: {}, ...part }).level;
  const tips = list('tips', 12).flatMap((t) => judge({ tips: [t] })?.tips ?? []); if (tips.length) d.tips = tips;
  const solutions = raw.solutions === undefined ? undefined : judge({ solutions: raw.solutions })?.solutions; if (solutions) d.solutions = solutions;
  if (raw.rescue === true) d.rescue = true;
  const author = text(raw.author, 60); if (author) d.author = author;
  return d;
}
