import type { AreaId } from '../sim/types';

/** Colours and light for one area. Scenery reads this; nothing about the rules depends on it. */
export interface Theme {
  sky: [number, number];
  wall: number; floor: number; skirting: number;
  tread: number; slat: number; edge: number; beam: number; pillar: number; fill: number; fillTrim: number;
  sun: number; sunPower: number; ambient: number; ground: number; ambientPower: number; env: number;
  fog: number;
  backdrop: 'terminal' | 'hall' | 'shop' | 'flood' | 'roof' | 'hold';
}
export const THEMES: Record<AreaId, Theme> = {
  checkin: { sky: [0xf4efe4, 0xe9e2d3], wall: 0xf0eadd, floor: 0x2b8390, skirting: 0x1f6379, tread: 0x2f2930, slat: 0x4b434c, edge: 0xa9b3c9, beam: 0xeea030, pillar: 0xe58f1f, fill: 0xf0a63a, fillTrim: 0xd98518, sun: 0xfff0d8, sunPower: 2.6, ambient: 0xffffff, ground: 0xd8c4a8, ambientPower: 1.0, env: 0.45, fog: 0xf0eadd, backdrop: 'terminal' },
  belts: { sky: [0xdfe4ea, 0xcfd6de], wall: 0xdde2e8, floor: 0x4d5a78, skirting: 0x3a4562, tread: 0x2b2830, slat: 0x4a4650, edge: 0xf0b429, beam: 0x3f6fb5, pillar: 0x35609f, fill: 0x5a86c6, fillTrim: 0x3f6fb5, sun: 0xfff4e4, sunPower: 2.5, ambient: 0xffffff, ground: 0xb8bccb, ambientPower: 1.0, env: 0.5, fog: 0xdde2e8, backdrop: 'hall' },
  dutyfree: { sky: [0xf7e3ea, 0xeccfdc], wall: 0xf4dfe6, floor: 0x7c3f73, skirting: 0x63305c, tread: 0xf6f0e8, slat: 0xe2d4c8, edge: 0xc79a4b, beam: 0x9a4d8e, pillar: 0x84407a, fill: 0xb665a8, fillTrim: 0x9a4d8e, sun: 0xffeedd, sunPower: 2.5, ambient: 0xffffff, ground: 0xe0b8c8, ambientPower: 1.05, env: 0.5, fog: 0xf4dfe6, backdrop: 'shop' },
  wetfloor: { sky: [0xbfe0f4, 0xa9d3ee], wall: 0xb9dcf2, floor: 0x2f8fd6, skirting: 0x2a78b8, tread: 0x2f2930, slat: 0x4b434c, edge: 0xcfe0f0, beam: 0xeea030, pillar: 0xe58f1f, fill: 0xf0a63a, fillTrim: 0xd98518, sun: 0xffffff, sunPower: 2.5, ambient: 0xe8f6ff, ground: 0x8cc4ea, ambientPower: 1.1, env: 0.55, fog: 0xb9dcf2, backdrop: 'flood' },
  rooftop: { sky: [0xffa67c, 0xff8f86], wall: 0xffa07e, floor: 0x7a4456, skirting: 0x8b3d51, tread: 0x6d4456, slat: 0x845468, edge: 0xf3b27a, beam: 0x3d7f95, pillar: 0x336f84, fill: 0x9a5a66, fillTrim: 0x7a4456, sun: 0xffc48a, sunPower: 3.0, ambient: 0xffd8c8, ground: 0xb0607a, ambientPower: 0.95, env: 0.4, fog: 0xff9f80, backdrop: 'roof' },
  hold: { sky: [0x5a6f90, 0x46597a], wall: 0xd9d3cc, floor: 0x8b8e95, skirting: 0x3b5674, tread: 0x8b8e95, slat: 0x7b7e86, edge: 0x767982, beam: 0x3b5674, pillar: 0x9a9da4, fill: 0xa3a6ac, fillTrim: 0x84878f, sun: 0xfff0e0, sunPower: 2.4, ambient: 0xffffff, ground: 0x9a9da4, ambientPower: 0.95, env: 0.45, fog: 0xd9d3cc, backdrop: 'hold' },
};
