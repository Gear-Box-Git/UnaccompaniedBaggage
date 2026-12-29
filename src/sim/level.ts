import { AREAS, BAG_COLOURS, BAG_KINDS, ITEM_KINDS, SUB, TPS, type LevelDef } from './types';
import { T } from './tuning';
import { parseCondition, parseScript } from './script';

export const enum Cell { Empty = 0, Solid = 1, Vent = 2, Kerb = 3, BeltR = 4, BeltL = 5, FastR = 6, FastL = 7 }
export const CELL_CHARS: Record<string, Cell> = {
  '.': Cell.Empty, ' ': Cell.Empty, '#': Cell.Solid, v: Cell.Vent, k: Cell.Kerb,
  '>': Cell.BeltR, '<': Cell.BeltL, ')': Cell.FastR, '(': Cell.FastL,
};

/** A level with its map unpacked and its numbers in simulation units. */
export interface Level {
  def: LevelDef;
  w: number; h: number;
  cells: Uint8Array;
  /** Belt speed of each cell, SUB per tick. */
  belt: Int8Array;
  hatch: { x: number; y: number; dir: -1 | 1; interval: number };
  gate: { x: number; y: number };
  timeTicks: number;
}

const u = (n: number) => Math.round(n * SUB);

export function compileLevel(def: LevelDef): Level {
  const h = def.map.length, w = def.map[0].length;
  const cells = new Uint8Array(w * h), belt = new Int8Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const cell = CELL_CHARS[def.map[h - 1 - r][c]] ?? Cell.Empty;
    cells[r * w + c] = cell;
    belt[r * w + c] = cell === Cell.BeltR ? T.beltSlow : cell === Cell.BeltL ? -T.beltSlow
      : cell === Cell.FastR ? T.beltFast : cell === Cell.FastL ? -T.beltFast : 0;
  }
  return {
    def, w, h, cells, belt,
    hatch: { x: u(def.hatch.x), y: u(def.hatch.y), dir: def.hatch.dir, interval: Math.round(def.hatch.interval * TPS) },
    gate: { x: u(def.gate.x), y: u(def.gate.y) },
    timeTicks: Math.round(def.time * TPS),
  };
}

export const LIMITS = { maxW: 48, maxH: 24, minW: 8, minH: 5, maxBags: 60, maxEntities: 24, maxItems: 20, maxText: 200, maxBytes: 200_000 };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks an untrusted value and returns a clean copy with only known fields, or a list of
 * plain-language problems. Used for editor imports and for the built-in levels alike.
 */
export function parseLevel(input: unknown): { level: LevelDef; errors: [] } | { level: null; errors: string[] } {
  const errors: string[] = [];
  const bad = (m: string) => { if (errors.length < 20) errors.push(m); };
  if (!isObj(input)) return { level: null, errors: ['This is not a level file.'] };
  if (input.format !== 1) bad('Unknown level format. This game reads format 1.');

  const num = (o: Record<string, unknown>, k: string, where: string, min: number, max: number, fallback?: number): number => {
    const v = o[k];
    if (v === undefined && fallback !== undefined) return fallback;
    if (typeof v !== 'number' || !Number.isFinite(v)) { bad(`${where}: "${k}" must be a number.`); return min; }
    if (v < min || v > max) { bad(`${where}: "${k}" must be between ${min} and ${max}.`); return min; }
    return v;
  };
  const text = (k: string, max: number, fallback?: string): string => {
    const v = input[k];
    if (v === undefined && fallback !== undefined) return fallback;
    if (typeof v !== 'string' || v.trim() === '') { bad(`"${k}" must be some text.`); return ''; }
    if (v.length > max) { bad(`"${k}" is too long.`); return ''; }
    // eslint-disable-next-line no-control-regex
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  };
  const list = (k: string, max: number): Record<string, unknown>[] => {
    const v = input[k];
    if (v === undefined) return [];
    if (!Array.isArray(v)) { bad(`"${k}" must be a list.`); return []; }
    if (v.length > max) { bad(`"${k}" has too many entries (most is ${max}).`); return []; }
    const out = v.filter(isObj);
    if (out.length !== v.length) bad(`"${k}" has an entry that is not an object.`);
    return out;
  };
  const strings = (v: unknown, where: string, maxN: number): string[] => {
    if (!Array.isArray(v) || v.length > maxN || v.some((s) => typeof s !== 'string' || s.length > LIMITS.maxText)) { bad(`${where} must be a short list of text.`); return []; }
    return v as string[];
  };
  const dir = (o: Record<string, unknown>, where: string): -1 | 1 => {
    if (o.dir !== 1 && o.dir !== -1) { bad(`${where}: "dir" must be 1 or -1.`); return 1; }
    return o.dir;
  };

  let map: string[] = [];
  if (!Array.isArray(input.map) || input.map.some((r) => typeof r !== 'string')) bad('"map" must be a list of text rows.');
  else {
    map = input.map as string[];
    const w = map[0]?.length ?? 0;
    if (map.length < LIMITS.minH || map.length > LIMITS.maxH) bad(`The map must be ${LIMITS.minH} to ${LIMITS.maxH} rows high.`);
    if (w < LIMITS.minW || w > LIMITS.maxW) bad(`The map must be ${LIMITS.minW} to ${LIMITS.maxW} units wide.`);
    if (map.some((r) => r.length !== w)) bad('Every map row must be the same length.');
    const odd = map.join('').split('').find((ch) => !Object.hasOwn(CELL_CHARS, ch));
    if (odd) bad(`The map has an unknown tile: ${JSON.stringify(odd)}.`);
  }
  if (errors.length) return { level: null, errors };
  const W = map[0].length, H = map.length;

  const hatchIn = isObj(input.hatch) ? input.hatch : (bad('"hatch" is missing.'), {});
  const gateIn = isObj(input.gate) ? input.gate : (bad('"gate" is missing.'), {});
  const hatch = { x: num(hatchIn, 'x', 'hatch', 0, W), y: num(hatchIn, 'y', 'hatch', 0, H), dir: dir(hatchIn, 'hatch'), interval: num(hatchIn, 'interval', 'hatch', 0.25, 30) };
  const gate = { x: num(gateIn, 'x', 'gate', 0, W), y: num(gateIn, 'y', 'gate', 0, H) };

  const bags = list('bags', LIMITS.maxBags).map((b, i) => {
    if (!BAG_KINDS.includes(b.kind as never)) bad(`Bag ${i + 1} has an unknown kind.`);
    if (b.colour !== undefined && !BAG_COLOURS.includes(b.colour as never)) bad(`Bag ${i + 1} has an unknown colour.`);
    return { kind: b.kind, ...(b.colour ? { colour: b.colour } : {}) } as LevelDef['bags'][number];
  });
  if (bags.length === 0) bad('A level needs at least one bag.');
  const need = num(input, 'need', 'level', 1, Math.max(1, bags.length));
  if (!Number.isInteger(need)) bad('"need" must be a whole number.');
  const time = num(input, 'time', 'level', 10, 900);

  const shelf: LevelDef['shelf'] = {};
  if (!isObj(input.shelf)) bad('"shelf" is missing.');
  else for (const [k, v] of Object.entries(input.shelf)) {
    if (!ITEM_KINDS.includes(k as never)) { bad(`The shelf has an unknown item: ${JSON.stringify(k.slice(0, 20))}.`); continue; }
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > LIMITS.maxItems) { bad(`The shelf count for ${k} must be 0 to ${LIMITS.maxItems}.`); continue; }
    if (v > 0) shelf[k as keyof typeof shelf] = v;
  }
  if (!AREAS.includes(input.area as never)) bad('"area" is not one of the six areas.');

  const N = LIMITS.maxEntities;
  const timeline = <K extends string>(v: unknown, key: K, where: string, min: number, max: number) => {
    if (!Array.isArray(v) || v.length > 60 || !v.every(isObj)) { bad(`${where} must be a list of steps.`); return []; }
    let last = -1;
    return v.map((s) => {
      const t = num(s, 't', where, 0, 900);
      if (t <= last) bad(`${where}: times must go up.`);
      last = t;
      return { t, [key]: num(s, key, where, min, max) } as { t: number } & Record<K, number>;
    });
  };
  const water = list('water', N).map((o) => ({
    x: num(o, 'x', 'water', 0, W), w: num(o, 'w', 'water', 0.5, W), surface: num(o, 'surface', 'water', 0, H),
    ...(o.bottom !== undefined ? { bottom: num(o, 'bottom', 'water', 0, H) } : {}),
    ...(o.current !== undefined ? { current: num(o, 'current', 'water', -3, 3) } : {}),
    ...(o.rise !== undefined ? { rise: timeline(o.rise, 'surface', 'water rise', 0, H) } : {}),
  }));
  const blocks = list('blocks', N).map((o) => {
    if (o.kind !== 'trolley' && o.kind !== 'crate') bad('A block must be a trolley or a crate.');
    return { kind: o.kind as 'trolley' | 'crate', x: num(o, 'x', 'block', 0.5, W - 0.5), y: num(o, 'y', 'block', 0, H) };
  });
  const doors = list('doors', N).map((o) => {
    const d = { x: num(o, 'x', 'door', 0, W - 1), y: num(o, 'y', 'door', 0, H), h: num(o, 'h', 'door', 1, H) };
    if (![d.x, d.y, d.h].every(Number.isInteger)) bad('Doors must sit on whole units.');
    return d;
  });
  const dogs = list('dogs', 4).map((o) => ({ x: num(o, 'x', 'dog', 0, W), y: num(o, 'y', 'dog', 0, H) }));
  const winds = list('winds', N).map((o) => ({
    x: num(o, 'x', 'wind', 0, W), y: num(o, 'y', 'wind', 0, H), w: num(o, 'w', 'wind', 0.5, W), h: num(o, 'h', 'wind', 0.5, H),
    v: num(o, 'v', 'wind', -4, 4), on: num(o, 'on', 'wind', 0.5, 900), off: num(o, 'off', 'wind', 0, 900), offset: num(o, 'offset', 'wind', 0, 900, 0),
  }));
  const banks = input.banks === undefined ? [] : timeline(input.banks, 'v', 'banks', -1, 1);
  const hints = input.hints === undefined ? [] : strings(input.hints, 'Hints', 3);
  const tips = list('tips', 12).map((o) => {
    const t: NonNullable<LevelDef['tips']>[number] = { text: typeof o.text === 'string' && o.text.length <= LIMITS.maxText ? o.text : (bad('A tip needs some short text.'), '') };
    if (o.bag === 'packed') {
      t.bag = 'packed';
      if (o.when !== undefined && !/^\s*any\s/.test(String(o.when))) bad('A tip for the packed bag needs a "when" that starts with "any".');
    } else if (o.bag !== undefined) t.bag = num(o, 'bag', 'tip', 1, Math.max(1, bags.length)); else { t.x = num(o, 'x', 'tip', 0, W); t.y = num(o, 'y', 'tip', 0, H); }
    for (const k of ['when', 'until'] as const) if (o[k] !== undefined) {
      if (typeof o[k] !== 'string' || (o[k] as string).length > LIMITS.maxText) { bad(`A tip's "${k}" must be text.`); continue; }
      try { parseCondition(o[k] as string); for (const [, n] of (o[k] as string).matchAll(/(?:^|\sand)\s*(\d+)\s/g)) if (Number(n) > bags.length) throw new Error(`There is no bag ${n}`); t[k] = o[k] as string; } catch (e) { bad(`Tip: ${(e as Error).message}.`); }
    }
    return t;
  });
  let solutions: LevelDef['solutions'];
  if (input.solutions !== undefined) {
    if (!isObj(input.solutions)) bad('"solutions" must hold an ordinary and a gold answer.');
    else {
      solutions = { ordinary: strings(input.solutions.ordinary, 'The ordinary answer', 400), gold: strings(input.solutions.gold, 'The gold answer', 400) };
      try { parseScript(solutions.ordinary); parseScript(solutions.gold);
        for (const l of [...solutions.ordinary, ...solutions.gold]) { const n = /^\s*(?:pack|open|close|wait)\s+(\d+)(?:\s|$)/.exec(l); if (n && Number(n[1]) > bags.length) throw new Error(`There is no bag ${n[1]}`); }
      } catch (e) { bad(`Answer: ${(e as Error).message}.`); }
    }
  }
  const id = text('id', 40), name = text('name', 60);
  if (id && !/^[a-z0-9-]+$/.test(id)) bad('"id" may only use small letters, digits and dashes.');
  const author = text('author', 60, '');

  if (!errors.length) {
    const cellAt = (x: number, y: number) => (x < 0 || x >= W ? Cell.Solid : CELL_CHARS[map[H - 1 - y]?.[x] ?? '.']);
    if (cellAt(Math.floor(gate.x), Math.floor(gate.y)) !== Cell.Empty) bad('The gate is inside a wall.');
    else if (gate.y < 1 || cellAt(Math.floor(gate.x), Math.floor(gate.y) - 1) === Cell.Empty) bad('The gate needs a floor under it.');
    if (cellAt(Math.floor(hatch.x), Math.floor(hatch.y)) !== Cell.Empty) bad('The hatch is inside a wall.');
    dogs.forEach((d) => { if (d.y < 1 || cellAt(Math.floor(d.x), Math.floor(d.y) - 1) === Cell.Empty) bad('A dog needs a floor to sleep on.'); });
  }
  if (errors.length) return { level: null, errors };
  const level: LevelDef = {
    format: 1, id, name, area: input.area as LevelDef['area'], ...(input.rescue === true ? { rescue: true } : {}),
    map: map.map((r) => r.replaceAll(' ', '.')), hatch, gate, bags, need, time, shelf,
    ...(water.length ? { water } : {}), ...(blocks.length ? { blocks } : {}), ...(doors.length ? { doors } : {}),
    ...(dogs.length ? { dogs } : {}), ...(winds.length ? { winds } : {}), ...(banks.length ? { banks } : {}),
    ...(tips.length ? { tips } : {}), ...(hints.length ? { hints } : {}), ...(solutions ? { solutions } : {}), ...(author ? { author } : {}),
  };
  return { level, errors: [] };
}

/** Parses level text from a file or the clipboard. Never throws. */
export function importLevel(json: string): ReturnType<typeof parseLevel> {
  if (typeof json !== 'string' || json.length > LIMITS.maxBytes) return { level: null, errors: ['This file is too big to be a level.'] };
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return { level: null, errors: ['This file is damaged or is not a level.'] }; }
  return parseLevel(raw);
}
