/**
 * A tiny language for written answers, used by tests, hints and level design.
 * Lines run in order. Bags are numbered from 1 in the order they leave the hatch.
 *
 *   pack 2 ladder         open 1 right        close 1        finish
 *   wait 1 x>=9.5 ground  wait until bag 1 meets every condition
 *   wait home>=3          wait until three are home
 *   after 1.5             wait 1.5 seconds
 *   # comment
 *
 * Conditions: x>=N x<=N y>=N y<=N, right left (walking direction), out (has left the hatch),
 * ground air climb float ride home lost open closed frozen docked packed (has an item).
 * "any packed" is true once some bag meets every condition: handy for tips.
 * "any open y>=5 and home>=4" needs both halves to be true.
 * "wait a|b ..." is not supported on purpose: answers should be simple.
 */
import { ITEM_KINDS, SUB, TPS, type Bag, type Command, type ItemKind, type SimEvent, type SimState } from './types';
import { applyCommand, createState, dock, homeCount, inPlay, lostCount, step } from './sim';
import type { Level } from './level';

export type ScriptLine =
  | { kind: 'do'; cmd: Command; text: string }
  | { kind: 'wait'; test: (s: SimState, L: Level) => boolean; text: string }
  | { kind: 'after'; ticks: number; text: string };

function bagTest(cond: string): (b: Bag, s: SimState, L: Level) => boolean {
  const m = /^([xy])(>=|<=)(-?\d+(?:\.\d+)?)$/.exec(cond);
  if (m) {
    const n = Math.round(Number(m[3]) * SUB), axis = m[1] as 'x' | 'y', ge = m[2] === '>=';
    return (b) => inPlay(b) && (ge ? b[axis] >= n : b[axis] <= n);
  }
  switch (cond) {
    case 'right': return (b) => b.dir === 1;
    case 'left': return (b) => b.dir === -1;
    case 'out': return (b) => b.phase !== 'queue' && b.phase !== 'chute';
    case 'ground': return (b) => b.phase === 'walk';
    case 'air': case 'climb': case 'float': case 'ride': case 'home': case 'lost': return (b) => b.phase === cond;
    case 'open': return (b) => b.open;
    case 'closed': return (b) => !b.open;
    case 'packed': return (b) => b.items.length > 0;
    case 'frozen': return (b) => b.frozen > 0;
    case 'docked': return (b, s, L) => b.phase === 'float' && dock(L, s, b, b.openDir) !== null;
  }
  throw new Error(`Unknown condition "${cond}"`);
}

/** Turns "1 x>=7 closed" or "home>=3" into a test. Throws on nonsense. */
export function parseCondition(text: string): (s: SimState, L: Level) => boolean {
  const parts = text.split(/\s+and\s+/);
  if (parts.length > 1) { const all = parts.map(parseCondition); return (s, L) => all.every((t) => t(s, L)); }
  const a = text.trim().split(/\s+/), c = /^(home|lost)>=(\d+)$/.exec(a[0] ?? '');
  if (c) { const n = Number(c[2]), f = c[1] === 'home' ? homeCount : lostCount; return (s) => f(s) >= n; }
  const i = Number(a[0]) - 1, tests = a.slice(1).map(bagTest);
  if (a[0] === 'any' && tests.length) return (s, L) => s.bags.some((b) => tests.every((t) => t(b, s, L)));
  if (!Number.isInteger(i) || i < 0) throw new Error(`Bad bag number in "${text}"`);
  if (!tests.length) throw new Error(`Nothing to wait for in "${text}"`);
  return (s, L) => { if (!s.bags[i]) throw new Error(`No bag ${i + 1}`); return tests.every((t) => t(s.bags[i], s, L)); };
}

export function parseScript(lines: string[]): ScriptLine[] {
  const out: ScriptLine[] = [];
  for (const raw of lines) {
    const text = raw.replace(/#.*/, '').trim();
    if (!text) continue;
    const [verb, ...a] = text.split(/\s+/);
    const bag = () => { const n = Number(a[0]); if (!Number.isInteger(n) || n < 1) throw new Error(`Bad bag number in "${text}"`); return n - 1; };
    if (verb === 'pack') {
      if (!ITEM_KINDS.includes(a[1] as ItemKind)) throw new Error(`Unknown item in "${text}"`);
      out.push({ kind: 'do', text, cmd: { type: 'pack', bag: bag(), item: a[1] as ItemKind } });
    } else if (verb === 'open') {
      if (a[1] !== 'left' && a[1] !== 'right') throw new Error(`Say left or right in "${text}"`);
      out.push({ kind: 'do', text, cmd: { type: 'open', bag: bag(), dir: a[1] === 'left' ? -1 : 1 } });
    } else if (verb === 'close') out.push({ kind: 'do', text, cmd: { type: 'close', bag: bag() } });
    else if (verb === 'finish') out.push({ kind: 'do', text, cmd: { type: 'finish' } });
    else if (verb === 'after') {
      const n = Number(a[0]);
      if (!(n >= 0)) throw new Error(`Bad time in "${text}"`);
      out.push({ kind: 'after', text, ticks: Math.round(n * TPS) });
    } else if (verb === 'wait') out.push({ kind: 'wait', text, test: parseCondition(a.join(' ')) });
    else throw new Error(`Unknown line "${text}"`);
  }
  return out;
}

export interface RunResult {
  home: number; lost: number; total: number; need: number; passed: boolean; gold: boolean;
  /** Seconds until the last bag got home (or the end). */
  seconds: number;
  state: SimState;
  /** Every order given, with its tick. */
  log: { tick: number; cmd: Command }[];
  /** First thing that went wrong, if any. */
  problem: string | null;
  events: SimEvent[];
}

/** Plays a written answer without a screen. `delay` ticks are added before order number `delayAt` (or every order if -1). */
export function runScript(L: Level, lines: string[], opts: { delay?: number; delayAt?: number; keepEvents?: boolean; onTick?: (s: SimState) => void } = {}): RunResult {
  const script = parseScript(lines), S = createState(L), log: RunResult['log'] = [], events: SimEvent[] = [];
  let i = 0, hold = 0, orders = 0, delayed = false, problem: string | null = null;
  while (!S.over) {
    while (i < script.length && !problem) {
      const l = script[i];
      if (l.kind === 'after') { if (hold < l.ticks) { hold++; break; } hold = 0; i++; continue; }
      if (l.kind === 'wait') { if (!l.test(S, L)) break; i++; continue; }
      if (opts.delay && !delayed && l.cmd.type !== 'pack' && (opts.delayAt === -1 || opts.delayAt === orders)) {
        if (hold < opts.delay) { hold++; break; }
        hold = 0; delayed = true;
      }
      delayed = false;
      if (!applyCommand(L, S, l.cmd, events)) problem = `Line ${i + 1} "${l.text}" could not be done at ${(S.tick / TPS).toFixed(2)}s (bag is ${l.cmd.type === 'finish' ? '-' : describe(S.bags[l.cmd.bag])})`;
      log.push({ tick: S.tick, cmd: l.cmd });
      if (l.cmd.type !== 'pack') orders++;
      i++;
    }
    if (!opts.keepEvents) events.length = 0;
    step(L, S, events);
    opts.onTick?.(S);
  }
  while (i < script.length && script[i].kind === 'wait' && (script[i] as { test: (s: SimState, L: Level) => boolean }).test(S, L)) i++;
  if (!problem && i < script.length) problem = `Stopped at line ${i + 1} "${script[i].text}": it never happened`;
  const home = homeCount(S), total = S.bags.length;
  const last = S.bags.reduce((t, b) => (b.phase === 'home' ? Math.max(t, b.doneAt) : t), 0);
  return { home, lost: lostCount(S), total, need: L.def.need, passed: home >= L.def.need, gold: home === total, seconds: last / TPS, state: S, log, problem, events };
}

export function describe(b: Bag | undefined): string {
  if (!b) return 'missing';
  return `${b.phase} x=${(b.x / SUB).toFixed(2)} y=${(b.y / SUB).toFixed(2)} ${b.dir > 0 ? 'right' : 'left'}${b.open ? ' open' : ''}${b.items.length ? ` [${b.items.join('+')}]` : ''}${b.lost ? ` ${b.lost}` : ''}`;
}
