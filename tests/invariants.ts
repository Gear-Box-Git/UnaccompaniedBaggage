import { cloneState, createState, applyCommand, step } from '../src/sim/sim';
import { Cell, type Level } from '../src/sim/level';
import { BAG_KINDS, ITEM_KINDS, SUB, type Command, type ItemKind, type LevelDef, type SimEvent, type SimState } from '../src/sim/types';

export { rng } from '../tools/search';

/** Everything that must be true of any state of any level, whatever the player did. Returns the first broken rule. */
export function broken(L: Level, S: SimState, events: SimEvent[] = []): string | null {
  for (const b of S.bags) {
    const who = `bag ${b.id + 1} (${b.kind} ${b.phase} ${b.items.join('+')}${b.open ? ' open' : ''}) at ${b.x},${b.y} tick ${S.tick}`;
    for (const k of ['x', 'y', 'vy', 'peak', 'frozen', 'climb', 'timer', 'slide', 'openFor', 'host', 'on', 'doneAt'] as const) if (!Number.isSafeInteger(b[k])) return `${k}=${b[k]} is not whole: ${who}`;
    if (b.dir !== 1 && b.dir !== -1) return `no direction: ${who}`;
    if (b.open && !b.items.length) return `open with nothing in him: ${who}`;
    if (b.open !== b.openFor > 0 && b.openFor !== 0) return `openFor wrong: ${who}`;
    if (!b.open && b.ladder) return `closed with his ladder out: ${who}`;
    if ((b.phase === 'lost') !== (b.lost !== null)) return `lost without a reason: ${who}`;
    if (b.phase === 'home' && b.open) return `home while open: ${who}`;
    if (b.items.length > (b.kind === 'trunk' ? 2 : 1)) return `too many items: ${who}`;
    if (['climb', 'ride', 'carried'].includes(b.phase) !== b.host >= 0) return `host does not match: ${who}`;
    if (b.phase === 'ride' && (S.bags[b.host].phase === 'home' || S.bags[b.host].phase === 'queue')) return `riding nobody: ${who}`;
    if (b.phase === 'home' || b.phase === 'lost' || b.phase === 'queue' || b.phase === 'chute' || b.phase === 'carried') continue;
    if (b.x < 0 || b.x > L.w * SUB || b.y < -3 * SUB || b.y > (L.h + 8) * SUB) return `off the map: ${who}`;
    const c = Math.floor(b.x / SUB), r = Math.floor((b.y + 100) / SUB), cell = r >= 0 && r < L.h ? L.cells[r * L.w + Math.min(c, L.w - 1)] : Cell.Empty;
    if (cell !== Cell.Empty && !(cell === Cell.Vent && b.kind === 'little') && b.phase !== 'climb') return `inside a wall: ${who}`;
    const riders = S.bags.filter((o) => o.phase === 'ride' && o.host === b.id);
    if (riders.length > 1) return `two friends on one duck: ${who}`;
  }
  for (const b of S.blocks) {
    if (![b.x, b.y, b.vy].every(Number.isSafeInteger)) return `block not whole: ${JSON.stringify(b)}`;
    if (b.x < 500 || b.x > L.w * SUB - 500) return `block off the map: ${JSON.stringify(b)}`;
  }
  for (const d of S.dogs) if (!Number.isSafeInteger(d.x) || d.x < 0 || d.x > L.w * SUB || (!S.over && (d.phase === 'carry') !== (d.target >= 0 && S.bags[d.target].phase === 'carried'))) return `dog: ${JSON.stringify(d)}`;
  const n = Object.fromEntries(ITEM_KINDS.map((k) => [k, S.shelf[k]])) as Record<ItemKind, number>;
  for (const b of S.bags) for (const k of b.items) n[k]++;
  for (const e of events) if (e.type === 'pop') n[e.item!]++;
  for (const k of ITEM_KINDS) if (n[k] !== (L.def.shelf[k] ?? 0) || S.shelf[k] < 0) return `${k} not accounted for: ${n[k]} of ${L.def.shelf[k] ?? 0}`;
  return null;
}

export type Log = { tick: number; cmd: Command }[];

export function randomCommand(rand: () => number, bags: number, items: readonly ItemKind[]): Command {
  const bag = Math.floor(rand() * bags), r = rand();
  if (r < 0.4) return { type: 'pack', bag, item: items[Math.floor(rand() * items.length)] };
  if (r < 0.75) return { type: 'open', bag, dir: rand() < 0.5 ? 1 : -1 };
  return { type: 'close', bag };
}

/** Replays orders at their ticks. `each` sees the state before each tick. */
export function replay(L: Level, log: Log, ticks = Infinity, S = createState(L), each?: (s: SimState) => void): SimState {
  let i = log.findIndex((l) => l.tick >= S.tick);
  if (i < 0) i = log.length;
  while (!S.over && S.tick < ticks) {
    each?.(S);
    for (; i < log.length && log[i].tick === S.tick; i++) applyCommand(L, S, log[i].cmd);
    step(L, S);
  }
  return S;
}

export const print = (s: SimState) => JSON.stringify(s);
export { cloneState };

/** Plays random orders and checks every tick. Returns what broke, and the orders for replaying. */
export function rampage(L: Level, rand: () => number, items: readonly ItemKind[], rate = 0.04): { bad: string | null; log: Log; end: SimState; marks: Map<number, string> } {
  const S = createState(L), log: Log = [], ev: SimEvent[] = [], pops: SimEvent[] = [], falling = S.bags.map(() => 0), marks = new Map<number, string>();
  while (!S.over) {
    if (rand() < 0.01) marks.set(S.tick, print(S));
    while (rand() < rate) {
      const cmd = randomCommand(rand, S.bags.length, items), before = S.tick % 16 ? '' : print(S);
      if (applyCommand(L, S, cmd, ev)) log.push({ tick: S.tick, cmd });
      else if (before && print(S) !== before) return { bad: `a refused order changed something: ${JSON.stringify(cmd)}`, log, end: S, marks };
    }
    step(L, S, ev);
    for (const e of ev) if (e.type === 'pop') pops.push(e);
    const bad = broken(L, S, pops);
    if (bad) return { bad, log, end: S, marks };
    for (const b of S.bags) {
      falling[b.id] = b.phase === 'air' && !b.open && !ev.some((e) => e.type === 'throw' && e.bag === b.id) ? falling[b.id] + 1 : 0;
      if (falling[b.id] > 600) return { bad: `falling for ever: bag ${b.id + 1} at ${b.x},${b.y} tick ${S.tick}`, log, end: S, marks };
    }
    ev.length = 0;
  }
  return { bad: null, log, end: S, marks };
}

/** A jumbled but legal level: uneven floors, belts, vents, and any mix of hazards. */
export function jumble(rand: () => number): Partial<LevelDef> & { map: string[] } {
  const W = 12 + Math.floor(rand() * 14), H = 8 + Math.floor(rand() * 6), pick = <X,>(a: readonly X[]) => a[Math.floor(rand() * a.length)];
  const tops: number[] = [];
  for (let c = 0, h = 1 + Math.floor(rand() * 4); c < W; c++) { if (rand() < 0.25) h = rand() < 0.2 ? 0 : 1 + Math.floor(rand() * 5); tops.push(c < 3 || c === W - 2 ? Math.max(1, h) : h); }
  const g = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  for (let c = 0; c < W; c++) for (let y = 0; y < tops[c]; y++) g[H - 1 - y][c] = y === tops[c] - 1 && rand() < 0.35 ? pick([...'><)(kv']) : '#';
  if (rand() < 0.4) for (let c = 3 + Math.floor(rand() * 5), y = 5 + Math.floor(rand() * 2); c < W - 2 && rand() < 0.85; c++) if (tops[c] < y - 1) g[H - 1 - y][c] = pick([...'###kv>']);
  const inside = () => 4 + Math.floor(rand() * (W - 6)), n = (lo: number, hi: number) => Number((lo + rand() * (hi - lo)).toFixed(1)), dog = inside(), door = inside();
  return {
    map: g.map((r) => r.join('')), bags: Array.from({ length: 5 }, () => ({ kind: pick(BAG_KINDS) })),
    hatch: { x: 1.5, y: tops[1], dir: 1, interval: 1 }, gate: { x: W - 1.5, y: tops[W - 2] }, time: 30,
    ...(rand() < 0.6 ? { water: [{ x: Math.floor(rand() * W * 0.6), w: 2 + Math.floor(rand() * 10), surface: n(0, 5), ...(rand() < 0.4 ? { current: n(-2, 2) } : {}), ...(rand() < 0.4 ? { rise: [{ t: 5, surface: n(0, 7) }, { t: 20, surface: n(0, 7) }] } : {}) }] } : {}),
    ...(rand() < 0.5 ? { blocks: Array.from({ length: 1 + Math.floor(rand() * 3) }, () => { const c = inside(); return { kind: pick(['trolley', 'crate'] as const), x: c + 0.5, y: Math.min(H, tops[c] + Math.floor(rand() * 2)) }; }) } : {}),
    ...(rand() < 0.3 ? { doors: [{ x: door, y: tops[door], h: 1 + Math.floor(rand() * 4) }] } : {}),
    ...(rand() < 0.3 && tops[dog] ? { dogs: [{ x: dog + 0.5, y: tops[dog] }] } : {}),
    ...(rand() < 0.4 ? { winds: [{ x: 0, y: 0, w: W, h: H, v: n(-3, 3), on: 3, off: 2 }] } : {}),
    ...(rand() < 0.4 ? { banks: [{ t: 3, v: pick([1, -1, 0.5]) }, { t: 12, v: pick([1, -1, 0]) }] } : {}),
  };
}
