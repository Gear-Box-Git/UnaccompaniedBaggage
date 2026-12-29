/**
 * The game's rules. Deterministic: integers only, fixed ticks, no clock and no randomness.
 * The same level and the same orders at the same ticks always give the same result.
 * Rules are general: no level, item pairing or bag has its own special case.
 */
import {
  BAG_COLOURS, ITEM_KINDS, SUB, TPS,
  type Bag, type Block, type Command, type Dir, type Dog, type ItemKind, type LadderShape, type LostReason, type SimEvent, type SimEventType, type SimState,
} from './types';
import { BAG, T } from './tuning';
import { Cell, type Level } from './level';

export const NEAR = 20;
const sgn = (n: number): Dir => (n < 0 ? -1 : 1);
const col = (x: number) => Math.floor(x / SUB);

export const has = (b: Bag, k: ItemKind) => b.items.includes(k);
/** Is this item out of its bag and working? */
export const active = (b: Bag, k: ItemKind) => b.open && b.items.includes(k);
export const inPlay = (b: Bag) => b.phase !== 'queue' && b.phase !== 'chute' && b.phase !== 'carried' && b.phase !== 'home' && b.phase !== 'lost';
export const floats = (b: Bag) => b.open && (b.items.includes('balloons') || b.items.includes('umbrella'));
export const slotsFree = (b: Bag) => BAG[b.kind].slots - b.items.length;

/* -------------------------------------------------------------------- state */

export function createState(L: Level): SimState {
  const shelf = Object.fromEntries(ITEM_KINDS.map((k) => [k, L.def.shelf[k] ?? 0])) as Record<ItemKind, number>;
  return {
    tick: 0,
    bags: L.def.bags.map((s, id): Bag => ({
      id, kind: s.kind, colour: s.colour ?? BAG_COLOURS[id % BAG_COLOURS.length], phase: 'queue',
      x: L.hatch.x, y: L.hatch.y, vy: 0, dir: L.hatch.dir, items: [], open: false, openDir: L.hatch.dir, openFor: 0,
      peak: L.hatch.y, frozen: 0, ladder: null, thrown: null, host: -1, climb: 0, on: -1, timer: 0, slide: L.hatch.x, lost: null, doneAt: 0,
    })),
    blocks: (L.def.blocks ?? []).map((b): Block => ({ kind: b.kind, x: Math.round(b.x * SUB), y: Math.round(b.y * SUB), vy: 0 })),
    doors: (L.def.doors ?? []).map(() => false),
    dogs: (L.def.dogs ?? []).map((d): Dog => ({ x: Math.round(d.x * SUB), y: Math.round(d.y * SUB), home: Math.round(d.x * SUB), phase: 'sleep', target: -1, dir: -1 })),
    shelf, over: null,
  };
}

export function cloneState(s: SimState): SimState {
  return {
    tick: s.tick,
    bags: s.bags.map((b) => ({ ...b, items: b.items.slice() })),
    blocks: s.blocks.map((b) => ({ ...b })), doors: s.doors.slice(), dogs: s.dogs.map((d) => ({ ...d })),
    shelf: { ...s.shelf }, over: s.over,
  };
}

export const homeCount = (s: SimState) => s.bags.reduce((n, b) => n + (b.phase === 'home' ? 1 : 0), 0);
export const lostCount = (s: SimState) => s.bags.reduce((n, b) => n + (b.phase === 'lost' ? 1 : 0), 0);

/* ------------------------------------------------- the world as functions of time */

function along<K extends string>(steps: ({ t: number } & Record<K, number>)[], key: K, start: number, tick: number, ramp: number | null): number {
  let v = start, tPrev = 0;
  for (const s of steps) {
    const t = Math.round(s.t * TPS), to = Math.round(s[key] * SUB);
    if (ramp !== null) {
      if (tick < t) break;
      v = tick >= t + ramp ? to : v + Math.trunc(((to - v) * (tick - t)) / ramp);
    } else {
      if (tick < t) return v + Math.trunc(((to - v) * (tick - tPrev)) / (t - tPrev));
      v = to; tPrev = t;
    }
  }
  return v;
}
/** How far the plane is banked: -1000 (left side low) to 1000 (right side low). */
export const bankAt = (L: Level, tick: number) => (L.def.banks ? along(L.def.banks, 'v', 0, tick, T.bankRamp) : 0);
export function surfaceAt(L: Level, i: number, tick: number): number {
  const w = L.def.water![i];
  return w.rise ? along(w.rise, 'surface', Math.round(w.surface * SUB), tick, null) : Math.round(w.surface * SUB);
}
export function windOn(L: Level, i: number, tick: number): boolean {
  const w = L.def.winds![i], on = Math.round(w.on * TPS), cycle = on + Math.round(w.off * TPS), t = tick - Math.round((w.offset ?? 0) * TPS);
  return t >= 0 && t % cycle < on;
}

/* ------------------------------------------------------------------- geometry */

function solidCell(L: Level, S: SimState, c: number, r: number, little: boolean): boolean {
  if (c < 0 || c >= L.w) return true;
  if (r < 0 || r >= L.h) return false;
  const cell = L.cells[r * L.w + c];
  if (cell !== Cell.Empty) return !(little && cell === Cell.Vent);
  const doors = L.def.doors;
  if (doors) for (let i = 0; i < doors.length; i++) if (!S.doors[i] && doors[i].x === c && r >= doors[i].y && r < doors[i].y + doors[i].h) return true;
  return false;
}
function columnBlocked(L: Level, S: SimState, c: number, y0: number, y1: number, little: boolean) {
  for (let r = col(y0); r <= col(y1); r++) if (solidCell(L, S, c, r, little)) return true;
  return false;
}

interface Ground { y: number; block: number; cell: Cell; belt: number }
/** Highest thing to stand on at x with its top between lo and hi. */
export function groundAt(L: Level, S: SimState, x: number, hi: number, lo: number, little = false, skipBlock = -1): Ground | null {
  let best: Ground | null = null;
  const c = col(x);
  if (c >= 0 && c < L.w) for (let r = col(hi) - 1; (r + 1) * SUB >= lo && r >= 0; r--) {
    if (solidCell(L, S, c, r, little) && !solidCell(L, S, c, r + 1, little)) {
      best = { y: (r + 1) * SUB, block: -1, cell: L.cells[r * L.w + c], belt: L.belt[r * L.w + c] };
      break;
    }
  }
  for (let i = 0; i < S.blocks.length; i++) {
    const b = S.blocks[i], top = b.y + SUB;
    if (i !== skipBlock && Math.abs(x - b.x) <= 500 && top <= hi && top >= lo && (!best || top > best.y)) best = { y: top, block: i, cell: Cell.Solid, belt: 0 };
  }
  for (let i = 0; i < S.bags.length; i++) {
    const b = S.bags[i], l = b.ladder;
    if (l && l.mode === 'bridge' && b.open && x >= l.x0 && x <= l.x1 && l.y <= hi && l.y >= lo && (!best || l.y > best.y)) best = { y: l.y, block: -1, cell: Cell.Solid, belt: 0 };
  }
  return best;
}

/** Moves b sideways by v, stopping at walls and blocks. Returns true if something was in the way. */
function moveX(L: Level, S: SimState, b: Bag, v: number): boolean {
  if (v === 0) return false;
  const s = sgn(v), { half, height } = BAG[b.kind], little = b.kind === 'little', y0 = b.y + 50, y1 = b.y + height - 50;
  let nx = b.x + v, hit = false;
  const stop = (edge: number) => {
    const limit = edge - s * half;
    nx = s > 0 ? Math.min(nx, Math.max(b.x, limit)) : Math.max(nx, Math.min(b.x, limit));
    hit = true;
  };
  const lead = nx + s * half, c = s > 0 ? Math.ceil(lead / SUB) - 1 : col(lead);
  if (columnBlocked(L, S, c, y0, y1, little)) stop(s > 0 ? c * SUB : (c + 1) * SUB);
  for (const k of S.blocks) {
    if (k.y >= y1 || k.y + SUB <= y0) continue;
    const face = k.x - s * 500;
    if ((face - b.x) * s >= 0 && (nx + s * half - face) * s > 0) stop(face);
  }
  b.x = nx;
  return hit;
}

/** Works out what a ladder flicked towards e does from where its owner stands. */
export function ladderFrom(L: Level, S: SimState, x: number, y: number, e: Dir): LadderShape {
  const flop: LadderShape = { mode: 'flop', dir: e };
  const floor = (c: number) => solidCell(L, S, c, col(y) - 1, false) && !solidCell(L, S, c, col(y), false);
  const wall = (c: number) => solidCell(L, S, c, col(y), false);
  if (y % SUB !== 0) return flop;
  const c0 = col(x);
  for (let i = 0; i <= 2; i++) {
    const c = c0 + e * i;
    // Distance from the owner's middle to the near edge of cell c.
    const near = i === 0 ? 0 : e > 0 ? c * SUB - x : x - (c + 1) * SUB;
    if (near > T.ladderReach) break;
    const face = e > 0 ? c * SUB : (c + 1) * SUB;
    if (i > 0 && wall(c)) {
      // Climb: up a wall to a floor no more than four units up.
      if (c < 0 || c >= L.w) return flop;
      const foot = c - e;
      for (let h = 1; h <= T.ladderSpan / SUB; h++) {
        const r = col(y) + h;
        if (solidCell(L, S, foot, r, false) || solidCell(L, S, foot, r - 1, false)) return flop;
        if (!solidCell(L, S, c, r, false)) return r < L.h + 1 ? { mode: 'climb', d: e, xf: face - e * 500, yb: y, yt: y + h * SUB } : flop;
      }
      return flop;
    }
    if (i > 0 && !floor(c)) {
      // Bridge: across a gap to floor at the same height.
      for (let g = 1; g <= T.ladderSpan / SUB; g++) {
        const far = c + e * g;
        if (wall(far) || wall(c + e * (g - 1))) break;
        if (floor(far)) {
          const farEdge = e > 0 ? far * SUB : (far + 1) * SUB;
          return { mode: 'bridge', x0: Math.min(face, farEdge) - NEAR, x1: Math.max(face, farEdge) + NEAR, y, dir: e };
        }
      }
      // Descend: down over the edge to floor no more than four units below.
      for (let h = 1; h <= T.ladderSpan / SUB; h++) {
        const r = col(y) - h;
        if (solidCell(L, S, c, r - 1, false)) return solidCell(L, S, c, r, false) ? flop : { mode: 'climb', d: -e as Dir, xf: face + e * 500, yb: r * SUB, yt: y };
      }
      return flop;
    }
  }
  return flop;
}
export const climbLength = (l: LadderShape) => (l.mode === 'climb' ? l.yt - l.yb + 700 : 0);
function climbPos(l: LadderShape & { mode: 'climb' }, p: number): [number, number] {
  const h = l.yt - l.yb;
  return p <= h ? [l.xf, l.yb + p] : [l.xf + l.d * (p - h), l.yt];
}

/** Side of a duck that is against a bank: where a bag stepping off would stand, or null. */
export function dock(L: Level, S: SimState, o: Bag, side: Dir): { x: number; y: number } | null {
  const probe = o.x + side * (T.duckHalf + T.duckDock), c = col(probe);
  if (c === col(o.x)) return null;
  const g = groundAt(L, S, probe, o.y + T.stepUp, o.y - T.stepUp);
  if (!g || g.block >= 0) return null;
  return { x: (side > 0 ? c * SUB : (c + 1) * SUB) + side * 150, y: g.y };
}
export const riderOf = (S: SimState, o: Bag) => S.bags.find((b) => b.phase === 'ride' && b.host === o.id);
function duckRoom(S: SimState, o: Bag, b: Bag) {
  return o.phase === 'float' && active(o, 'duck') && !BAG[o.kind].heavy && !BAG[b.kind].heavy && !riderOf(S, o);
}
/** The water at x that somebody at height y could touch: raised tanks can be walked under. */
function waterAt(L: Level, S: SimState, x: number, y = Infinity): { surface: number; current: number; i: number } | null {
  const ws = L.def.water;
  if (ws) for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (x >= w.x * SUB && x <= (w.x + w.w) * SUB && (w.bottom === undefined || y >= w.bottom * SUB)) return { surface: surfaceAt(L, i, S.tick), current: Math.round(((w.current ?? 0) * SUB) / TPS), i };
  }
  return null;
}

/** Is this floor too deep in water to walk on, or going to be before anybody could walk away? Ducks keep a friend aboard there. */
function flooding(L: Level, S: SimState, at: { x: number; y: number }) {
  const w = waterAt(L, S, at.x, at.y);
  return w !== null && Math.max(w.surface, surfaceAt(L, w.i, S.tick + T.duckLook)) >= at.y + T.drownDepth;
}

/** Is there a clear line along the row at height y between two x positions? */
function clearRow(L: Level, S: SimState, xa: number, xb: number, y: number, little = false) {
  const a = col(Math.min(xa, xb)), z = col(Math.max(xa, xb)), r = col(y);
  for (let c = a; c <= z; c++) if (solidCell(L, S, c, r, little)) return false;
  return true;
}
/** Sideways push on a floating thing. All winds and fans add up. */
export function windAt(L: Level, S: SimState, x: number, y: number, self = -1, self2 = -1): number {
  let v = 0;
  const ws = L.def.winds, cy = y + 500;
  if (ws) for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (x >= w.x * SUB && x <= (w.x + w.w) * SUB && cy >= w.y * SUB && cy <= (w.y + w.h) * SUB && windOn(L, i, S.tick)) v += Math.round((w.v * SUB) / TPS);
  }
  for (const f of S.bags) {
    if (f.id === self || f.id === self2 || !inPlay(f) || !active(f, 'fan')) continue;
    const d = (x - f.x) * f.openDir;
    if (d > 0 && d <= T.fanRange && cy >= f.y - T.fanBelow && cy <= f.y + T.fanAbove && clearRow(L, S, f.x, x, cy)) v += f.openDir * T.fanPush;
  }
  return v;
}
/** Pull of all open magnets on something metal at (x, y). */
function magnetPull(S: SimState, x: number, y: number, strength: number, hold: number, self = -1): { v: number; held: boolean } {
  let v = 0, held = false;
  for (const m of S.bags) {
    if (m.id === self || !inPlay(m) || !active(m, 'magnet')) continue;
    const d = (x - m.x) * m.openDir;
    if (d < 0 || d > T.magnetRange || Math.abs(y - m.y) > T.magnetHigh) continue;
    if (d <= hold) held = true; else v -= m.openDir * Math.min(strength, d - hold);
  }
  return { v, held };
}

/* ------------------------------------------------------------------ changes */

class World {
  /** Bags that are open now. A tick never opens a bag, so this is safe to keep for its length (some may close). */
  private readonly out: Bag[] = [];
  constructor(readonly L: Level, readonly S: SimState, readonly events: SimEvent[]) {
    for (const b of S.bags) if (b.open) this.out.push(b);
  }

  emit(type: SimEventType, b: Bag | null, extra?: Partial<SimEvent>) {
    this.events.push({ type, tick: this.S.tick, bag: b ? b.id : -1, x: b ? b.x : 0, y: b ? b.y : 0, ...extra });
  }
  lose(b: Bag, reason: LostReason) {
    b.phase = 'lost'; b.lost = reason; b.doneAt = this.S.tick; b.open = false; b.openFor = 0; b.ladder = null; b.thrown = null; b.host = -1;
    if (reason !== 'flight') this.emit(reason === 'water' ? 'splash' : 'thump', b);
  }
  shut(b: Bag) { b.open = false; b.openFor = 0; b.ladder = null; b.timer = 0; }
  fall(b: Bag, slide = b.x) {
    b.phase = 'air'; b.vy = 0; b.peak = b.y; b.slide = slide; b.on = -1; b.host = -1; b.thrown = null;
    // A ladder cannot stay up without its owner's feet on the ground.
    b.ladder = null;
  }
  ashore(b: Bag, side: Dir, at: { x: number; y: number }) {
    b.phase = 'walk'; b.x = at.x; b.y = at.y; b.vy = 0; b.peak = at.y; b.dir = side; b.host = -1; b.on = -1;
    this.emit('ashore', b);
  }
  throwBag(b: Bag, x0: number, y0: number, dir: Dir) {
    const heavy = BAG[b.kind].heavy;
    b.phase = 'air'; b.host = -1; b.on = -1; b.x = x0; b.y = y0; b.vy = 0; b.peak = y0; b.dir = dir;
    b.thrown = { x0, y0, dx: dir * (heavy ? T.springHeavyAlong : T.springAlong), up: heavy ? T.springHeavyUp : T.springUp, ticks: heavy ? T.springHeavyTicks : T.springTicks, t0: this.S.tick };
    this.emit('throw', b);
  }
  land(b: Bag, y: number, block: number) {
    const drop = b.peak - y;
    b.y = y; b.vy = 0; b.thrown = null;
    if (drop > T.safeFall + NEAR) { this.lose(b, 'fall'); return; }
    b.phase = 'walk'; b.peak = y; b.on = block;
    this.emit('land', b, { value: drop });
    if (active(b, 'ladder')) b.ladder = ladderFrom(this.L, this.S, b.x, b.y, b.openDir);
  }

  /* ---- orders ---- */
  pack(b: Bag, item: ItemKind): boolean {
    if (this.S.shelf[item] < 1 || slotsFree(b) < 1 || !inPlay(b)) return false;
    this.S.shelf[item]--; b.items.push(item);
    this.emit('pack', b, { item });
    if (b.open) this.open(b, b.openDir);
    return true;
  }
  open(b: Bag, dir: Dir): boolean {
    if (!inPlay(b) || b.items.length === 0) return false;
    const { S, L } = this;
    const was = b.ladder;
    b.open = true; b.openDir = dir; b.openFor = 0; b.ladder = null;
    this.emit('open', b, { value: dir });
    if (b.phase === 'climb') this.fall(b);
    if (has(b, 'balloons') && b.phase !== 'air') this.fall(b);
    // Stepping off a ledge, he still drifts clear of it.
    if (floats(b) && b.phase === 'air') { if (b.thrown) b.slide = b.x; b.thrown = null; b.vy = 0; b.peak = b.y; }
    if (has(b, 'ladder') && b.phase === 'walk') b.ladder = ladderFrom(L, S, b.x, b.y, dir);
    // Swinging a ladder round drops whoever is on it, just like putting it away.
    if (was?.mode === 'climb' && JSON.stringify(was) !== JSON.stringify(b.ladder)) for (const o of S.bags) if (o.phase === 'climb' && o.host === b.id) this.fall(o);
    if (has(b, 'duck')) {
      if (b.phase === 'walk') this.launch(b, dir);
      else if (b.phase === 'float') b.timer = !riderOf(S, b) && (dock(L, S, b, 1) || dock(L, S, b, -1)) ? DWELL : 0;
    }
    if (has(b, 'clock')) this.ring(b);
    return true;
  }
  /** A duck opened within reach of water hops in. */
  launch(b: Bag, dir: Dir) {
    const { L, S } = this;
    for (let d = SUB / 2; d <= T.duckHop; d += 100) {
      const x = b.x + dir * d;
      if (groundAt(L, S, x, b.y + NEAR, b.y - NEAR) || columnBlocked(L, S, col(x), b.y + 50, b.y + 500, false)) continue;
      const w = waterAt(L, S, x, b.y);
      if (!w || w.surface > b.y + T.stepUp || w.surface < b.y - 3 * SUB || groundAt(L, S, x, b.y, w.surface)) return;
      const edge = dir > 0 ? col(x) * SUB : (col(x) + 1) * SUB;
      const dx = edge + dir * (T.duckHalf + NEAR) - b.x;
      b.phase = 'air'; b.peak = b.y; b.on = -1; b.vy = 0;
      b.thrown = { x0: b.x, y0: b.y, dx, up: 600, ticks: 24, t0: S.tick };
      this.emit('throw', b, { value: 1 });
      return;
    }
  }
  ring(b: Bag) {
    this.emit('ring', b);
    const { S } = this;
    for (const o of S.bags) {
      if (o === b || o.open || !inPlay(o)) continue;
      if ((o.x - b.x) ** 2 + (o.y - b.y) ** 2 <= T.clockRadius ** 2) { o.frozen = T.clockTicks; this.emit('freeze', o); }
    }
    S.dogs.forEach((d) => {
      if (d.phase !== 'sleep' || (d.x - b.x) ** 2 + (d.y - b.y) ** 2 > T.dogHears ** 2) return;
      d.phase = 'run'; d.target = this.dogPick(d);
      this.emit('dogwake', null, { x: d.x, y: d.y });
      if (d.target < 0) d.phase = 'back';
    });
  }
  close(b: Bag): boolean {
    if (!b.open || !inPlay(b)) return false;
    const duck = b.phase === 'float', floated = floats(b);
    this.shut(b);
    this.emit('close', b);
    if (duck) {
      const { L, S } = this, first = b.openDir, side = dock(L, S, b, first) ? first : (-first as Dir), at = dock(L, S, b, side), rider = riderOf(S, b);
      if (at) { this.ashore(b, side, at); if (rider) this.ashore(rider, side, at); } else { this.fall(b); if (rider) this.fall(rider); }
    } else if (b.phase === 'air' && floated) { b.vy = 0; b.peak = b.y; b.slide = b.x; }
    return true;
  }

  /* ---- one tick ---- */
  step() {
    const { L, S, events } = this;
    S.tick++;
    const bank = bankAt(L, S.tick);
    if (bankAt(L, S.tick - 1) === bankAt(L, S.tick - 2) && bank !== bankAt(L, S.tick - 1)) this.emit('bank', null, { value: bank - bankAt(L, S.tick - 1) });
    L.def.winds?.forEach((w, i) => { if (windOn(L, i, S.tick) && !windOn(L, i, S.tick - 1)) this.emit('gust', null, { x: (w.x + w.w / 2) * SUB, y: (w.y + w.h / 2) * SUB, value: i }); });
    this.blocks(bank); this.doors(); this.dogs();
    for (const b of S.bags) this.bag(b, bank);
    this.cactusPops();
    const g = L.gate;
    for (const b of S.bags) if (b.phase === 'walk' && !b.open && Math.abs(b.x - g.x) <= T.gateHalf && Math.abs(b.y - g.y) < 500) {
      b.phase = 'home'; b.doneAt = S.tick; this.emit('home', b);
    }
    if (S.bags.every((b) => b.phase === 'home' || b.phase === 'lost')) S.over = 'all-done';
    else if (S.tick >= L.timeTicks) { S.over = 'departed'; for (const b of S.bags) if (b.phase !== 'home' && b.phase !== 'lost') this.lose(b, 'flight'); }
    if (S.over) events.push({ type: 'over', tick: S.tick, bag: -1, x: 0, y: 0 });
  }

  bag(b: Bag, bank: number) {
    const { L, S } = this;
    if (b.open) b.openFor++;
    const wasFrozen = b.frozen > 0;
    if (wasFrozen) b.frozen--;
    switch (b.phase) {
      case 'queue':
        if (S.tick >= T.firstBag + b.id * L.hatch.interval) this.spawn(b);
        return;
      case 'chute':
        if (--b.timer <= 0) this.spawn(b);
        return;
      case 'walk': b.open ? this.stand(b) : this.walk(b, bank, wasFrozen); return;
      case 'air': this.air(b, bank); return;
      case 'climb': {
        const host = S.bags[b.host], l = host.ladder;
        if (!host.open || !l || l.mode !== 'climb') { this.fall(b); return; }
        if (wasFrozen) return;
        const up = b.dir === l.d;
        b.climb += (up ? 1 : -1) * BAG[b.kind].speed;
        const end = climbLength(l);
        const done = up ? b.climb >= end : b.climb <= 0;
        [b.x, b.y] = climbPos(l, Math.max(0, Math.min(end, b.climb)));
        if (done) { b.phase = 'walk'; b.host = -1; b.peak = b.y; b.on = -1; }
        return;
      }
      case 'float': this.float(b); return;
      case 'ride': {
        const o = S.bags[b.host];
        if (o.phase !== 'float' || !active(o, 'duck')) this.fall(b);
        return;
      }
    }
  }
  spawn(b: Bag) {
    const { hatch } = this.L;
    b.x = hatch.x; b.y = hatch.y; b.dir = hatch.dir; b.timer = 0; b.frozen = 0;
    this.fall(b);
    this.emit('spawn', b);
  }

  /** A ladder comes down when its owner is moved off his spot. */
  dragged(b: Bag, x0: number) { if (b.ladder && b.ladder.mode !== 'flop' && b.x !== x0) b.ladder = { mode: 'flop', dir: b.openDir }; }

  /** An open bag on the ground braces and stays put, unless wind catches his umbrella. */
  stand(b: Bag) {
    const { L, S } = this;
    const little = b.kind === 'little';
    if (active(b, 'umbrella')) { const x0 = b.x; moveX(L, S, b, windAt(L, S, b.x, b.y, b.id)); this.dragged(b, x0); }
    const g = groundAt(L, S, b.x, b.y + NEAR, b.y - NEAR, little);
    if (!g) { this.fall(b); return; }
    b.on = g.block;
    const w = waterAt(L, S, b.x, b.y);
    if (!w) return;
    if (active(b, 'duck') && w.surface + T.duckDeck > b.y + NEAR) { b.phase = 'float'; b.y = w.surface + T.duckDeck; b.timer = 0; this.emit('float', b); }
    else if (w.surface >= b.y + T.drownDepth) this.lose(b, 'water');
  }

  turn(b: Bag) {
    b.dir = -b.dir as Dir;
    if (b.kind === 'little') b.timer = T.followPause;
    this.emit('turn', b);
  }
  /** Little ones hurry after the nearest walking bag that is not little. Returns his pace. */
  follow(b: Bag): number {
    const { L, S } = this, own = BAG.little.speed;
    if (b.timer > 0) { b.timer--; return own; }
    let best: Bag | null = null, bd = T.followRange + 1;
    for (const o of S.bags) {
      if (o === b || o.kind === 'little' || o.open || o.phase !== 'walk' || Math.abs(o.y - b.y) > 500) continue;
      const d = Math.abs(o.x - b.x);
      if (d < bd && clearRow(L, S, b.x, o.x, b.y + 300, true)) { best = o; bd = d; }
    }
    if (!best) return own;
    if (bd <= T.followClose) { b.dir = best.dir; return Math.min(own, BAG[best.kind].speed); }
    b.dir = sgn(best.x - b.x);
    return T.followJog;
  }

  walk(b: Bag, bank: number, frozen: boolean) {
    const { L, S } = this, k = BAG[b.kind], little = b.kind === 'little';
    const here = groundAt(L, S, b.x, b.y + NEAR, b.y - NEAR, little);
    if (!here) { this.fall(b); return; }
    b.on = here.block;
    const w = waterAt(L, S, b.x, b.y);
    if (w && w.surface >= b.y + T.drownDepth) { this.lose(b, 'water'); return; }

    let pace = k.speed;
    if (little && !frozen) pace = this.follow(b);
    if (!frozen) {
      for (const c of this.out) {
        if (c === b || !inPlay(c) || !active(c, 'cactus') || Math.abs(c.y - b.y) >= SUB) continue;
        const d = (c.x - b.x) * b.dir;
        if (d > 0 && d <= T.cactusReach) { this.turn(b); break; }
      }
      if (this.mount(b, pace)) return;
    }
    let v = (frozen ? 0 : b.dir * pace) + here.belt + Math.trunc((bank * T.bankPush) / SUB);
    if (k.metal) {
      const m = magnetPull(S, b.x, b.y, T.magnetBriefcase, T.magnetHold, b.id);
      v = m.held ? 0 : v + m.v;
    }
    if (v === 0) return;
    const x0 = b.x, s = sgn(v);
    const hit = moveX(L, S, b, v);
    for (const o of this.out) {
      if (o === b || !inPlay(o) || !active(o, 'spring') || Math.abs(o.y - b.y) >= 900) continue;
      const before = x0 - o.x, after = b.x - o.x;
      if (Math.abs(after) <= 100 || (before < 0) !== (after < 0)) { this.throwBag(b, o.x, Math.max(b.y, o.y), o.openDir); return; }
    }
    if (hit && s === b.dir && !frozen) this.turn(b);
    if (col(b.x) !== col(x0) || b.on >= 0 || here.y % SUB !== 0 || !groundAt(L, S, b.x, b.y + NEAR, b.y - NEAR, little)) this.edge(b, x0, s, here);
  }
  /** Past the end of what he was standing on: next floor, duck, kerb or drop. */
  edge(b: Bag, x0: number, s: Dir, here: Ground) {
    const { L, S } = this, little = b.kind === 'little', half = BAG[b.kind].half;
    const g = groundAt(L, S, b.x, b.y + NEAR, b.y - NEAR, little);
    if (g) { b.on = g.block; return; }
    for (const o of this.out) {
      if (o === b || Math.abs(o.x - b.x) > T.duckHalf + T.duckDock || Math.abs(o.y - b.y) > T.stepUp || !duckRoom(S, o, b)) continue;
      this.boardDuck(b, o); return;
    }
    if (here.cell === Cell.Kerb) { b.x = x0; if (s === b.dir) this.turn(b); return; }
    const c = col(b.x), edge = s > 0 ? c * SUB : (c + 1) * SUB;
    this.fall(b, here.block >= 0 ? b.x + s * half : edge + s * (half + NEAR));
  }
  /** Where a friend sits: on the duck's head, unless that is up against a wall. */
  seat(o: Bag) {
    const x = o.x + o.openDir * 600;
    return solidCell(this.L, this.S, col(x), col(o.y + 100), false) ? o.x : x;
  }
  boardDuck(b: Bag, o: Bag) {
    b.phase = 'ride'; b.host = o.id; b.y = o.y; b.vy = 0; b.peak = o.y; b.thrown = null; b.on = -1; b.x = this.seat(o);
    o.timer = 0;
    this.emit('board', b);
  }
  /** Steps on to a ladder he has walked up to. */
  mount(b: Bag, pace: number): boolean {
    const fat = Math.max(0, BAG[b.kind].half - 450) + pace;
    for (const o of this.out) {
      const l = o.ladder;
      if (!o.open || !l || l.mode !== 'climb' || o === b) continue;
      const up = b.dir === l.d, d = up ? (l.xf - b.x) * b.dir : (l.xf + l.d * 700 - b.x) * b.dir;
      if (Math.abs(b.y - (up ? l.yb : l.yt)) > NEAR || d > fat || d < (up ? -200 : -250)) continue;
      b.phase = 'climb'; b.host = o.id; b.climb = up ? 0 : climbLength(l); b.on = -1;
      this.emit('climb', b);
      return true;
    }
    return false;
  }

  air(b: Bag, bank: number) {
    const { L, S } = this, k = BAG[b.kind], little = b.kind === 'little', y0 = b.y;
    let rising = false;
    if (b.thrown) {
      const t = b.thrown, n = S.tick - t.t0;
      const tx = t.x0 + Math.trunc((t.dx * n) / t.ticks), ty = t.y0 + Math.trunc((4 * t.up * n * (t.ticks - n)) / (t.ticks * t.ticks));
      rising = ty > b.y;
      if (moveX(L, S, b, tx - b.x) || (rising && this.ceiling(b, ty))) {
        this.emit('bonk', b); b.thrown = null; b.vy = 0; b.slide = b.x; return;
      }
      b.y = ty;
      if (n >= t.ticks) { b.thrown = null; b.vy = -Math.trunc((4 * t.up) / t.ticks); b.slide = b.x; }
    } else if (floats(b)) {
      const off = b.slide - b.x;
      if (off !== 0 && moveX(L, S, b, sgn(off) * Math.min(Math.abs(off), k.speed))) b.slide = b.x;
      const x0 = b.x;
      moveX(L, S, b, windAt(L, S, b.x, b.y, b.id) + Math.trunc((bank * T.bankFloat) / SUB));
      b.slide += b.x - x0;
      if (active(b, 'balloons')) {
        const rise = k.heavy ? T.balloonRiseHeavy : T.balloonRise;
        let top = L.h * SUB;
        for (let r = col(b.y + k.height); r <= col(b.y + rise + T.balloonHeadroom); r++) if (solidCell(L, S, col(b.x), r, little)) { top = r * SUB; break; }
        b.y = Math.max(b.y, Math.min(b.y + rise, top - T.balloonHeadroom));
        rising = true;
      } else b.y -= T.umbrellaFall;
      b.peak = Math.max(b.y, y0);
    } else {
      const s = b.slide - b.x;
      if (s !== 0 && moveX(L, S, b, sgn(s) * Math.min(Math.abs(s), k.speed))) b.slide = b.x;
      b.vy = Math.max(-T.terminal, b.vy - T.gravity);
      b.y += b.vy;
    }
    b.peak = Math.max(b.peak, b.y);
    if (rising) return;

    // A floor he reaches first keeps him from a spring or a duck below it.
    const clear = (y: number) => { const f = groundAt(L, S, b.x, y0, b.y, little); return !f || f.y <= y + NEAR; };
    for (const o of this.out) {
      if (o === b) continue;
      if (inPlay(o) && active(o, 'spring') && o.phase !== 'air' && Math.abs(o.x - b.x) <= 600 && y0 > o.y && b.y <= o.y + 900 && b.y > o.y - 300
        // Only from above: someone who has just bumped his head or a wall drops to the floor first.
        && b.peak - o.y >= 900 && clear(o.y) && !solidCell(L, S, col(o.x), col(o.y + 100), little)) { this.throwBag(b, o.x, o.y, o.openDir); return; }
      if (!has(b, 'duck') || !b.open) if (Math.abs(o.x - b.x) <= T.duckHalf && y0 >= o.y && b.y <= o.y && duckRoom(S, o, b) && b.peak - o.y <= T.safeFall + NEAR && clear(o.y)) { this.boardDuck(b, o); return; }
    }
    // Crossing on to a ledge with his feet a hair below its top still counts as landing on it.
    const r = col(y0), lip = (r + 1) * SUB, clip = lip - y0 <= 50 && solidCell(L, S, col(b.x), r, little) && !solidCell(L, S, col(b.x), r + 1, little);
    const g = groundAt(L, S, b.x, clip ? lip : y0, b.y, little), w = waterAt(L, S, b.x, b.y);
    if (w && active(b, 'duck') && b.y <= w.surface + T.duckDeck && (!g || g.y < w.surface + T.duckDeck)) {
      b.phase = 'float'; b.y = w.surface + T.duckDeck; b.vy = 0; b.peak = b.y; b.thrown = null; b.timer = DWELL;
      this.emit('float', b); return;
    }
    if (g) { this.land(b, g.y, g.block); return; }
    if (w && b.y <= w.surface - 300) { this.lose(b, 'water'); return; }
    if (b.y < -2 * SUB) this.lose(b, 'out');
  }
  ceiling(b: Bag, ty: number) {
    const k = BAG[b.kind];
    return solidCell(this.L, this.S, col(b.x), col(ty + k.height), b.kind === 'little');
  }

  float(b: Bag) {
    const { L, S } = this, w = waterAt(L, S, b.x, b.y);
    if (!active(b, 'duck') || !w) { this.fall(b); return; }
    const rider = riderOf(S, b), tall = BAG[b.kind].height;
    let y = w.surface + T.duckDeck;
    // Held under a ceiling, however high the water gets.
    for (let r = col(b.y + tall); r <= col(y + tall); r++) if (y > b.y && solidCell(L, S, col(b.x), r, false)) y = Math.max(b.y, r * SUB - tall - 1);
    const bed = y < b.y ? groundAt(L, S, b.x, b.y, y, b.kind === 'little') : null;
    if (bed && bed.y > y) { b.phase = 'walk'; b.y = bed.y; b.peak = bed.y; b.on = bed.block; return; } // The water has gone from under him.
    b.y = y; b.peak = y;
    if (b.timer > 0 && !BAG[b.kind].heavy && !rider) b.timer--;
    else {
      const v = b.openDir * T.duckPaddle + w.current + windAt(L, S, b.x, b.y, b.id, rider ? rider.id : -1), s = sgn(v);
      if (v !== 0 && !this.duckBlocked(b, s, v, w.surface)) {
        b.x += v;
        // A friend turns round once the duck has left the bank, not while it is still settling against it.
        if (rider && s === b.openDir && !dock(L, S, b, s)) rider.dir = s;
      }
    }
    if (!rider) return;
    rider.x = this.seat(b); rider.y = y; rider.peak = y;
    if (rider.dir !== b.openDir || rider.open) return;
    const at = dock(L, S, b, b.openDir);
    if (at && !flooding(L, S, at)) this.ashore(rider, b.openDir, at);
  }
  duckBlocked(b: Bag, s: Dir, v: number, surface: number) {
    const { L, S } = this, lead = b.x + v + s * T.duckHalf, w = waterAt(L, S, lead);
    if (!w || solidCell(L, S, s > 0 ? Math.ceil(lead / SUB) - 1 : col(lead), col(surface - 100), false)) return true;
    return columnBlocked(L, S, col(b.x + v + s * 480), b.y + 50, b.y + 900, false);
  }

  blocks(bank: number) {
    const { L, S } = this;
    S.blocks.forEach((b, i) => {
      const x0 = b.x, y0 = b.y, g = groundAt(L, S, b.x, b.y + NEAR, b.y - NEAR, false, i);
      if (g) {
        b.vy = 0;
        let v = g.belt + Math.trunc((bank * T.bankBlock) / SUB);
        if (b.kind === 'trolley') { const m = magnetPull(S, b.x, b.y, T.magnetTrolley, SUB); v = m.held ? 0 : v + m.v; }
        if (v !== 0) this.roll(b, i, v);
      } else {
        const mid = col(b.x) * SUB + 500;
        b.x += Math.max(-40, Math.min(40, mid - b.x));
        b.vy = Math.max(-T.terminal, b.vy - T.gravity);
        const to = groundAt(L, S, b.x, b.y, b.y + b.vy, false, i);
        if (to) { b.y = to.y; b.vy = 0; this.emit('blockland', null, { x: b.x, y: b.y }); } else b.y = Math.max(-4 * SUB, b.y + b.vy);
      }
      if (b.x !== x0 || b.y !== y0) for (const p of S.bags) if (p.on === i && p.phase === 'walk') { const px = p.x; moveX(L, S, p, b.x - x0); p.y += b.y - y0; this.dragged(p, px); }
    });
  }
  roll(b: Block, i: number, v: number) {
    const { L, S } = this, s = sgn(v);
    let nx = b.x + v;
    const lead = nx + s * 500, c = s > 0 ? Math.ceil(lead / SUB) - 1 : col(lead);
    if (columnBlocked(L, S, c, b.y + 50, b.y + 950, false)) nx = s > 0 ? Math.max(b.x, c * SUB - 500) : Math.min(b.x, (c + 1) * SUB + 500);
    S.blocks.forEach((o, j) => {
      if (j === i || Math.abs(o.y - b.y) >= 950 || (o.x - b.x) * s < 0) return;
      nx = s > 0 ? Math.max(b.x, Math.min(nx, o.x - SUB)) : Math.min(b.x, Math.max(nx, o.x + SUB));
    });
    b.x = nx;
  }

  doors() {
    const { L, S } = this;
    L.def.doors?.forEach((d, i) => {
      const x = d.x * SUB + 500, y0 = d.y * SUB, y1 = (d.y + d.h) * SUB;
      let want = S.bags.some((m) => {
        if (!inPlay(m) || !active(m, 'magnet')) return false;
        const dx = (x - m.x) * m.openDir;
        return dx > 0 && dx <= T.magnetRange + 500 && m.y >= y0 - SUB && m.y <= y1;
      });
      // It never shuts on anybody.
      if (!want && S.doors[i]) want = S.bags.some((b) => inPlay(b) && Math.abs(b.x - x) < 500 + BAG[b.kind].half && b.y < y1 && b.y + BAG[b.kind].height > y0)
        || S.blocks.some((b) => Math.abs(b.x - x) < SUB && b.y < y1 && b.y + SUB > y0);
      if (want !== S.doors[i]) { S.doors[i] = want; this.emit(want ? 'dooropen' : 'doorshut', null, { x, y: y0, value: i }); }
    });
  }

  dogPick(d: Dog): number {
    const { S } = this;
    let best = -1, bd = Infinity;
    for (const b of S.bags) {
      if (b.phase !== 'walk' || Math.abs(b.y - d.y) > 200) continue;
      const dist = Math.abs(b.x - d.x);
      if (dist < bd && this.dogPath(d, b.x)) { best = b.id; bd = dist; }
    }
    return best;
  }
  dogPath(d: Dog, x: number) {
    const { L, S } = this;
    for (let c = col(Math.min(d.x, x)); c <= col(Math.max(d.x, x)); c++) if (!solidCell(L, S, c, col(d.y) - 1, false) || solidCell(L, S, c, col(d.y), false)) return false;
    return true;
  }
  dogs() {
    const { S } = this;
    S.dogs.forEach((d, i) => {
      if (d.phase === 'sleep') return;
      const b = d.target >= 0 ? S.bags[d.target] : null;
      if (d.phase === 'run') {
        if (!b || b.phase !== 'walk' || Math.abs(b.y - d.y) > 200 || !this.dogPath(d, b.x)) {
          d.target = this.dogPick(d);
          if (d.target < 0) d.phase = 'back';
          return;
        }
        d.dir = sgn(b.x - d.x);
        d.x += d.dir * Math.min(T.dogRun, Math.abs(b.x - d.x));
        if (Math.abs(b.x - d.x) <= 400) { this.shut(b); b.phase = 'carried'; b.host = i; b.on = -1; b.frozen = 0; d.phase = 'carry'; this.emit('doggrab', b); }
        return;
      }
      const left = d.home - d.x;
      if (left !== 0) { d.dir = sgn(left); d.x += d.dir * Math.min(T.dogCarry, Math.abs(left)); }
      if (b && d.phase === 'carry') { b.x = d.x + d.dir * 500; b.y = d.y; }
      if (left === 0) {
        if (b && d.phase === 'carry') { b.phase = 'chute'; b.timer = T.chuteTicks; b.host = -1; this.emit('dogdrop', b); }
        d.phase = 'sleep'; d.target = -1;
      }
    });
  }

  cactusPops() {
    const { S } = this;
    for (const c of this.out) {
      if (!inPlay(c) || !active(c, 'cactus')) continue;
      for (const b of S.bags) {
        if (!inPlay(b) || !floats(b) || Math.abs(b.x - c.x) > T.cactusPopX || c.y - b.y < -T.cactusPopBelow || c.y - b.y > T.cactusPopAbove) continue;
        for (const item of ['balloons', 'umbrella'] as const) if (has(b, item)) { b.items.splice(b.items.indexOf(item), 1); this.emit('pop', b, { item }); }
        if (b.items.length === 0) this.shut(b);
        if (b.phase === 'air') { b.vy = 0; b.peak = b.y; b.slide = b.x; }
      }
    }
  }
}
/** Ticks a duck waits at a bank for a friend before it paddles off. */
export const DWELL = 180;

/** Gives an order. Returns false, and changes nothing, if it cannot be done. */
export function applyCommand(L: Level, S: SimState, c: Command, events: SimEvent[] = []): boolean {
  if (S.over) return false;
  const w = new World(L, S, events);
  if (c.type === 'finish') {
    if (homeCount(S) < L.def.need) return false;
    S.over = 'finished';
    for (const b of S.bags) if (b.phase !== 'home' && b.phase !== 'lost') w.lose(b, 'flight');
    w.emit('over', null);
    return true;
  }
  const b = S.bags[c.bag];
  if (!b) return false;
  return c.type === 'pack' ? w.pack(b, c.item) : c.type === 'open' ? w.open(b, c.dir) : w.close(b);
}

/** Advances one tick. */
export function step(L: Level, S: SimState, events: SimEvent[] = []): void {
  if (!S.over) new World(L, S, events).step();
}

/** Traces where a spring at (x, y) throws a bag of this kind: points in SUB, and how it ends. */
export function traceThrow(L: Level, S: SimState, owner: Bag, dir: Dir, kind: Bag['kind'] = 'regular'): { path: [number, number][]; end: 'land' | 'lost' | 'bonk' | 'again' } {
  const G = cloneState(S), ev: SimEvent[] = [], w = new World(L, G, ev);
  const ghost: Bag = { ...G.bags[owner.id], items: [], open: false, kind, id: owner.id, ladder: null };
  G.bags[owner.id] = ghost;
  w.throwBag(ghost, owner.x, owner.y, dir);
  const path: [number, number][] = [[ghost.x, ghost.y]];
  let bonk = false;
  for (let i = 0; i < 600 && ghost.phase === 'air'; i++) {
    G.tick++; ev.length = 0; w.air(ghost, 0);
    if (ev.some((e) => e.type === 'bonk')) bonk = true;
    if (ev.some((e) => e.type === 'throw')) return { path, end: 'again' };
    if (i % 3 === 0 || ghost.phase !== 'air') path.push([ghost.x, ghost.y]);
  }
  return { path, end: ghost.phase === 'lost' ? 'lost' : bonk ? 'bonk' : 'land' };
}
