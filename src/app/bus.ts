import type { Level } from '../sim/level';
import type { SimEvent, SimState } from '../sim/types';
/** Things audio (and anything else that only listens) can hear about. */
export interface Signals {
  /** Simulation events as they happen while time runs forward. */
  sim: { events: SimEvent[]; state: SimState };
  /** Interface sounds. */
  ui: 'move' | 'press' | 'back' | 'grab' | 'drop' | 'deny' | 'hint' | 'pause' | 'resume' | 'star';
  /** Every frame in a level: how time is running, for footsteps, rewind and tension. */
  flow: { state: SimState; mode: Flow; secondsLeft: number; done: boolean; level?: Level };
  screen: string;
  music: string;
}
export type Flow = 'ready' | 'play' | 'fast' | 'pause' | 'rewind' | 'over';
type Fn<T> = (v: T) => void;
const subs: { [K in keyof Signals]?: Fn<Signals[K]>[] } = {};
export function on<K extends keyof Signals>(k: K, f: Fn<Signals[K]>): () => void {
  ((subs[k] ??= []) as Fn<Signals[K]>[]).push(f);
  return () => { const l = subs[k] as Fn<Signals[K]>[]; l.splice(l.indexOf(f), 1); };
}
export function emit<K extends keyof Signals>(k: K, v: Signals[K]) { (subs[k] as Fn<Signals[K]>[] | undefined)?.slice().forEach((f) => f(v)); }
