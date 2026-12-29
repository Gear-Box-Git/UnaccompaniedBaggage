/**
 * Shared contract for the simulation. Everything else (rendering, UI, audio, editor,
 * tools) talks to the game through these types and the functions in sim.ts.
 *
 * Units: levels are authored in units (1 unit = one bag's width). The simulation works in
 * integers, SUB per unit, and advances in fixed ticks, TPS per second. y points up.
 */
export const SUB = 1000;
export const TPS = 60;

export type Dir = -1 | 1;

export const ITEM_KINDS = ['ladder', 'umbrella', 'spring', 'fan', 'duck', 'balloons', 'cactus', 'magnet', 'clock'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const BAG_KINDS = ['regular', 'little', 'briefcase', 'trunk'] as const;
export type BagKind = (typeof BAG_KINDS)[number];

export const BAG_COLOURS = ['blue', 'red', 'purple', 'cream', 'pink', 'orange', 'yellow', 'teal'] as const;
export type BagColour = (typeof BAG_COLOURS)[number];

export const AREAS = ['checkin', 'belts', 'dutyfree', 'wetfloor', 'rooftop', 'hold'] as const;
export type AreaId = (typeof AREAS)[number];

/* ------------------------------------------------------------------ levels */

export interface BagSpec { kind: BagKind; colour?: BagColour }
/** Bags come out of the hatch one at a time, every `interval` seconds. x is a centre, y a floor height. */
export interface HatchDef { x: number; y: number; dir: Dir; interval: number }
export interface GateDef { x: number; y: number }
/** Water fills x..x+w up to height `surface`. `rise` moves the surface over time (linear between points). */
export interface WaterDef { x: number; w: number; surface: number; bottom?: number; current?: number; rise?: { t: number; surface: number }[] }
/** A rolling block, 1x1, that bags treat as a wall from the side and a floor from above. */
export interface BlockDef { kind: 'trolley' | 'crate'; x: number; y: number }
/** A metal shutter, one unit thick, x is its left cell. Opens while a magnet faces it. */
export interface DoorDef { x: number; y: number; h: number }
export interface DogDef { x: number; y: number }
/** A gust region. Blows at `v` units/s for `on` seconds, rests for `off` seconds, starting after `offset`. */
export interface WindDef { x: number; y: number; w: number; h: number; v: number; on: number; off: number; offset?: number }
/** From second t the plane banks to v: 1 = right side low, -1 = left side low, 0 = level. */
export interface BankDef { t: number; v: number }

/**
 * A callout with a line to a bag (numbered from 1) or a place. Shown while `when` holds and until `until` has happened.
 * Both use script conditions, e.g. "1 x>=7 closed". Bag "packed" is whichever bag the player packed last: `when` then
 * starts with "any", and the line goes to the bag that meets it.
 */
export interface TipDef { text: string; bag?: number | 'packed'; x?: number; y?: number; when?: string; until?: string }

export interface LevelDef {
  format: 1;
  id: string;
  name: string;
  area: AreaId;
  rescue?: boolean;
  /**
   * Rows from top to bottom, all the same length, one character per unit:
   *   .  empty              #  solid
   *   v  vent: solid to everyone but Little ones
   *   k  solid floor with a yellow kerb on its open edges: bags turn round there
   *      unless there is something to step on to
   *   >  belt carrying bags right     <  belt carrying bags left     (slower than a walk)
   *   )  fast belt right              (  fast belt left              (faster than a walk)
   */
  map: string[];
  hatch: HatchDef;
  gate: GateDef;
  bags: BagSpec[];
  need: number;
  /** Seconds until the flight leaves. */
  time: number;
  shelf: Partial<Record<ItemKind, number>>;
  water?: WaterDef[];
  blocks?: BlockDef[];
  doors?: DoorDef[];
  dogs?: DogDef[];
  winds?: WindDef[];
  banks?: BankDef[];
  tips?: TipDef[];
  /** Three, from a nudge to nearly the whole answer. */
  hints?: string[];
  /** Replayable answers in the script language (see script.ts). */
  solutions?: { ordinary: string[]; gold: string[] };
  author?: string;
}

/* ------------------------------------------------------------------- state */

/**
 * queue: still behind the hatch.   walk: standing or walking on something.
 * air: falling, floating or thrown. climb: on a ladder.  float: riding his own duck.
 * ride: a friend on a duck.         carried: in the dog's mouth.  chute: on his way back to the hatch.
 */
export type BagPhase = 'queue' | 'walk' | 'air' | 'climb' | 'float' | 'ride' | 'carried' | 'chute' | 'home' | 'lost';
export type LostReason = 'fall' | 'water' | 'flight' | 'out';

/** What an open ladder is doing. Positions are in SUB. Never mutated once made. */
export type LadderShape =
  | { mode: 'bridge'; x0: number; x1: number; y: number; dir: Dir }
  /** Bags get on at the foot (xf, yb) walking towards `d` and get off on top, and the other way round. */
  | { mode: 'climb'; d: Dir; xf: number; yb: number; yt: number }
  | { mode: 'flop'; dir: Dir };

/** Never mutated once made. */
export interface Throw { x0: number; y0: number; dx: number; up: number; ticks: number; t0: number }

export interface Bag {
  id: number;
  kind: BagKind;
  colour: BagColour;
  phase: BagPhase;
  x: number; y: number; vy: number;
  /** Walking direction. Flicking never changes it. */
  dir: Dir;
  items: ItemKind[];
  open: boolean;
  /** Which way the item came out. */
  openDir: Dir;
  /** Ticks since opened (0 when closed). */
  openFor: number;
  /** Highest point since last supported: falls are measured from here. */
  peak: number;
  frozen: number;
  ladder: LadderShape | null;
  thrown: Throw | null;
  /** climb: ladder owner id, ride: duck owner id, carried: dog index; else -1. */
  host: number;
  /** climb: distance along the ladder from its foot. */
  climb: number;
  /** Index of the block he is standing on, or -1. */
  on: number;
  /** chute: ticks until he comes out again.  little: ticks before he looks for a leader again. */
  timer: number;
  /** x he must drift clear of a ledge to, while starting to fall. */
  slide: number;
  lost: LostReason | null;
  /** Tick he got home or was lost. */
  doneAt: number;
}

export interface Block { kind: 'trolley' | 'crate'; x: number; y: number; vy: number }
export interface Dog { x: number; y: number; home: number; phase: 'sleep' | 'run' | 'carry' | 'back'; target: number; dir: Dir }

export interface SimState {
  tick: number;
  bags: Bag[];
  blocks: Block[];
  /** Per door: open or not. */
  doors: boolean[];
  dogs: Dog[];
  shelf: Record<ItemKind, number>;
  /** null while playing. */
  over: null | 'departed' | 'all-done' | 'finished';
}

/* ---------------------------------------------------------- orders & events */

export type Command =
  | { type: 'pack'; bag: number; item: ItemKind }
  | { type: 'open'; bag: number; dir: Dir }
  | { type: 'close'; bag: number }
  /** Leave now without the rest (only once enough are home). */
  | { type: 'finish' };

export type SimEventType =
  | 'spawn' | 'pack' | 'open' | 'close' | 'turn' | 'land' | 'throw' | 'bonk' | 'climb' | 'splash' | 'thump'
  | 'home' | 'pop' | 'ring' | 'freeze' | 'dogwake' | 'doggrab' | 'dogdrop' | 'dooropen' | 'doorshut' | 'blockland'
  | 'board' | 'ashore' | 'float' | 'bank' | 'gust' | 'over';
export interface SimEvent { type: SimEventType; tick: number; bag: number; x: number; y: number; item?: ItemKind; value?: number }
