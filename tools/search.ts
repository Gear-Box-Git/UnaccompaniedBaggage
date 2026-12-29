/**
 * Looks for answers to a level by playing it many thousands of times without a screen.
 *
 * The search is a tree of orders, not of time. A node is the world just after its last order; it is
 * scored by letting the clock run to the end with no more orders. Children add one order (packing is
 * folded into opening, because a packed item does nothing until it comes out) at a tick sampled from
 * the node's own run: every quarter of a second, and just after anything happens. Each depth keeps
 * its own pool, picked from by rank, so the search is a beam that never quite commits.
 * Any answer in which every order may slip a quarter of a second has a tick on that grid; whether
 * the search visits it is a matter of luck and time, so finding nothing proves nothing.
 */
import { readFileSync } from 'node:fs';
import { compileLevel, importLevel, type Level } from '../src/sim/level';
import { applyCommand, cloneState, createState, homeCount, inPlay, ladderFrom, slotsFree, step } from '../src/sim/sim';
import { runScript, type RunResult } from '../src/sim/script';
import { ITEM_KINDS, SUB, TPS, type Bag, type Command, type Dir, type ItemKind, type LevelDef, type SimEvent, type SimState } from '../src/sim/types';

export interface Order { tick: number; cmds: Command[] }
export type Goal = 'gold' | 'pass';
export interface Answer {
  orders: Order[]; items: ItemKind[]; home: number; seconds: number;
}
export interface Polished extends Answer {
  lines: string[]; result: RunResult;
  /** Opens and closes that break the answer when a quarter-second late, numbered from 1. */
  brittle: number[]; allLate: boolean;
  /** How long each order may be moved on its own, in seconds, and still work. */
  windows: number[];
}
export interface Found { gold: Answer[]; pass: Answer[]; playouts: number; ticks: number; bestHome: number; bestState: SimState | null; bestOrders: Order[] }

const NO_SIDE = new Set<ItemKind>(['umbrella', 'balloons', 'cactus', 'clock']);
const GRID = 15;
/** With nobody getting home, lost or any nearer for this long (and no change of weather to come), the rest is pacing. */
const IDLE = 12 * TPS;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Steps from every open cell to the gate, ignoring gravity: a rough idea of who is nearly there. */
function distances(L: Level): { at: (x: number, y: number) => number; far: number } {
  const d = new Int16Array(L.w * L.h).fill(-1), q = [Math.floor(L.gate.y / SUB) * L.w + Math.floor(L.gate.x / SUB)];
  d[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i] % L.w, r = Math.floor(q[i] / L.w);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (r + dr) * L.w + c + dc;
      if (c + dc < 0 || c + dc >= L.w || r + dr < 0 || r + dr >= L.h || d[n] >= 0 || (L.cells[n] !== 0 && L.cells[n] !== 2)) continue;
      d[n] = d[q[i]] + 1; q.push(n);
    }
  }
  const at = (x: number, y: number) => {
    const c = Math.max(0, Math.min(L.w - 1, Math.floor(x / SUB))), r = Math.max(0, Math.min(L.h - 1, Math.floor(y / SUB)));
    const v = d[r * L.w + c];
    return v < 0 ? L.w + L.h : v;
  };
  return { at, far: Math.max(4, at(L.hatch.x, L.hatch.y) * 1.5) };
}

const same = (a: SimState, b: SimState) => {
  for (let i = 0; i < a.bags.length; i++) {
    const p = a.bags[i], q = b.bags[i];
    if (p.x !== q.x || p.y !== q.y || p.phase !== q.phase || p.dir !== q.dir || p.vy !== q.vy || p.frozen !== q.frozen || p.timer !== q.timer || p.climb !== q.climb || p.thrown || q.thrown) return false;
  }
  for (let i = 0; i < a.blocks.length; i++) if (a.blocks[i].x !== b.blocks[i].x || a.blocks[i].y !== b.blocks[i].y || a.blocks[i].vy !== b.blocks[i].vy) return false;
  for (let i = 0; i < a.dogs.length; i++) if (a.dogs[i].x !== b.dogs[i].x || a.dogs[i].phase !== b.dogs[i].phase) return false;
  return a.doors.every((d, i) => d === b.doors[i]);
};

interface Node { state: SimState; orders: Order[]; score: number; visits: number; bucket: string }

export class Search {
  readonly found: Found = { gold: [], pass: [], playouts: 0, ticks: 0, bestHome: 0, bestState: null, bestOrders: [] };
  private pools: Node[][] = [];
  private keys = new Set<string>();
  private rand: () => number;
  private dist: ReturnType<typeof distances>;
  /** Nothing in this world depends on the clock, so a repeated state means the rest is a loop. */
  private timeless: boolean;
  /** Last tick at which the world itself changes: spawns, tides, slopes. */
  private settled: number;
  private lastSpawn: number;
  private uses: Set<ItemKind>;

  constructor(readonly L: Level, readonly opts: { goal: Goal; seed?: number; maxOrders?: number; maxItems?: number }) {
    this.rand = rng(opts.seed ?? 1);
    this.dist = distances(L);
    const d = L.def;
    this.timeless = !d.winds?.some((w) => (w.offset ?? 0) > 0 || w.on < d.time) && !d.banks && !d.water?.some((w) => w.rise);
    this.lastSpawn = 60 + L.def.bags.length * L.hatch.interval;
    const on = (k: ItemKind) => (d.shelf[k] ?? 0) > 0, floaty = on('umbrella') || on('balloons') || on('duck');
    this.settled = Math.max(this.lastSpawn, ...(d.banks ?? []).map((b) => b.t * TPS + 90), ...(d.water ?? []).flatMap((w) => (w.rise ?? []).map((x) => x.t * TPS)));
    this.uses = new Set((Object.keys(d.shelf) as ItemKind[]).filter((k) => on(k) && (k !== 'fan' || floaty)
      && (k !== 'magnet' || d.doors || d.blocks?.some((b) => b.kind === 'trolley') || d.bags.some((b) => b.kind === 'briefcase')) && (k !== 'duck' || d.water)));
    const S = createState(L), score = this.playout(cloneState(S), []);
    this.pools[0] = [{ state: S, orders: [], score, visits: 0, bucket: '' }];
  }

  /** Plants every beginning of a known answer in the tree, so that the search also looks for short cuts off that path. */
  plant(orders: Order[]) {
    const { L } = this, S = createState(L);
    for (let i = 0; i < orders.length; i++) {
      while (!S.over && S.tick < orders[i].tick) step(L, S);
      if (!orders[i].cmds.every((c) => applyCommand(L, S, c))) return;
      const so = orders.slice(0, i + 1), score = this.playout(cloneState(S), so);
      const pool = (this.pools[i + 1] ??= []);
      pool.push({ state: cloneState(S), orders: so, score: score + 20, visits: 0, bucket: 'written' });
      pool.sort((a, b) => b.score - a.score);
    }
  }

  /** Runs to the end (or until the world repeats itself), notes any answer, returns a score. */
  private playout(S: SimState, orders: Order[]): number {
    const { L, dist, found } = this, best = S.bags.map((b) => dist.at(b.x, b.y)), t0 = S.tick, ev: SimEvent[] = [];
    let busy = S.tick, mark: SimState | null = null, span = 256, next = Math.max(S.tick, this.lastSpawn);
    while (!S.over) {
      step(L, S, ev);
      for (const e of ev) if (e.type === 'home' || e.type === 'splash' || e.type === 'thump' || e.type === 'dogwake') busy = S.tick;
      ev.length = 0;
      if (S.tick % 20 === 0) for (const b of S.bags) if (b.phase !== 'queue') { const d = dist.at(b.x, b.y); if (d < best[b.id]) { best[b.id] = d; busy = S.tick; } }
      if (S.tick > this.settled + IDLE && S.tick > busy + IDLE) break;
      if (!this.timeless) continue;
      if (mark && same(mark, S)) break;
      if (S.tick >= next) { mark = cloneState(S); next = S.tick + span; span *= 2; }
    }
    found.playouts++; found.ticks += S.tick - t0;
    const home = homeCount(S);
    let score = home * 100;
    for (const b of S.bags) if (b.phase !== 'home' && (b.phase !== 'lost' || b.lost === 'flight')) score += 25 + 45 * Math.max(0, 1 - (0.2 * dist.at(b.x, b.y) + 0.8 * best[b.id]) / dist.far) - (b.items.length ? 0 : 5);
    if (home > found.bestHome || !found.bestState) { found.bestHome = home; found.bestState = S; found.bestOrders = orders; }
    if (home >= L.def.need) this.note(S, orders, home);
    return score;
  }
  private note(S: SimState, orders: Order[], home: number) {
    const items = S.bags.flatMap((b) => b.items);
    for (const o of orders) for (const c of o.cmds) if (c.type === 'pack' && !S.bags[c.bag].items.includes(c.item)) items.push(c.item);
    const a: Answer = { orders, items: items.sort(), home, seconds: Math.max(...S.bags.map((b) => (b.phase === 'home' ? b.doneAt : 0))) / TPS };
    for (const [list, ok] of [[this.found.gold, home === S.bags.length], [this.found.pass, true]] as const) {
      if (!ok || list.some((o) => o.orders.length <= orders.length && o.items.length <= items.length)) continue;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].orders.length >= orders.length && list[i].items.length >= items.length) list.splice(i, 1);
      list.push(a);
    }
  }

  /** Every sensible order for this moment. */
  private options(S: SimState, used: number): { cls: string; cmds: Command[] }[] {
    const out: { cls: string; cmds: Command[] }[] = [], { L } = this;
    const maxItems = this.opts.maxItems ?? 99;
    const shelf = [...this.uses].filter((k) => S.shelf[k] > 0);
    const canUse = (b: Bag, k: ItemKind, dir: Dir) => {
      if (NO_SIDE.has(k) && dir < 0) return false;
      if (k === 'ladder') return b.phase === 'walk' && ladderFrom(L, S, b.x, b.y, dir).mode !== 'flop';
      if (k === 'umbrella') return b.phase === 'air' || b.phase === 'climb' || !!L.def.winds || this.uses.has('fan');
      if (k === 'duck') {
        if (b.phase === 'climb' || b.phase === 'ride') return false;
        return L.def.water!.some((w) => (b.phase === 'air' ? b.x >= w.x * SUB && b.x <= (w.x + w.w) * SUB : b.x + dir * 1600 >= w.x * SUB - 100 && b.x + dir * 500 <= (w.x + w.w) * SUB + 100 && (dir > 0 ? b.x <= w.x * SUB + 900 : b.x >= (w.x + w.w) * SUB - 900) || b.phase === 'float'));
      }
      return true;
    };
    for (const b of S.bags) {
      if (!inPlay(b)) continue;
      const open = (dir: Dir): Command => ({ type: 'open', bag: b.id, dir });
      if (b.open) {
        out.push({ cls: `c${b.id}`, cmds: [{ type: 'close', bag: b.id }] });
        const flip = b.items.some((k) => !NO_SIDE.has(k) && (k !== 'ladder' || (b.phase === 'walk' && ladderFrom(L, S, b.x, b.y, -b.openDir as Dir).mode !== 'flop')));
        if (flip) out.push({ cls: `f${b.id}`, cmds: [open(-b.openDir as Dir)] });
      } else if (b.items.length) for (const dir of [1, -1] as const) if (b.items.some((k) => canUse(b, k, dir))) out.push({ cls: `o${b.id}${dir}`, cmds: [open(dir)] });
      if (slotsFree(b) < 1 || used >= maxItems) continue;
      for (const k of shelf) {
        if (b.items.includes(k)) continue;
        const pack: Command = { type: 'pack', bag: b.id, item: k };
        if (b.open) { out.push({ cls: `p${b.id}${k}`, cmds: [pack] }); continue; }
        for (const dir of [1, -1] as const) {
          if (canUse(b, k, dir)) out.push({ cls: `p${b.id}${k}${dir}`, cmds: [pack, open(dir)] });
          if (slotsFree(b) > 1 && used + 1 < maxItems) for (const k2 of shelf) if (k2 > k && (canUse(b, k, dir) || canUse(b, k2, dir) || (dir > 0 && NO_SIDE.has(k)))) out.push({ cls: `p${b.id}${k}${k2}${dir}`, cmds: [pack, { type: 'pack', bag: b.id, item: k2 }, open(dir)] });
        }
      }
    }
    return out;
  }

  private expand(n: Node, want: number) {
    const { L } = this, S = cloneState(n.state), ev: SimEvent[] = [];
    const used = n.orders.reduce((s, o) => s + o.cmds.filter((c) => c.type === 'pack').length, 0);
    const classes = new Map<string, { snap: SimState; cmds: Command[]; hot: boolean }[]>();
    let mark: SimState | null = null, next = Math.max(S.tick, this.lastSpawn), span = 256, wake = -1, busy = S.tick;
    for (let first = true; !S.over; first = false) {
      const hot = S.tick === wake;
      if ((S.tick % GRID === 0 || hot) && !first) {
        const opts = this.options(S, used);
        if (opts.length) {
          const snap = cloneState(S);
          for (const o of opts) { let a = classes.get(o.cls); if (!a) classes.set(o.cls, a = []); a.push({ snap, cmds: o.cmds, hot }); }
        }
      }
      ev.length = 0; step(L, S, ev);
      if (ev.some((e) => e.type === 'home' || e.type === 'splash' || e.type === 'thump' || e.type === 'dogwake')) busy = S.tick;
      if (S.tick > this.settled + IDLE && S.tick > busy + 2 * IDLE) break;
      if (wake <= S.tick && ev.some((e) => e.type !== 'over' && e.type !== 'gust')) wake = S.tick + 4;
      if (this.timeless) {
        if (mark && same(mark, S)) break;
        if (S.tick >= next) { mark = cloneState(S); next = S.tick + span; span *= 2; }
      }
    }
    if (!classes.size) { n.visits += 1000; return; }
    // Every owner has to close and walk on sooner or later, so closing gets more tries.
    const lists = [...classes].flatMap(([k, l]) => (k[0] === 'c' ? [l, l, l] : [l])), hots = lists.map((l) => l.filter((o) => o.hot));
    for (let i = 0; i < want; i++) {
      const j = Math.floor(this.rand() * lists.length), from = hots[j].length && this.rand() < 0.35 ? hots[j] : lists[j];
      const pick = from[Math.floor(this.rand() * from.length)], C = cloneState(pick.snap);
      if (!pick.cmds.every((c) => applyCommand(L, C, c))) continue;
      const orders = [...n.orders, { tick: C.tick, cmds: pick.cmds }], state = cloneState(C), late = state.tick / L.timeTicks, score = this.playout(C, orders) - 30 * late, depth = orders.length;
      const items = C.bags.map((b) => b.items.join('+')).join(',');
      const key = `${depth}|${C.bags.map((b) => `${b.phase === 'home' ? 'H' : b.phase === 'lost' ? b.lost![0] : 'w'}${b.phase === 'home' || b.lost !== 'flight' ? Math.round(b.doneAt / 40) : Math.round(b.x / 700)}`).join(' ')}|${items}|${Math.round(state.tick / 40)}`;
      if (this.keys.has(key)) continue;
      this.keys.add(key);
      const pool = (this.pools[depth] ??= []), bucket = `${items}|${Math.floor(late * 8)}`;
      const node: Node = { state, orders, score, visits: 0, bucket };
      let at = pool.length;
      while (at > 0 && pool[at - 1].score < score) at--;
      if (at >= 500) continue;
      // A few variations on one idea are plenty; leave room for other ideas.
      let kin = 0;
      for (let q = 0; q < at; q++) if (pool[q].bucket === bucket) kin++;
      if (kin >= 12) continue;
      pool.splice(at, 0, node);
      if (pool.length > 500) pool.pop();
    }
  }

  /** Searches for about `seconds`; stops early when `stop` says so. */
  run(seconds: number, stop: (f: Found) => boolean = () => false): Found {
    const end = performance.now() + seconds * 1000, max = this.opts.maxOrders ?? 14;
    while (performance.now() < end && !stop(this.found)) {
      const list = this.found[this.opts.goal];
      // Once an answer is known only shorter ones are of interest.
      const cap = Math.min(max, list.length ? Math.min(...list.map((a) => a.orders.length)) - 1 : max);
      const depths = Math.min(this.pools.length, cap);
      if (depths <= 0) break;
      const pool = this.pools[Math.floor(this.rand() ** 1.5 * depths)] ?? [];
      if (!pool.length) continue;
      // Mostly follow the best scores, less eagerly each time; otherwise give any idea a turn, whatever it scores so far.
      let from = pool, n = pool[0];
      if (this.rand() < 0.35) { const b = pool[Math.floor(this.rand() * pool.length)].bucket; from = pool.filter((m) => m.bucket === b); n = from[0]; }
      let top = -Infinity;
      for (const m of from) { const v = m.score - 6 * m.visits; if (v > top) { top = v; n = m; } }
      if (n.visits > 900) { if (this.pools.every((p) => p.every((m) => m.visits > 900))) break; continue; }
      n.visits++;
      this.expand(n, 24);
    }
    return this.found;
  }
}

/* ------------------------------------------------------------ tidying answers up */

const goalMet = (L: Level, S: SimState, goal: Goal) => homeCount(S) >= (goal === 'gold' ? S.bags.length : L.def.need);

export function play(L: Level, orders: Order[]): SimState {
  const S = createState(L), ev: SimEvent[] = [];
  let i = 0;
  while (!S.over) {
    for (; i < orders.length && orders[i].tick <= S.tick; i++) for (const c of orders[i].cmds) applyCommand(L, S, c, ev);
    step(L, S, ev); ev.length = 0;
  }
  return S;
}
const works = (L: Level, orders: Order[], goal: Goal) => goalMet(L, play(L, orders), goal);

/** Drops orders and items that turn out not to matter. */
export function minimise(L: Level, orders: Order[], goal: Goal): Order[] {
  let best = orders;
  for (let again = true; again;) {
    again = false;
    const tries: Order[][] = [];
    for (let i = 0; i < best.length; i++) for (let j = i; j < best.length; j++) tries.push(best.filter((_, k) => k !== i && k !== j));
    best.forEach((o, i) => o.cmds.forEach((c, j) => { if (c.type === 'pack' && o.cmds.length > 1) tries.push(best.map((p, k) => (k === i ? { ...p, cmds: p.cmds.filter((_, m) => m !== j) } : p))); }));
    tries.sort((a, b) => a.length - b.length);
    for (const t of tries) if (works(L, t, goal)) { best = t; again = true; break; }
  }
  return best;
}

/** How far order i alone may move without breaking the answer, and the answer with it moved to a comfortable spot. */
function windowOf(L: Level, orders: Order[], i: number, goal: Goal): [number, number] {
  const at = (t: number) => works(L, orders.map((o, k) => (k === i ? { ...o, tick: t } : o)), goal);
  const t = orders[i].tick, min = i ? orders[i - 1].tick : 0, max = i + 1 < orders.length ? orders[i + 1].tick : L.timeTicks;
  let lo = t, hi = t;
  while (t - lo < 150 && lo - 5 >= min && at(lo - 5)) lo -= 5;
  while (hi - t < 150 && hi + 5 <= max && at(hi + 5)) hi += 5;
  return [lo, hi];
}

const doLines = (cmds: Command[]) => cmds.map((c) => (c.type === 'pack' ? `pack ${c.bag + 1} ${c.item}` : c.type === 'open' ? `open ${c.bag + 1} ${c.dir > 0 ? 'right' : 'left'}` : c.type === 'close' ? `close ${c.bag + 1}` : 'finish'));
const afterLine = (ticks: number) => `after ${Number((ticks / TPS).toFixed(3))}`;

/** Ways to say "now" that a person could follow, plainest first. */
function phrases(S: SimState, bag: number): string[] {
  const b = S.bags[bag], out: string[] = [], x = b.x / SUB, y = b.y / SUB, right = b.dir > 0;
  const across = (n: number) => (right ? `x>=${n}` : `x<=${n}`), n1 = Number(x.toFixed(1)), side = right ? 'right' : 'left';
  const state = b.phase === 'walk' ? 'ground' : b.phase;
  if (!b.open) out.push(`wait ${bag + 1} ${across(n1)}`, `wait ${bag + 1} ${across(n1)} ${side}`, `wait ${bag + 1} ${across(n1)} ${state}`, `wait ${bag + 1} ${across(n1)} ${state} ${side}`);
  if (b.phase === 'float') out.push(`wait ${bag + 1} docked`, `wait ${bag + 1} x>=${n1}`, `wait ${bag + 1} x<=${n1}`);
  if (b.phase === 'air') out.push(`wait ${bag + 1} air`, `wait ${bag + 1} y>=${Number(y.toFixed(1))}`, `wait ${bag + 1} y<=${Number(y.toFixed(1))}`, `wait ${bag + 1} air y<=${Number(y.toFixed(1))}`);
  const h = homeCount(S);
  if (h) out.push(`wait home>=${h}`);
  for (const o of S.bags) {
    if (o === b || o.open) continue;
    if (o.phase === 'home') { if (S.tick - o.doneAt < 90) out.push(`wait ${o.id + 1} home`); continue; }
    if (!inPlay(o)) continue;
    const ox = Number((o.x / SUB).toFixed(1)), g = o.phase === 'walk' ? 'ground' : o.phase;
    out.push(`wait ${o.id + 1} ${o.dir > 0 ? `x>=${ox}` : `x<=${ox}`}`, `wait ${o.id + 1} ${o.dir > 0 ? `x>=${ox}` : `x<=${ox}`} ${g} ${o.dir > 0 ? 'right' : 'left'}`);
  }
  return out;
}

export function robustness(L: Level, lines: string[], goal: Goal): { brittle: number[]; allLate: boolean } {
  const ok = (r: RunResult) => (goal === 'gold' ? r.gold : r.passed) && !r.problem;
  const n = lines.filter((l) => /^\s*(open|close|finish)/.test(l)).length, brittle: number[] = [];
  for (let i = 0; i < n; i++) if (!ok(runScript(L, lines, { delay: GRID, delayAt: i }))) brittle.push(i + 1);
  return { brittle, allLate: ok(runScript(L, lines, { delay: GRID, delayAt: -1 })) };
}

/** Minimises an answer, moves its orders to the middle of their windows, and writes it in the script language. */
export function polish(L: Level, a: Answer, goal: Goal): Polished {
  let orders = minimise(L, a.orders, goal);
  const windows: number[] = [];
  for (let round = 0; round < 2; round++) orders.forEach((_, i) => {
    const [lo, hi] = windowOf(L, orders, i, goal);
    windows[i] = (hi - lo) / TPS;
    orders = orders.map((o, k) => (k === i ? { ...o, tick: lo + Math.min(45, (hi - lo) >> 1) } : o));
  });
  const ok = (r: RunResult) => (goal === 'gold' ? r.gold : r.passed) && !r.problem;
  const rest = (i: number) => orders.slice(i).flatMap((o, k) => [afterLine(o.tick - (i + k ? orders[i + k - 1].tick : 0)), ...doLines(o.cmds)]);
  let lines: string[] = [];
  if (!ok(runScript(L, rest(0)))) throw new Error('A found answer did not replay: the solver and runScript disagree.');
  orders.forEach((o, i) => {
    let at: SimState | null = null;
    runScript(L, [...lines, ...rest(i)], { onTick: (s) => { if (s.tick === o.tick) at = cloneState(s); } });
    const plain = [...lines, ...rest(i)], base = robustness(L, plain, goal).brittle.length;
    let chosen = plain.slice(lines.length, lines.length + 1);
    if (at) for (const p of phrases(at, (o.cmds[0] as { bag: number }).bag)) {
      const next = [...lines, p, ...doLines(o.cmds), ...rest(i + 1)], r = runScript(L, next);
      const fired = r.log.filter((l) => l.cmd.type !== 'pack')[i]?.tick ?? -1;
      if (ok(r) && Math.abs(fired - o.tick) <= 10 && robustness(L, next, goal).brittle.length <= base) { chosen = [p]; break; }
    }
    lines = [...lines, ...chosen, ...doLines(o.cmds)];
  });
  const result = runScript(L, lines);
  return { orders, items: itemsOf(lines), home: result.home, seconds: result.seconds, lines, result, ...robustness(L, lines, goal), windows };
}
export const itemsOf = (lines: string[]) => lines.flatMap((l) => { const m = /^\s*pack \d+ (\w+)/.exec(l); return m ? [m[1] as ItemKind] : []; }).sort();

/** Turns a written answer into plain orders at the ticks they happen. Packing a closed bag waits for his next opening. */
export function ordersFrom(L: Level, lines: string[]): Order[] {
  const out: Order[] = [], isOpen = new Set<number>();
  let held: Command[] = [];
  for (const { tick, cmd } of runScript(L, lines).log) {
    if (cmd.type === 'finish') continue;
    if (cmd.type === 'pack' && !isOpen.has(cmd.bag)) { held.push(cmd); continue; }
    const mine = held.filter((c) => c.type === 'pack' && c.bag === cmd.bag);
    held = held.filter((c) => !mine.includes(c));
    if (cmd.type === 'open') isOpen.add(cmd.bag);
    if (cmd.type === 'close') isOpen.delete(cmd.bag);
    out.push({ tick, cmds: [...mine, cmd] });
  }
  return out;
}
export const withShelf = (L: Level, shelf: LevelDef['shelf']) => compileLevel({ ...L.def, shelf });

/* ---------------------------------------------------------------- a whole level */

export interface Report {
  id: string; written: { items: string[]; orders: number; seconds: number; ok: boolean } | null;
  gold: Polished[]; pass: Polished[];
  /** Shelf cuts that were tried, and what turned up. */
  cuts: { cut: string; gold: boolean; pass: boolean; playouts: number }[];
  playouts: number; bestHome: number; seconds: number; msPerPlayout: number;
}

const better = (list: Answer[], a: Answer) => !list.some((o) => o.orders.length <= a.orders.length && o.items.length <= a.items.length);

export function solve(L: Level, o: { seconds: number; goal: Goal; maxItems?: number; maxOrders?: number; seed?: number; blind?: boolean }): Report {
  const t0 = performance.now(), def = L.def, sol = def.solutions, gold: Answer[] = [], pass: Answer[] = [];
  let playouts = 0, bestHome = 0, spent = 0;
  const use = (goal: Goal, a: Answer) => {
    const orders = minimise(L, a.orders, goal), list = goal === 'gold' ? gold : pass;
    const items = orders.flatMap((x) => x.cmds.flatMap((c) => (c.type === 'pack' ? [c.item] : []))).sort(), b = { ...a, orders, items };
    if (!better(list, b)) return;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].orders.length >= orders.length && list[i].items.length >= items.length) list.splice(i, 1);
    list.push(b);
  };
  const w = sol && runScript(L, sol.gold), wOrders = sol ? ordersFrom(L, sol.gold).length : 0;
  // The written answers with orders left out are the most likely shortcuts of all.
  const wGold = w?.gold && works(L, ordersFrom(L, sol!.gold), 'gold') ? minimise(L, ordersFrom(L, sol!.gold), 'gold') : null;
  if (!o.blind && wGold && (wGold.length < wOrders || wGold.flatMap((x) => x.cmds.filter((c) => c.type === 'pack')).length < itemsOf(sol!.gold).length)) use('gold', { orders: wGold, items: [], home: 0, seconds: 0 });
  if (!o.blind && wGold) use('pass', { orders: minimise(L, wGold, 'pass'), items: [], home: 0, seconds: 0 });
  if (!o.blind && sol && works(L, ordersFrom(L, sol.ordinary), 'pass')) use('pass', { orders: minimise(L, ordersFrom(L, sol.ordinary), 'pass'), items: [], home: 0, seconds: 0 });

  const cap = o.maxOrders ?? Math.max(8, wOrders + 3);
  const go = (shelf: LevelDef['shelf'], seconds: number, seed: number) => {
    const s = new Search(withShelf(L, shelf), { goal: o.goal, seed, maxItems: o.maxItems, maxOrders: cap }), t = performance.now();
    if (wGold && !o.blind) s.plant(wGold);
    const f = s.run(seconds);
    playouts += f.playouts; bestHome = Math.max(bestHome, f.bestHome); spent += performance.now() - t;
    for (const a of f.gold) use('gold', a);
    for (const a of f.pass) use('pass', a);
    return f;
  };
  const seed = o.seed ?? 1, kinds = ITEM_KINDS.filter((k) => def.shelf[k]);
  go(def.shelf, o.seconds * 0.45, seed);
  const cuts: Report['cuts'] = [], share = (o.seconds * 0.55) / Math.max(1, kinds.length);
  for (const k of kinds) {
    const f = go({ ...def.shelf, [k]: def.shelf[k]! - 1 }, share, seed + 1);
    cuts.push({ cut: k, gold: f.gold.length > 0, pass: f.pass.length > 0, playouts: f.playouts });
  }
  const tidy = (list: Answer[], goal: Goal) => list.sort((a, b) => a.items.length - b.items.length || a.orders.length - b.orders.length).map((a) => polish(L, a, goal));
  return {
    id: def.id, written: w ? { items: itemsOf(sol!.gold), orders: wOrders, seconds: w.seconds, ok: w.gold && !w.problem } : null,
    gold: tidy(gold, 'gold'), pass: tidy(pass, 'pass'), cuts, playouts, bestHome, seconds: (performance.now() - t0) / 1000, msPerPlayout: spent / Math.max(1, playouts),
  };
}

export const list = (items: string[]) => (items.length ? [...new Set(items)].map((k) => { const n = items.filter((i) => i === k).length; return n > 1 ? `${n} ${k}` : k; }).join(', ') : 'nothing');
export function load(file: string): Level {
  const p = importLevel(readFileSync(file, 'utf8'));
  if (!p.level) throw new Error(`${file}: ${p.errors.join(' ')}`);
  return compileLevel(p.level);
}
