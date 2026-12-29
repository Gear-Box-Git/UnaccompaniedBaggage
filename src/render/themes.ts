import type { AreaId } from '../sim/types';

/** Colours and light for one area. Scenery reads this; nothing about the rules depends on it. */
export interface Theme {
  /** Wall colour near the floor and near the ceiling. */
  wall: number; wallTop: number; floor: number; skirting: number;
  /** Window glow, bottom and top, and what drifts past behind it. */
  glass: number; glassTop: number; frame: number;
  tread: number; slat: number; edge: number; beam: number; pillar: number; fill: number; fillTrim: number;
  pillars: 'square' | 'round' | 'plinth' | 'truss';
  sun: number; sunPower: number; ambient: number; ground: number; ambientPower: number; env: number;
  /** Where the sun stands, relative to the middle of the level. */
  from: [number, number, number];
  backdrop: 'terminal' | 'hall' | 'shop' | 'flood' | 'roof' | 'hold';
}
const PEACH = { glass: 0xf9c48c, glassTop: 0xfcd9ab, frame: 0xf4f3f1 };
export const THEMES: Record<AreaId, Theme> = {
  checkin: { wall: 0xe4ddd0, wallTop: 0xf3efe7, floor: 0x2b7f8c, skirting: 0x1f6379, ...PEACH, tread: 0x23767f, slat: 0x2f8b93, edge: 0xf3ede0, beam: 0xef9f2c, pillar: 0xe8901d, fill: 0x46949a, fillTrim: 0x37828a, pillars: 'round', sun: 0xfff1de, sunPower: 2.55, ambient: 0xe9efff, ground: 0xd9c3a8, ambientPower: 1.15, env: 0.48, from: [8, 14, 17], backdrop: 'terminal' },
  belts: { wall: 0xe0dacf, wallTop: 0xf1eee7, floor: 0x2b7885, skirting: 0x1f5f78, ...PEACH, tread: 0x2b2529, slat: 0x574d55, edge: 0xa3aec6, beam: 0xf0a02a, pillar: 0xe58f1f, fill: 0x2a7380, fillTrim: 0x1f5f6c, pillars: 'square', sun: 0xfff3e2, sunPower: 2.55, ambient: 0xe9efff, ground: 0xd6c2a8, ambientPower: 1.15, env: 0.48, from: [7, 15, 17], backdrop: 'hall' },
  dutyfree: { wall: 0xebd0d3, wallTop: 0xf9e6e6, floor: 0xc79aad, skirting: 0xc9909f, glass: 0xffd7b5, glassTop: 0xffe6cd, frame: 0xfdf4ee, tread: 0xf0e2dc, slat: 0xd9bfc0, edge: 0xd7a957, beam: 0x85467a, pillar: 0xf0dcd9, fill: 0x8d5a7c, fillTrim: 0x7a4a6b, pillars: 'plinth', sun: 0xfff2e6, sunPower: 2.59, ambient: 0xfff4f4, ground: 0xe0a8b4, ambientPower: 1.29, env: 0.51, from: [6, 15, 17], backdrop: 'shop' },
  wetfloor: { wall: 0x9ccbec, wallTop: 0xc3e2f6, floor: 0x3f9fe0, skirting: 0x5aa7da, ...PEACH, frame: 0xdcecf9, tread: 0x2b2529, slat: 0x574d55, edge: 0xc3d3ea, beam: 0xf0a02a, pillar: 0xe58f1f, fill: 0x4478a6, fillTrim: 0x36658f, pillars: 'square', sun: 0xfff6e8, sunPower: 2.48, ambient: 0xe6f3ff, ground: 0x7fbce8, ambientPower: 1.40, env: 0.53, from: [6, 16, 16], backdrop: 'flood' },
  rooftop: { wall: 0xff9f7e, wallTop: 0xff8a86, floor: 0x7a4d60, skirting: 0x8b3d51, ...PEACH, tread: 0x5d3a48, slat: 0x7b5160, edge: 0xf2b98a, beam: 0x2f7f98, pillar: 0x2a6f86, fill: 0x7a5a70, fillTrim: 0x64485e, pillars: 'truss', sun: 0xffd3a8, sunPower: 3.35, ambient: 0xffe9e2, ground: 0xc07a88, ambientPower: 1.36, env: 0.41, from: [-9, 11, 16], backdrop: 'roof' },
  hold: { wall: 0xb7aea6, wallTop: 0xe4dcd2, floor: 0x7e838d, skirting: 0x3b5674, glass: 0xfdb888, glassTop: 0xffcda8, frame: 0xd3d1cf, tread: 0x82858d, slat: 0x70737c, edge: 0x5e6b80, beam: 0x3b5674, pillar: 0x8a9099, fill: 0x8d939e, fillTrim: 0x747a86, pillars: 'truss', sun: 0xffeedd, sunPower: 2.70, ambient: 0xf4f4ff, ground: 0x9a9da4, ambientPower: 1.07, env: 0.46, from: [8, 14, 16], backdrop: 'hold' },
};
