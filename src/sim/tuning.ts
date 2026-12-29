import { SUB, type BagKind } from './types';

/** Every tunable number in the simulation. Speeds are SUB per tick (20 = 1.2 units a second). */
export const T = {
  gravity: 5,
  terminal: 300,
  safeFall: 3 * SUB,

  ladderSpan: 4 * SUB,
  /** How far from an edge or wall the ladder's owner may stand. */
  ladderReach: 1600,

  umbrellaFall: 25,

  springAlong: 5 * SUB, springUp: 3 * SUB, springTicks: 70,
  springHeavyAlong: 2 * SUB, springHeavyUp: SUB, springHeavyTicks: 44,

  fanRange: 6 * SUB, fanPush: 30, fanBelow: 500, fanAbove: 3 * SUB,

  duckPaddle: 20, duckHalf: 900, duckDeck: 500, duckHop: 1600, duckDock: 400, stepUp: 600,
  /** Water this far above the floor carries a walking bag off. */
  drownDepth: 400,
  /** A friend stays aboard at a bank that will be under water within this many ticks. */
  duckLook: 300,

  balloonRise: 20, balloonRiseHeavy: 10, balloonHeadroom: 2 * SUB,

  cactusReach: 700, cactusPopX: 1000, cactusPopBelow: 1000, cactusPopAbove: 1800,

  magnetRange: 6 * SUB, magnetHigh: 1500, magnetTrolley: 25, magnetBriefcase: 45, magnetHold: 900,

  clockRadius: 4 * SUB, clockTicks: 300,
  dogHears: 8 * SUB, dogRun: 50, dogCarry: 34, chuteTicks: 90,

  beltSlow: 10, beltFast: 30,
  bankPush: 8, bankBlock: 16, bankFloat: 15, bankRamp: 90,

  followRange: 6 * SUB, followClose: 700, followJog: 27, followPause: 90,

  gateHalf: 300,
  firstBag: 60,
} as const;

export const BAG: Record<BagKind, { speed: number; half: number; height: number; slots: number; metal: boolean; heavy: boolean }> = {
  regular: { speed: 20, half: 450, height: 950, slots: 1, metal: false, heavy: false },
  little: { speed: 20, half: 280, height: 600, slots: 1, metal: false, heavy: false },
  briefcase: { speed: 32, half: 480, height: 800, slots: 1, metal: true, heavy: false },
  trunk: { speed: 12, half: 650, height: 1400, slots: 2, metal: false, heavy: true },
};
