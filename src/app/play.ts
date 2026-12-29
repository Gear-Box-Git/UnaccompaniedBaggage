import { applyCommand, bankAt, cloneState, homeCount, inPlay, lostCount, step } from '../sim/sim';
import { runScript } from '../sim/script';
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
/** Seconds before the flight leaves when everything turns tense, and running fast stops by itself. */
export const PANIC = 10;
const NO_CLOCK = 36000 * TPS;
/** Rewinding starts gently and gathers speed: 1.5x at first, 16x after about four seconds. */
const rewindSpeed = (held: number) => Math.min(16, 1.5 * Math.exp(held * 0.58));

/** Runs one level: time, orders, and what every input device can ask for. Has no HTML in it. */
export class Play {
  readonly session: Session;
  readonly shelf: ItemKind[];
  readonly actors: Actor[] = [];
  flow: Flow = 'ready';
  fast = false;
  /** Set while the rewind control is held. */
  rewinding = false; private rewindFor = 0;
  private carry = 0; private ended = false;
  /** What rewinding has taken back, kept until something new happens, so that the time bar can go forward again. */
  future: { log: LogEntry[]; tick: number } | null = null;
  /** A rewind that runs by itself to a chosen moment. */
  private fly: { from: number; to: number; t: number; dur: number; keep: Command[] } | null = null;
  scrubbing = false;
  private events: SimEvent[] = [];
  onEnd: () => void = () => {};
  /** Called when an order cannot be carried out, with a reason to show. */
  onDeny: (why: string, bag: number) => void = () => {};
  /** How to open a bag on the device in use. */
  openWords = 'Flick him left or right to open him.';
  onOrder: (c: Command) => void = () => {};
  /** Recorded orders being shown back, if this is a demonstration. No orders can be given during one. */
  private replay: LogEntry[] | null = null;
  /** How long the flight really waits. */
  private readonly realTicks: number;

  constructor(readonly level: Level, readonly view: GameView, players = 1, /** The flight waits: no clock is shown. */ public noClock = false) {
    this.realTicks = level.timeTicks; this.setClock(!noClock);
    this.session = new Session(level);
    this.shelf = ITEM_KINDS.filter((k) => (level.def.shelf[k] ?? 0) > 0);
    for (let i = 0; i < players; i++) this.actors.push({ id: i, colour: ACTOR_COLOURS[i], bag: -1, held: null, aim: 0, at: null });
    view.springOwners = () => this.state.bags.filter((b) => b.open && b.items.includes('spring'));
  }
  get state() { return this.session.state; }

  /* ---- time ---- */
  /** With the clock off the flight waits, except while an answer is shown: those were written against the real time. */
  setClock(on: boolean) { this.noClock = !on; this.level.timeTicks = on || this.replay ? this.realTicks : NO_CLOCK; }
  /** The orders of a written answer, worked out with the real flight time. */
  answer(which: 'gold' | 'ordinary'): LogEntry[] { return runScript({ ...this.level, timeTicks: this.realTicks }, this.level.def.solutions?.[which] ?? []).log; }
  start() { if (this.flow === 'ready') { this.flow = 'play'; emit('ui', 'resume'); } }
  togglePause() {
    if (this.busy) return;
    if (this.flow === 'ready') return this.start();
    if (this.flow === 'play' || this.flow === 'fast') { this.flow = 'pause'; emit('ui', 'pause'); } else if (this.flow === 'pause') { this.flow = 'play'; emit('ui', 'resume'); }
  }
  setPaused(p: boolean) { if (p !== (this.flow === 'pause') && this.flow !== 'ready' && this.flow !== 'over') this.togglePause(); }
  /** Time is being moved by hand or by itself. */
  get busy() { return this.rewinding || this.scrubbing || this.fly !== null; }
  get goingBack() { return this.rewinding || this.fly !== null; }
  private remember() { this.future ??= { log: this.session.log.slice(), tick: this.state.tick }; }
  holdRewind(on: boolean) {
    if (on === this.rewinding || this.replay) return;
    if (on && this.state.tick === 0) { emit('ui', 'deny'); return; }
    this.rewinding = on; this.rewindFor = 0; this.fly = null;
    if (on) this.remember();
    // Letting go leaves time stopped, so there is a moment to think.
    else this.settle();
  }
  /** Lets go of time, however it was being moved. A rewind that runs by itself goes straight to where it was heading. */
  letGo() { this.holdRewind(false); this.scrubEnd(); if (this.fly) this.land(this.fly); }
  private land(f: { to: number; keep: Command[] }) { this.session.rewindTo(f.to); f.keep.forEach((c) => this.session.order(c)); this.fly = null; this.settle(); }
  private settle() { this.ended = false; this.flow = this.state.tick === 0 ? 'ready' : 'pause'; this.actors.forEach((a) => (a.aim = 0)); }
  /** Rewinds by itself to a moment and stops there. */
  rewindTo(tick: number, keep: Command[] = []) {
    if (this.replay) return;
    this.remember(); this.rewinding = false;
    const to = Math.max(0, Math.min(tick, this.state.tick)), dist = (this.state.tick - to) / TPS;
    this.fly = { from: this.state.tick, to, t: 0, dur: Math.max(0.3, Math.min(2.4, 0.3 + dist / 12)), keep };
  }
  undo() {
    const last = this.session.log.at(-1);
    if (!last || this.replay || this.busy) { if (!last) this.onDeny('Nothing to undo yet.', -1); emit('ui', 'deny'); return; }
    // Orders given at the same moment, while paused, are undone one by one.
    this.rewindTo(last.tick, this.session.log.filter((l) => l !== last && l.tick === last.tick).map((l) => l.cmd)); emit('ui', 'back');
  }

  /* ---- the time bar ---- */
  scrubStart() { if (this.replay || this.state.tick === 0 && !this.future) return false; this.remember(); this.fly = null; this.rewinding = false; this.scrubbing = true; return true; }
  /** Moves to any moment of this attempt, back or forward again. */
  scrub(tick: number) {
    const f = this.future; if (!f || !this.scrubbing) return;
    const s = this.session, t = Math.max(0, Math.min(Math.round(tick), f.tick));
    if (t < s.state.tick) { s.rewindTo(t); return; }
    let i = s.log.length;
    for (;;) {
      while (i < f.log.length && (f.log[i].tick < t || t === f.tick) && f.log[i].tick === s.state.tick) s.order(f.log[i++].cmd);
      if (s.state.tick >= t || s.state.over) break;
      s.advance(Math.min(t, i < f.log.length ? Math.max(f.log[i].tick, s.state.tick + 1) : t) - s.state.tick);
    }
  }
  scrubEnd() { if (!this.scrubbing) return; this.scrubbing = false; this.settle(); if (this.state.over) { this.ended = false; this.flow = 'over'; } }

  restart() { this.session.restart(); this.ended = false; this.flow = 'ready'; this.fast = false; this.fly = null; this.future = null; this.rewinding = this.scrubbing = false; this.replay = null; this.setClock(!this.noClock); this.view.crowd.reset(); this.view.fx.clearAll(); this.actors.forEach((a) => { a.bag = -1; a.held = null; a.aim = 0; }); }
  playBack(log: LogEntry[]) { this.restart(); this.replay = log.slice(); this.setClock(!this.noClock); this.flow = 'play'; }
  get replaying() { return this.replay !== null; }

  frame(dt: number, now: number) {
    const s = this.session; this.events.length = 0;
    let rate = 0;
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / f.dur);
      const k = f.t < 0.5 ? 2 * f.t * f.t : 1 - (2 - 2 * f.t) ** 2 / 2, to = f.t >= 1 ? f.to : Math.max(f.to, Math.round(f.from + (f.to - f.from) * k));
      if (f.t < 1 && to < s.state.tick) s.rewindTo(to);
      this.flow = 'pause'; rate = -6;
      if (f.t >= 1) this.land(f);
    } else if (this.scrubbing) this.flow = 'pause';
    else if (this.rewinding) {
      this.rewindFor += dt;
      const sp = rewindSpeed(this.rewindFor);
      this.carry += Math.min(dt, 0.1) * TPS * sp; const n = Math.floor(this.carry); this.carry -= n;
      if (n && s.state.tick > 0) s.rewind(n);
      this.ended = false; rate = s.state.tick > 0 ? -sp : 0; this.flow = 'pause';
      // There is nothing before the start, so the button has done its work.
      if (s.state.tick === 0) this.holdRewind(false);
    } else if (this.flow === 'play' || this.flow === 'fast') {
      if (this.state.tick === 0 && this.carry > 1) this.carry = 0;
      rate = this.fast ? 4 : 1; this.future = null;
      this.carry += Math.min(dt, 0.1) * TPS * rate;
      let n = Math.floor(this.carry); this.carry -= n;
      while (n-- > 0 && !s.state.over) {
        while (this.replay?.length && this.replay[0].tick <= s.state.tick) s.order(this.replay.shift()!.cmd, this.events);
        s.advance(1, this.events);
        // The last seconds are for deciding, so they come at their own pace. Fast can be pressed again.
        if (this.fast && !this.replay && !this.noClock && s.state.tick === this.level.timeTicks - PANIC * TPS) { this.fast = false; this.carry = n = 0; }
      }
      if (this.events.length) { this.view.react(this.events, (id) => this.state.bags[id]); emit('sim', { events: this.events, state: this.state }); }
    }
    if (s.state.over && !this.ended && !this.busy) { this.ended = true; this.flow = 'over'; this.actors.forEach((a) => { a.aim = 0; a.held = null; }); this.onEnd(); }
    this.marks();
    this.view.render(this.state, dt, now, rate, bankAt(this.level, this.state.tick) / 1000);
    emit('flow', { state: this.state, mode: this.goingBack ? 'rewind' : this.flow === 'play' && this.fast ? 'fast' : this.flow, secondsLeft: this.noClock ? 999 : s.left, done: !!s.state.over, level: this.level });
  }
  private marks() {
    const m = this.view.crowd.marks; m.clear();
    for (const a of this.actors) {
      const b = this.state.bags[a.bag];
      if (!b || !inPlay(b)) { a.bag = -1; a.aim = 0; this.view.clearPreview(a.id); continue; }
      m.set(b.id, a.colour);
      if (b.items.length && a.aim) this.view.preview(this.state, b, a.aim, b.items, a.id); else this.view.clearPreview(a.id);
    }
  }

  /* ---- orders ---- */
  private order(c: Command): boolean {
    if (this.busy || this.flow === 'over') return false;
    if (this.replay) { this.onDeny('Just watching for now.', -1); return false; }
    const ev: SimEvent[] = [], ok = this.session.order(c, ev);
    if (ok) { this.future = null; this.view.react(ev, (id) => this.state.bags[id]); emit('sim', { events: ev, state: this.state }); this.onOrder(c); }
    return ok;
  }
  pack(id: number, item: ItemKind): boolean {
    const b = this.state.bags[id];
    if (!b || this.busy || this.replay) return false;
    if (this.order({ type: 'pack', bag: id, item })) return true;
    this.onDeny(!inPlay(b) ? 'He is not here.' : this.state.shelf[item] < 1 ? 'None left on the shelf.' : b.kind === 'trunk' ? 'His two spaces are full.' : 'He already has something.', id);
    emit('ui', 'deny');
    return false;
  }
  flick(id: number, dir: Dir): boolean {
    const b = this.state.bags[id];
    if (!b || this.busy || this.replay) return false;
    if (this.order({ type: 'open', bag: id, dir })) return true;
    this.onDeny(inPlay(b) ? 'He is empty. Give him something first.' : 'He is not here.', id);
    emit('ui', 'deny');
    return false;
  }
  tap(id: number): boolean {
    const b = this.state.bags[id];
    if (!b || this.busy || this.replay) return false;
    if (b.open) return this.order({ type: 'close', bag: id });
    this.onDeny(b.items.length ? this.openWords : 'He is empty. Give him something first.', id);
    return false;
  }
  finish(): boolean { return this.order({ type: 'finish' }); }
  get canFinish() { return this.session.passed && !this.state.over && this.flow !== 'ready' && !this.replay; }
  /** How many of an item can still be picked up by someone who is not already holding one. */
  spare(k: ItemKind, me?: Actor) { return this.state.shelf[k] - this.actors.filter((a) => a !== me && a.held === k).length; }
  /** Bags standing open while the flight is about to go. */
  get openBags() { return this.state.bags.filter((b) => b.open && inPlay(b)); }
  closeAll() { for (const b of this.openBags) this.order({ type: 'close', bag: b.id }); }
  private tried = { key: '', made: [] as number[] };
  /** Which of the open bags would get home in time if all of them were closed this very moment. Tried out on a copy, so it is never a guess. */
  get runners(): number[] {
    const { level: L, state: S } = this, still = this.flow === 'pause', key = `${still ? S.tick : Math.floor(S.tick / 15)}|${still}|${this.session.log.length}`;
    if (key === this.tried.key) return this.tried.made;
    const end = (close: boolean) => { const s = cloneState(S); if (close) for (const b of this.openBags) applyCommand(L, s, { type: 'close', bag: b.id }); while (!s.over) step(L, s); return s; };
    // While time runs, half a second is kept back for the hand on the button.
    const run = end(true), last = L.timeTicks - (still ? 0 : TPS / 2), made = this.openBags.filter((b) => run.bags[b.id].phase === 'home' && run.bags[b.id].doneAt <= last).map((b) => b.id);
    // Not worth it either if somebody else was counting on what he holds out.
    this.tried = { key, made: made.length && homeCount(run) > homeCount(end(false)) ? made : [] };
    return this.tried.made;
  }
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
    if (best >= 0) { a.bag = best; a.at = null; emit('ui', 'move'); } else this.cycle(a, dx + dy < 0 ? -1 : 1);
  }
}
