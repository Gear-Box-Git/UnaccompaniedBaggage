import { bankAt, inPlay, lostCount, slotsFree } from '../sim/sim';
import { Session, type LogEntry } from '../sim/session';
import type { Level } from '../sim/level';
import { ITEM_KINDS, TPS, type Bag, type Command, type Dir, type ItemKind, type SimEvent } from '../sim/types';
import type { GameView } from '../render/view';
import { emit, type Flow } from './bus';

/** One pair of hands. Player 1 is the mouse, touch and keyboard; in co-op player 2 has their own. */
export interface Actor {
  id: number; colour: number;
  /** Bag being pointed at, or -1. */
  bag: number;
  /** Item picked up from the shelf, or null. */
  held: ItemKind | null;
  /** Direction being aimed, which shows the preview. */
  aim: Dir | 0;
  /** Pointer in canvas pixels, or null when choosing with keys. */
  at: { x: number; y: number } | null;
}
export const ACTOR_COLOURS = [0xffd21f, 0x3ee0ff];
const REWIND_SPEEDS = [2, 3, 5, 8];

/** Runs one level: time, orders, and what every input device can ask for. Has no HTML in it. */
export class Play {
  readonly session: Session;
  readonly shelf: ItemKind[];
  readonly actors: Actor[] = [];
  flow: Flow = 'ready';
  fast = false;
  /** Set while the rewind control is held. */
  rewinding = false; private rewindFor = 0;
  private carry = 0; private ended = false; private events: SimEvent[] = [];
  onEnd: () => void = () => {};
  /** Called when an order cannot be carried out, with a reason to show. */
  onDeny: (why: string, bag: number) => void = () => {};
  onOrder: (c: Command) => void = () => {};
  /** Recorded orders being shown back, if this is a replay. */
  private replay: LogEntry[] | null = null;
  timeLimit = true;

  constructor(readonly level: Level, readonly view: GameView, players = 1) {
    this.session = new Session(level);
    this.shelf = ITEM_KINDS.filter((k) => (level.def.shelf[k] ?? 0) > 0);
    for (let i = 0; i < players; i++) this.actors.push({ id: i, colour: ACTOR_COLOURS[i], bag: -1, held: null, aim: 0, at: null });
    view.springOwners = () => this.state.bags.filter((b) => b.open && b.items.includes('spring'));
  }
  get state() { return this.session.state; }

  /* ---- time ---- */
  start() { if (this.flow === 'ready') { this.flow = 'play'; emit('ui', 'resume'); } }
  togglePause() {
    if (this.flow === 'ready') return this.start();
    if (this.flow === 'play' || this.flow === 'fast') { this.flow = 'pause'; emit('ui', 'pause'); } else if (this.flow === 'pause') { this.flow = 'play'; emit('ui', 'resume'); }
  }
  setPaused(p: boolean) { if (p !== (this.flow === 'pause') && this.flow !== 'ready' && this.flow !== 'over') this.togglePause(); }
  holdRewind(on: boolean) {
    if (on === this.rewinding) return;
    this.rewinding = on; this.rewindFor = 0;
    if (on) this.replay = null;
    // Letting go leaves time stopped, so there is a moment to think.
    else if (this.flow !== 'ready') this.flow = this.state.tick === 0 ? 'ready' : 'pause';
  }
  undo() { if (this.session.undo()) { this.ended = false; this.flow = 'pause'; this.view.fx.clearAll(); emit('ui', 'back'); } else emit('ui', 'deny'); }
  restart() { this.session.restart(); this.ended = false; this.flow = 'ready'; this.view.crowd.reset(); this.view.fx.clearAll(); this.actors.forEach((a) => { a.bag = -1; a.held = null; a.aim = 0; }); }
  playBack(log: LogEntry[]) { this.restart(); this.replay = log.slice(); this.flow = 'play'; }
  get replaying() { return this.replay !== null; }

  frame(dt: number, now: number) {
    const s = this.session; this.events.length = 0;
    let rate = 0;
    if (this.rewinding && s.state.tick > 0) {
      this.rewindFor += dt;
      const sp = REWIND_SPEEDS[Math.min(REWIND_SPEEDS.length - 1, Math.floor(this.rewindFor / 1.2))];
      this.carry += Math.min(dt, 0.1) * TPS * sp; const n = Math.floor(this.carry); this.carry -= n;
      if (n) s.rewind(n);
      this.ended = false; rate = -sp; this.flow = 'pause';
    } else if (this.flow === 'play' || this.flow === 'fast') {
      if (this.state.tick === 0 && this.carry > 1) this.carry = 0;
      rate = this.fast ? 4 : 1;
      this.carry += Math.min(dt, 0.1) * TPS * rate;
      let n = Math.floor(this.carry); this.carry -= n;
      while (n-- > 0 && !s.state.over) {
        while (this.replay?.length && this.replay[0].tick <= s.state.tick) s.order(this.replay.shift()!.cmd, this.events);
        s.advance(1, this.events);
      }
      if (this.events.length) { this.view.react(this.events, (id) => this.state.bags[id]); emit('sim', { events: this.events, state: this.state }); }
    }
    if (s.state.over && !this.ended && !this.rewinding) { this.ended = true; this.flow = 'over'; this.actors.forEach((a) => (a.aim = 0)); this.onEnd(); }
    this.marks();
    this.view.render(this.state, dt, now, rate, bankAt(this.level, this.state.tick) / 1000);
    emit('flow', { state: this.state, mode: this.rewinding ? 'rewind' : this.flow === 'play' && this.fast ? 'fast' : this.flow, secondsLeft: s.left, done: !!s.state.over });
  }
  private marks() {
    const m = this.view.crowd.marks; m.clear();
    let shown = false;
    for (const a of this.actors) {
      const b = this.state.bags[a.bag];
      if (!b || !inPlay(b)) { a.bag = -1; a.aim = 0; continue; }
      m.set(b.id, a.colour);
      const items = a.held && slotsFree(b) > 0 ? [...b.items, a.held] : b.items;
      if (items.length && a.aim && !shown) { this.view.preview(this.state, b, a.aim, items); shown = true; }
    }
    if (!shown) this.view.clearPreview();
  }

  /* ---- orders ---- */
  private order(c: Command): boolean {
    if (this.rewinding || this.flow === 'over') return false;
    this.replay = null;
    const ev: SimEvent[] = [], ok = this.session.order(c, ev);
    if (ok) { this.view.react(ev, (id) => this.state.bags[id]); emit('sim', { events: ev, state: this.state }); this.onOrder(c); }
    return ok;
  }
  pack(id: number, item: ItemKind): boolean {
    const b = this.state.bags[id];
    if (!b) return false;
    if (this.order({ type: 'pack', bag: id, item })) return true;
    this.onDeny(!inPlay(b) ? 'He is not here.' : this.state.shelf[item] < 1 ? 'None left on the shelf.' : b.kind === 'trunk' ? 'His two spaces are full.' : 'He already has something.', id);
    emit('ui', 'deny');
    return false;
  }
  flick(id: number, dir: Dir): boolean {
    const b = this.state.bags[id];
    if (!b) return false;
    if (this.order({ type: 'open', bag: id, dir })) return true;
    if (!b.items.length) this.onDeny('He is empty. Give him something first.', id);
    emit('ui', 'deny');
    return false;
  }
  tap(id: number): boolean {
    const b = this.state.bags[id];
    if (!b) return false;
    if (b.open) return this.order({ type: 'close', bag: id });
    this.onDeny(b.items.length ? 'Flick him left or right to open him.' : 'He is empty. Give him something first.', id);
    return false;
  }
  finish(): boolean { return this.order({ type: 'finish' }); }
  get canFinish() { return this.session.passed && !this.state.over && this.flow !== 'ready'; }
  /** Not enough bags left to pass. */
  get hopeless() { return this.state.bags.length - lostCount(this.state) < this.level.def.need; }

  /* ---- choosing without a pointer ---- */
  /** Next bag along, in screen order. */
  cycle(a: Actor, step: 1 | -1, want: (b: Bag) => boolean = () => true) {
    const list = this.state.bags.filter((b) => inPlay(b) && want(b)).sort((p, q) => p.x - q.x || p.y - q.y || p.id - q.id);
    if (!list.length) { a.bag = -1; return; }
    const i = list.findIndex((b) => b.id === a.bag);
    a.bag = list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length].id; a.at = null; emit('ui', 'move');
  }
  /** Nearest bag up, down, left or right of the chosen one. */
  steer(a: Actor, dx: number, dy: number) {
    const from = this.state.bags[a.bag];
    if (!from || !inPlay(from)) return this.cycle(a, 1);
    let best = -1, bd = Infinity;
    for (const b of this.state.bags) {
      if (b === from || !inPlay(b)) continue;
      const x = b.x - from.x, y = b.y - from.y, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
      if (along <= 50) continue;
      const d = along + off * 2.2; if (d < bd) { bd = d; best = b.id; }
    }
    if (best >= 0) { a.bag = best; emit('ui', 'move'); }
  }
}
