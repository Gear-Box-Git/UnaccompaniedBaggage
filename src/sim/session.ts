/**
 * One attempt at a level: the running state, the list of orders, and exact unlimited rewind.
 * Rewind restores a snapshot and replays the same orders, so what you see going backwards
 * is precisely what happened.
 */
import { TPS, type Command, type SimEvent, type SimState } from './types';
import { applyCommand, cloneState, createState, homeCount, step } from './sim';
import type { Level } from './level';

const SNAP = 60;
export interface LogEntry { tick: number; cmd: Command }

export class Session {
  state: SimState;
  log: LogEntry[] = [];
  /** Total ticks taken back this attempt, for the results screen. */
  rewound = 0;
  private snaps: SimState[] = [];
  /** States of the second currently being scrubbed, so that rewinding is cheap. */
  private strip: { from: number; states: SimState[] } | null = null;

  constructor(readonly level: Level, log?: LogEntry[]) {
    this.state = createState(level);
    this.snaps.push(cloneState(this.state));
    if (log) this.log = log.slice();
  }

  /** Gives an order now. Works while paused. */
  order(cmd: Command, events: SimEvent[] = []): boolean {
    const ok = applyCommand(this.level, this.state, cmd, events);
    if (ok) { this.log.push({ tick: this.state.tick, cmd }); this.strip = null; }
    return ok;
  }

  /** Runs n ticks forward. */
  advance(n: number, events: SimEvent[] = []) {
    this.strip = null;
    for (let i = 0; i < n && !this.state.over; i++) {
      step(this.level, this.state, events);
      if (this.state.tick % SNAP === 0) this.snaps[this.state.tick / SNAP] = cloneState(this.state);
    }
  }

  /** Goes back to exactly how things were at `tick` and forgets everything after it. */
  rewindTo(tick: number) {
    const t = Math.max(0, Math.min(tick, this.state.tick));
    // An order given on this very tick is undone too, so that holding rewind while paused does something.
    if (t === this.state.tick && t > 0 && !this.log.some((l) => l.tick === t) && !this.state.over) return;
    this.rewound += this.state.tick - t;
    this.state = cloneState(this.at(t));
    this.log = this.log.filter((l) => l.tick < t);
    this.snaps.length = Math.floor(t / SNAP) + 1;
  }
  rewind(ticks: number) { this.rewindTo(this.state.tick - ticks); }
  /** Back to just before the most recent order. Returns false if there was none. */
  undo(): boolean {
    const last = this.log.at(-1);
    if (!last) return false;
    this.rewindTo(last.tick);
    return true;
  }
  restart() { this.rewindTo(0); this.log = []; this.state = cloneState(this.snaps[0]); }

  private at(tick: number): SimState {
    const from = Math.floor(tick / SNAP);
    if (!this.strip || this.strip.from !== from) {
      const s = cloneState(this.snaps[from]), states = [cloneState(s)];
      // Snapshots are taken before that tick's orders.
      let i = this.log.findIndex((l) => l.tick >= s.tick);
      if (i < 0) i = this.log.length;
      for (let t = s.tick; t < from * SNAP + SNAP; t++) {
        for (; i < this.log.length && this.log[i].tick === t; i++) applyCommand(this.level, s, this.log[i].cmd);
        step(this.level, s);
        if (s.over) break;
        states.push(cloneState(s));
      }
      this.strip = { from, states };
    }
    return this.strip.states[Math.min(tick - from * SNAP, this.strip.states.length - 1)];
  }

  get seconds() { return this.state.tick / TPS; }
  get left() { return Math.max(0, this.level.timeTicks - this.state.tick) / TPS; }
  get home() { return homeCount(this.state); }
  get passed() { return this.home >= this.level.def.need; }
  get gold() { return this.home === this.state.bags.length; }
}
