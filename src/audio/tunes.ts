/**
 * The tunes, all written for this game. Melodies are in eighths, bars split by "|", with one or two chords a bar.
 * Each area has its own key, metre and walk; the title tune comes back in the scenes.
 */
import { arrange, type Tune, type TuneDef } from './score';

const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];

const HOME_A = {
  ch: 'G | B7/f# | Em7 | G7/d | C6 | Cm6 | G/b E7 | Am7 D7',
  mel: `d5:3 b4:1 g4:2 a4:1 b4:1 | d#5:3 b4:1 a4:3 -:1 | e5:3 b4:1 g4:2 b4:1 d5:1 | f5:3 d5:1 b4:3 -:1
    | e5:2 g5:2 e5:1 d5:1 c5:2 | eb5:2 g5:2 eb5:1 c5:1 a4:2 | b4:2 d5:2 e5:1 d5:1 b4:1 g#4:1 | a4:2 c5:2 f#4:2 a4:2`,
};
const HOME_Z = {
  ch: 'G | B7/f# | Em7 | G7/d | C6 | Cm6 | G/d D7 | G6',
  mel: `d5:3 b4:1 g4:2 a4:1 b4:1 | d#5:2 f#5:1 d#5:1 b4:3 -:1 | e5:3 g5:1 e5:2 b4:1 d5:1 | f5:3 d5:1 b4:2 d5:2
    | e5:2 g5:2 a5:1 g5:1 e5:2 | eb5:2 g5:2 eb5:1 c5:1 a4:2 | d5:2 b4:1 d5:1 c5:2 a4:1 f#4:1 | g4:5 -:3`,
};
const HOME_B = {
  ch: 'Cmaj7 | Bm7 | Am7 | Gmaj7 | C#m7b5 | F#7 | Bm7 E7 | Am7 D7',
  mel: `e5:1 g5:3 e5:1 c5:1 b4:2 | d5:1 f#5:3 d5:1 b4:1 a4:2 | c5:1 e5:3 c5:1 a4:1 g4:2 | b4:6 -:2
    | e5:1 g5:3 e5:1 c#5:1 b4:2 | a#4:2 c#5:1 e5:3 f#5:2 | d5:3 b4:1 g#4:2 b4:2 | c5:3 a4:1 f#4:2 a4:1 c5:1`,
};
const ARRIVE = {
  ch: 'G | Em7 | Cmaj7 | D7 | Bm7 | Em7 | Am7 D7 | G',
  mel: `g4:2 b4:2 d5:3 e5:1 | d5:2 b4:2 g4:4 | c5:2 e5:2 g5:3 e5:1 | f#5:3 e5:1 d5:4
    | d5:2 f#5:2 a5:3 f#5:1 | g5:2 e5:2 b4:4 | c5:2 e5:1 d5:1 c5:1 a4:1 f#4:2 | g4:6 -:2`,
};

export const TUNE_DEFS = {
  /** Everything Carries On. Warm and unhurried, over a bass that walks down the stairs. */
  title: {
    bpm: 104, beats: 4, swing: 0.6, style: 'stroll', key: 7, scale: MAJOR, wet: 0.2, gain: 1,
    parts: { A: HOME_A, Z: HOME_Z, B: HOME_B, E: ARRIVE },
    form: [
      { s: 'A', lead: 'clarinet', busy: 0 }, { s: 'Z', lead: 'clarinet', harm: 'vibes', busy: 1 }, { s: 'B', lead: 'vibes', busy: 1 }, { s: 'Z', lead: 'clarinet', harm: 'trumpet', busy: 2 },
      { s: 'E', lead: 'marimba', harm: 'vibes', busy: 0 }, { s: 'A', lead: 'trumpet', busy: 1 }, { s: 'B', lead: 'clarinet', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 },
    ],
  },
  /** Twenty Kilos, No More. A jaunty stroll with a hop in every other step. */
  checkin: {
    bpm: 112, beats: 4, swing: 0.62, style: 'stroll', key: 5, scale: MAJOR, wet: 0.14, gain: 1,
    parts: {
      A: {
        ch: 'F6 | D7 | Gm7 | C7 | F6 | Bb6 | F/c D7 | Gm7 C7',
        mel: `c5:1 a4:1 c5:1 d5:2 c5:1 a4:2 | f#4:2 a4:1 c5:2 a4:1 f#4:2 | g4:1 bb4:1 d5:1 f5:2 d5:1 bb4:2 | e4:2 g4:1 bb4:2 g4:1 e4:1 -:1
          | f4:1 a4:1 c5:1 f5:3 e5:1 d5:1 | d5:1 bb4:1 d5:1 g5:3 f5:1 d5:1 | c5:2 a4:1 c5:1 d5:2 c5:1 f#4:1 | g4:1 a4:1 bb4:1 b4:1 c5:2 -:2`,
      },
      Z: {
        ch: 'F6 | D7 | Gm7 | C7 | F6 | Bb6 | F/c C7 | F6',
        mel: `c5:1 a4:1 c5:1 d5:1 -:1 c5:1 a4:1 g4:1 | f#4:1 g4:1 a4:1 c5:2 a4:1 d5:2 | d5:1 bb4:1 d5:1 f5:2 d5:1 g5:2 | e5:1 d5:1 c5:1 bb4:2 g4:1 e4:1 -:1
          | f4:1 a4:1 c5:1 f5:2 c5:1 a5:2 | g5:1 f5:1 d5:1 bb4:2 d5:1 g5:1 f5:1 | c5:1 f5:1 a4:1 c5:1 bb4:1 d5:1 g4:1 e4:1 | f4:2 c4:1 f4:1 -:4`,
      },
      B: {
        ch: 'Bb6 | Bdim7 | F/c | D7 | G7 | G7 | C7 | C7',
        mel: `f5:3 d5:1 bb4:3 -:1 | ab4:1 b4:1 d5:1 f5:2 d5:1 ab4:2 | a4:3 c5:1 f5:3 -:1 | f#5:1 e5:1 d5:1 c5:2 a4:1 f#4:2
          | g4:3 b4:1 d5:3 f5:1 | e5:1 d5:1 b4:1 g4:2 a4:1 b4:2 | c5:1 -:1 c5:1 d5:1 e5:1 -:1 e5:1 f5:1 | g5:2 e5:1 c5:1 bb4:1 g4:1 e4:1 -:1`,
      },
      C: {
        ch: 'Dm | A7/c# | Dm7/c | G7/b | Gm/bb | F/a | G7 | C7',
        mel: `a4:2 d5:2 f5:3 e5:1 | e5:2 c#5:2 a4:4 | a4:2 c5:2 f5:3 d5:1 | d5:2 b4:2 g4:4
          | g4:2 bb4:2 d5:3 g5:1 | f5:3 c5:1 a4:3 c5:1 | b4:1 d5:1 g5:1 f5:2 d5:1 b4:2 | c5:4 e5:1 d5:1 bb4:1 g4:1`,
      },
    },
    form: [
      { s: 'A', lead: 'clarinet', busy: 1 }, { s: 'Z', lead: 'clarinet', harm: 'piano', busy: 1 }, { s: 'B', lead: 'trumpet', busy: 2 }, { s: 'Z', lead: 'piano', harm: 'clarinet', busy: 2 },
      { s: 'C', lead: 'vibes', busy: 0 }, { s: 'A', lead: 'marimba', harm: 'pizz', busy: 0 }, { s: 'B', lead: 'clarinet', harm: 'trumpet', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 },
    ],
  },
  /** Please Mind the Machinery. A shuffle on cogs, three and three and two. */
  belts: {
    bpm: 126, beats: 4, swing: 0.58, style: 'shuffle', key: 2, scale: MINOR, wet: 0.12, gain: 1,
    parts: {
      A: {
        ch: 'Dm7 | Dm7 | G7 | G7 | Dm7 | Dm7 | Bb7 A7 | Dm7',
        mel: `d5:1 -:1 f5:1 d5:1 -:1 a4:1 c5:2 | d5:1 -:1 c5:1 a4:1 -:1 f4:1 g4:1 a4:1 | b4:1 -:1 d5:1 b4:1 -:1 g4:1 a4:1 b4:1 | d5:3 b4:3 g4:2
          | d5:1 -:1 f5:1 d5:1 -:1 a5:1 f5:2 | e5:1 -:1 d5:1 c5:1 -:1 a4:1 c5:1 d5:1 | d5:1 bb4:1 ab4:1 f4:1 e4:1 g4:1 c#5:1 e5:1 | d5:2 -:1 a4:1 d5:1 -:3`,
      },
      Z: {
        ch: 'Dm7 | Dm7 | G7 | G7 | Dm7 | C | Bb7 A7 | Dm7',
        mel: `f5:1 -:1 a5:1 f5:1 -:1 d5:1 c5:2 | a4:1 c5:1 d5:1 f5:2 d5:1 c5:1 a4:1 | b4:1 -:1 d5:1 g5:1 -:1 d5:1 b4:2 | a4:1 b4:1 d5:1 f5:2 d5:1 b4:1 g4:1
          | a4:1 d5:1 f5:1 a5:2 f5:1 d5:2 | c5:1 d5:1 e5:1 g5:2 e5:1 c5:2 | d5:1 f5:1 ab5:1 f5:1 g5:1 e5:1 c#5:1 a4:1 | d5:1 -:1 d5:1 -:1 d5:2 -:2`,
      },
      B: {
        ch: 'F | C/e | Eb6 | Bb/d | Gm7 | Dm7 | E7 | A7',
        mel: `a5:3 g5:1 f5:2 c5:2 | g5:3 e5:1 c5:2 g4:2 | g5:3 f5:1 eb5:2 bb4:2 | f5:3 d5:1 bb4:4
          | bb4:1 d5:1 f5:1 d5:1 g5:2 f5:2 | a4:1 d5:1 f5:1 d5:1 a5:2 f5:2 | g#5:1 e5:1 d5:1 b4:1 g#4:1 b4:1 d5:1 e5:1 | c#5:2 e5:1 g5:1 a5:2 -:2`,
      },
      C: {
        ch: 'Dm7 | Dm7 | Gm6 | Gm6 | Bbmaj7 | A7 | Dm7/f | Em7b5 A7',
        mel: `a4:1 d5:1 -:2 a4:1 d5:1 -:2 | a4:1 d5:1 e5:1 f5:1 e5:1 d5:1 -:2 | bb4:1 d5:1 -:2 bb4:1 d5:1 -:2 | bb4:1 d5:1 e5:1 g5:1 e5:1 d5:1 -:2
          | d5:1 f5:1 -:1 a5:2 f5:1 d5:2 | c#5:1 e5:1 -:1 g5:2 e5:1 c#5:2 | d5:1 -:1 f5:1 -:1 a5:1 -:1 f5:1 d5:1 | e5:1 g5:1 bb4:1 d5:1 c#5:1 e5:1 a4:1 -:1`,
      },
    },
    form: [
      { s: 'A', lead: 'trumpet', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 1 }, { s: 'B', lead: 'clarinet', harm: 'vibes', busy: 2 }, { s: 'A', lead: 'clarinet', harm: 'pizz', busy: 2 },
      { s: 'C', lead: 'marimba', busy: 0 }, { s: 'Z', lead: 'vibes', harm: 'marimba', busy: 0 }, { s: 'B', lead: 'trumpet', harm: 'clarinet', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 },
    ],
  },
  /** Nothing to Declare. Lounge bossa with its sunglasses on indoors. */
  dutyfree: {
    bpm: 126, beats: 4, style: 'bossa', key: 3, scale: MAJOR, wet: 0.24, gain: 1,
    parts: {
      A: {
        ch: 'Ebmaj7 | Ebmaj7 | Abm6 | Abm6 | Ebmaj7 | C7 | Fm7 | Bb7',
        mel: `g4:3 bb4:3 d5:2 | c5:1 bb4:4 -:1 g4:1 f4:1 | f4:3 ab4:3 b4:2 | eb5:3 f5:3 eb5:1 b4:1
          | d5:3 bb4:3 g4:2 | bb4:1 c5:4 e5:1 g5:2 | f5:3 eb5:3 c5:2 | d5:2 c5:1 ab4:3 f4:2`,
      },
      Z: {
        ch: 'Ebmaj7 | Ebmaj7 | Abm6 | Abm6 | Gm7 | C7 | Fm7 Bb7 | Ebmaj7',
        mel: `g4:3 bb4:3 d5:2 | eb5:1 d5:3 bb4:2 g4:2 | ab4:3 b4:3 eb5:2 | f5:1 eb5:3 b4:2 ab4:2
          | bb4:3 d5:3 f5:2 | e5:1 g5:3 e5:2 bb4:2 | ab4:2 c5:2 d5:1 f5:1 ab4:2 | g4:6 -:2`,
      },
      B: {
        ch: 'Abmaj7 | Db7 | Gm7 | C7 | Fm7 | Bb7 | Gm7 C7 | Fm7 Bb7',
        mel: `c5:1 eb5:1 g5:4 eb5:2 | f5:1 eb5:1 b4:4 ab4:2 | bb4:1 d5:1 f5:4 d5:2 | e5:1 d5:1 bb4:4 g4:2
          | ab4:3 c5:3 eb5:2 | d5:3 f5:3 ab5:2 | g5:3 f5:1 e5:2 c5:2 | eb5:2 c5:2 d5:4`,
      },
      C: {
        ch: 'Bmaj7 | Bmaj7 | Ebmaj7 | Ebmaj7 | Abm7 | Db7 | Gbmaj7 | Fm7 Bb7',
        mel: `eb5:6 gb5:2 | bb4:4 -:2 b4:1 db5:1 | d5:6 g5:2 | bb4:4 -:2 g4:1 bb4:1
          | b4:3 eb5:3 gb5:2 | f5:3 eb5:3 b4:2 | bb4:3 db5:3 f5:2 | eb5:2 c5:2 d5:2 f5:2`,
      },
    },
    form: [
      { s: 'A', lead: 'vibes', busy: 0 }, { s: 'Z', lead: 'vibes', harm: 'nylon', busy: 1 }, { s: 'B', lead: 'clarinet', busy: 1 }, { s: 'Z', lead: 'trumpet', soft: 0.85, busy: 1 },
      { s: 'C', lead: 'clarinet', harm: 'vibes', busy: 2 }, { s: 'A', lead: 'piano', busy: 1 }, { s: 'B', lead: 'trumpet', harm: 'clarinet', soft: 0.9, busy: 2 }, { s: 'Z', lead: 'clarinet', harm: 'vibes', busy: 2 },
    ],
  },
  /** Caution, Puddle. A waltz that drips. */
  wetfloor: {
    bpm: 140, beats: 3, style: 'waltz', key: 2, scale: MAJOR, wet: 0.34, gain: 1,
    parts: {
      A: {
        ch: 'D | D | Bm7 | Bm7 | Gmaj7 | Gmaj7 | A7 | A7 | F#m7 | F#m7 | Bm7 | Bm7 | Em7 | A7 | D | D',
        mel: `a4:4 f#5:2 | e5:2 d5:2 a4:2 | b4:4 f#5:2 | e5:2 d5:2 b4:2 | d5:4 g5:2 | f#5:2 d5:2 b4:2 | c#5:4 e5:2 | a4:6
          | a4:4 c#5:2 | e5:2 c#5:2 a4:2 | b4:4 d5:2 | f#5:2 d5:2 b4:2 | g4:2 b4:2 e5:2 | g5:2 e5:2 c#5:2 | d5:4 a4:2 | d5:4 -:2`,
      },
      Z: {
        ch: 'D | D | Bm7 | Bm7 | Gmaj7 | Gmaj7 | A7 | A7 | F#m7 | F#m7 | Bm7 | Bm7 | Em7 | A7 | D | D',
        mel: `a4:2 d5:1 e5:1 f#5:2 | a5:2 f#5:2 d5:2 | b4:2 d5:1 e5:1 f#5:2 | b5:2 f#5:2 d5:2 | g5:2 f#5:1 e5:1 d5:2 | b4:2 d5:2 g5:2 | e5:3 d5:1 c#5:1 b4:1 | a4:4 e5:2
          | c#5:2 e5:2 a5:2 | f#5:1 e5:1 c#5:4 | d5:2 f#5:2 b5:2 | a5:1 f#5:1 d5:4 | e5:2 g5:2 b4:2 | c#5:2 e5:2 g4:2 | f#4:2 a4:2 d5:2 | d5:3 -:3`,
      },
      B: {
        ch: 'Bbmaj7 | Bbmaj7 | F/a | F/a | Gm7 | Gm7 | D/f# | D/f# | Em7b5 | A7 | Dm | Dm | Em7 | Em7 | A7sus | A7',
        mel: `d5:2 f5:2 a5:2 | g5:1 f5:1 d5:4 | c5:2 f5:2 a5:2 | g5:1 f5:1 c5:4 | bb4:2 d5:2 g5:2 | f5:1 d5:1 bb4:4 | a4:2 d5:2 f#5:2 | a5:4 -:2
          | g5:2 bb4:2 d5:2 | c#5:2 e5:2 g5:2 | f5:4 e5:2 | d5:4 a4:2 | b4:2 d5:2 e5:2 | g5:4 f#5:2 | e5:4 d5:2 | c#5:4 -:2`,
      },
    },
    form: [
      { s: 'A', lead: 'bells', harm: 'vibes', busy: 0 }, { s: 'Z', lead: 'accordion', busy: 1 }, { s: 'B', lead: 'clarinet', harm: 'vibes', busy: 1 },
      { s: 'A', lead: 'vibes', harm: 'bells', busy: 0 }, { s: 'B', lead: 'whistle', harm: 'clarinet', busy: 1 }, { s: 'Z', lead: 'clarinet', harm: 'accordion', busy: 2 },
    ],
  },
  /** Prevailing Westerly. Wide leaps, hands in pockets, whistling. */
  rooftop: {
    bpm: 108, beats: 4, style: 'breeze', key: 9, scale: MAJOR, wet: 0.26, gain: 1,
    parts: {
      A: {
        ch: 'Aadd9 | C#m7 | Dmaj7 | E | Aadd9 | F#m7 | Bm7 | E7',
        mel: `a4:3 e5:4 c#5:1 | b4:3 g#4:4 -:1 | a4:3 f#5:4 e5:1 | b4:6 -:2
          | c#5:3 e5:3 a5:2 | g#5:1 f#5:4 e5:1 c#5:2 | d5:3 f#5:3 b4:2 | d5:3 b4:3 g#4:2`,
      },
      Z: {
        ch: 'Aadd9 | C#m7 | Dmaj7 | E | Aadd9 | F#m7 | Bm7 E7 | A',
        mel: `a4:3 e5:3 f#5:1 e5:1 | g#5:3 e5:3 c#5:2 | f#5:3 a5:3 f#5:1 e5:1 | b4:3 e5:3 g#5:2
          | a5:3 e5:3 c#5:2 | f#5:1 g#5:1 a5:2 f#5:1 e5:1 c#5:2 | d5:3 b4:1 g#4:2 b4:2 | a4:6 -:2`,
      },
      B: {
        ch: 'Fmaj7 | G | Am7 | Am7 | F6 | G | E/g# | E7',
        mel: `c5:2 e5:2 a5:3 g5:1 | d5:2 g5:2 b4:4 | c5:2 e5:2 g5:3 e5:1 | a5:6 -:2
          | a4:2 c5:2 f5:3 e5:1 | d5:3 b4:3 g5:2 | g#5:3 e5:3 b4:2 | d5:3 e5:3 g#4:1 b4:1`,
      },
      C: {
        ch: 'D | A/c# | Bm7 | A | D | A/c# | B7/d# | E7sus E7',
        mel: `f#5:4 d5:2 a4:2 | e5:4 c#5:2 a4:2 | d5:4 b4:2 f#4:2 | c#5:6 -:2
          | f#5:2 g#5:1 a5:3 f#5:2 | e5:2 f#5:1 e5:3 c#5:2 | d#5:3 f#5:3 a5:2 | a5:4 g#5:4`,
      },
    },
    form: [
      { s: 'A', lead: 'whistle', busy: 0 }, { s: 'Z', lead: 'whistle', harm: 'vibes', busy: 1 }, { s: 'B', lead: 'clarinet', harm: 'nylon', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 },
      { s: 'C', lead: 'vibes', harm: 'nylon', busy: 0 }, { s: 'A', lead: 'clarinet', busy: 1 }, { s: 'B', lead: 'whistle', harm: 'clarinet', busy: 2 }, { s: 'Z', lead: 'whistle', harm: 'trumpet', busy: 2 },
    ],
  },
  /** Items May Have Shifted. Somebody humming in the dark while the floor leans. */
  hold: {
    bpm: 172, beats: 3, swing: 0.5, style: 'tilt', key: 0, scale: MINOR, wet: 0.3, gain: 1,
    parts: {
      A: {
        ch: 'Cm | Bdim7 | Cm | Bdim7 | Fm6 | Cm/eb | D7 | G7 | Cm | Bdim7 | Cm/bb | Am7b5 | Abmaj7 | G7 | Cm | Cm',
        mel: `g4:3 eb5:2 d5:1 | f5:3 d5:2 b4:1 | c5:3 g4:2 ab4:1 | b4:3 ab4:3 | c5:3 d5:2 f5:1 | eb5:3 c5:3 | a4:2 c5:1 f#4:2 a4:1 | g4:3 -:3
          | g4:3 g5:2 f5:1 | d5:3 f5:2 ab5:1 | g5:3 eb5:2 c5:1 | a4:3 c5:2 eb5:1 | eb5:3 c5:2 ab4:1 | d5:2 b4:1 f4:2 g4:1 | c5:3 g4:1 eb4:1 g4:1 | c5:3 -:3`,
      },
      Z: {
        ch: 'Cm | Bdim7 | Cm | Bdim7 | Fm6 | Cm/eb | D7 | G7 | Cm | Bdim7 | Cm/bb | Am7b5 | Abmaj7 | G7 | Cm | Cm',
        mel: `g4:1 c5:1 eb5:1 g5:2 eb5:1 | f5:1 d5:1 b4:1 ab4:2 b4:1 | c5:1 eb5:1 g5:1 c5:2 eb5:1 | d5:1 f5:1 ab5:1 f5:2 d5:1 | f5:1 ab5:1 f5:1 d5:2 c5:1 | eb5:2 c5:1 g4:3 | f#4:1 a4:1 c5:1 d5:2 f#5:1 | g5:3 -:3
          | g5:2 f#5:1 g5:2 eb5:1 | f5:2 e5:1 f5:2 d5:1 | eb5:2 d5:1 eb5:2 c5:1 | c5:2 b4:1 c5:2 a4:1 | ab4:1 c5:1 eb5:1 g5:2 eb5:1 | f5:1 d5:1 b4:1 g4:2 b4:1 | c5:1 -:2 g4:1 -:2 | c5:1 -:5`,
      },
      B: {
        ch: 'Eb | Eb | Bb/d | Bb/d | Db6 | Db6 | Ab/c | Ab/c | Fm7 | Fm7 | Cm7 | Cm7 | D7 | D7 | G7sus | G7',
        mel: `g4:3 bb4:3 | eb5:5 -:1 | f4:3 bb4:3 | d5:5 -:1 | ab4:3 db5:3 | f5:3 eb5:2 db5:1 | c5:3 eb5:3 | ab4:5 -:1
          | ab4:3 c5:3 | eb5:3 f5:2 ab5:1 | g5:3 eb5:3 | bb4:3 c5:2 eb5:1 | d5:3 a4:3 | f#4:3 a4:2 c5:1 | c5:3 d5:3 | b4:5 -:1`,
      },
    },
    form: [
      { s: 'A', lead: 'hum', busy: 0 }, { s: 'Z', lead: 'clarinet', harm: 'pizz', busy: 1 }, { s: 'B', lead: 'hum', harm: 'vibes', busy: 1 },
      { s: 'A', lead: 'trumpet', soft: 0.85, harm: 'hum', busy: 1 }, { s: 'Z', lead: 'marimba', harm: 'pizz', busy: 0 }, { s: 'B', lead: 'clarinet', harm: 'hum', busy: 1 }, { s: 'Z', lead: 'clarinet', harm: 'trumpet', busy: 2 },
    ],
  },
  /** Lost Property, Before Opening. The title tune asleep on a shelf. */
  intro: {
    bpm: 84, beats: 4, style: 'lull', key: 7, scale: MAJOR, wet: 0.4, gain: 1,
    parts: {
      Q: {
        ch: 'Em | C | G/b | D | Em | C | Am7 | B7',
        mel: `b4:4 -:2 e5:2 | g4:4 -:4 | d5:4 -:2 g5:2 | a4:4 -:4 | b4:2 e5:2 g5:3 f#5:1 | e5:4 c5:2 g4:2 | a4:2 c5:2 e5:4 | d#5:6 -:2`,
      },
      Z: HOME_Z,
    },
    form: [{ s: 'Q', lead: 'bells', soft: 0.9, busy: 0 }, { s: 'Z', lead: 'vibes', harm: 'clarinet', busy: 1 }],
  },
  /** A Change of Gate. A short travelling tune for the scenes between areas. */
  story: {
    bpm: 112, beats: 4, swing: 0.6, style: 'stroll', key: 7, scale: MAJOR, wet: 0.24, gain: 1,
    parts: { E: ARRIVE, Z: HOME_Z, B: HOME_B },
    form: [{ s: 'E', lead: 'marimba', harm: 'clarinet', busy: 1 }, { s: 'Z', lead: 'clarinet', harm: 'vibes', busy: 1 }, { s: 'B', lead: 'vibes', busy: 0 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 1 }],
  },
  /** Arrivals. Everybody walks out to somebody. */
  ending: {
    bpm: 96, beats: 4, swing: 0.54, style: 'breeze', key: 7, scale: MAJOR, wet: 0.32, gain: 1,
    parts: { E: ARRIVE, A: HOME_A, B: HOME_B, Z: HOME_Z },
    form: [{ s: 'E', lead: 'vibes', harm: 'clarinet', busy: 0 }, { s: 'A', lead: 'clarinet', harm: 'vibes', busy: 1 }, { s: 'B', lead: 'whistle', harm: 'clarinet', busy: 1 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 }],
  },
  /** Every Last One. The whole band, once round the carousel. */
  goldending: {
    bpm: 128, beats: 4, swing: 0.55, style: 'parade', key: 7, scale: MAJOR, wet: 0.24, gain: 1,
    parts: {
      R: {
        ch: 'C | C | G/b | G/b | Am7 | D7 | G | G7',
        mel: `g5:1 e5:1 c5:1 e5:1 g5:2 e5:2 | a5:1 g5:1 e5:1 c5:1 e5:4 | d5:1 b4:1 g4:1 b4:1 d5:2 b4:2 | g5:1 f#5:1 d5:1 b4:1 d5:4
          | c5:1 e5:1 a5:1 e5:1 c5:2 e5:2 | f#5:1 a5:1 f#5:1 d5:1 c5:2 a4:2 | b4:1 d5:1 g5:3 d5:1 b4:2 | g4:2 b4:1 d5:1 f5:2 -:2`,
      },
      E: ARRIVE, A: HOME_A, Z: HOME_Z,
    },
    form: [{ s: 'E', lead: 'trumpet', harm: 'clarinet', busy: 1 }, { s: 'R', lead: 'bells', harm: 'marimba', busy: 1 }, { s: 'A', lead: 'clarinet', harm: 'vibes', busy: 1 }, { s: 'R', lead: 'clarinet', harm: 'trumpet', busy: 2 }, { s: 'Z', lead: 'trumpet', harm: 'clarinet', busy: 2 }],
  },
  /* Short fanfares, played once. */
  pass: {
    bpm: 132, beats: 4, style: 'parade', key: 7, scale: MAJOR, wet: 0.3, gain: 1, loop: false,
    parts: { X: { ch: 'C D7 | G', mel: 'e5:1 g5:1 e5:1 c5:1 d5:1 e5:1 f#5:2 | g5:5 -:3' } },
    form: [{ s: 'X', lead: 'trumpet', harm: 'clarinet', busy: 1 }],
  },
  gold: {
    bpm: 138, beats: 4, style: 'parade', key: 7, scale: MAJOR, wet: 0.34, gain: 1, loop: false,
    parts: { X: { ch: 'G | Eb F | G', mel: 'd5:1 g4:1 b4:1 d5:1 g5:2 b4:1 d5:1 | eb5:1 g5:1 eb5:1 g5:1 f5:1 a5:1 f5:1 a5:1 | b5:6 -:2' } },
    form: [{ s: 'X', lead: 'trumpet', harm: 'bells', busy: 2 }],
  },
  missed: {
    bpm: 108, beats: 4, swing: 0.6, style: 'stroll', key: 7, scale: MAJOR, wet: 0.3, gain: 1, loop: false,
    parts: { X: { ch: 'Em7 A7 | Am7 D7 | G6', mel: 'g5:2 f#5:1 e5:1 c#5:3 -:1 | c5:2 b4:1 a4:1 f#4:3 -:1 | g4:1 b4:1 d5:4 -:2' } },
    form: [{ s: 'X', lead: 'trumpet', harm: 'clarinet', soft: 0.85, busy: 0 }],
  },
} satisfies Record<string, TuneDef>;
export type TuneId = keyof typeof TUNE_DEFS;
export const TUNE_IDS = Object.keys(TUNE_DEFS) as TuneId[];
const made = new Map<TuneId, Tune>();
export function tune(id: TuneId): Tune { let t = made.get(id); if (!t) made.set(id, (t = arrange(id, TUNE_DEFS[id]))); return t; }
