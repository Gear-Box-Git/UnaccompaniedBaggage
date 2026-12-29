import * as THREE from 'three';
import { at, box, matte, merge, mesh, paint } from '../../render/geo';
import { conveyor, curtain, fade, frame, ground, passing, portal, wall } from '../props';
import type { Light, Stage } from '../stage';
import type { Puppet } from '../cast';

export const BY = 0.95, EDGE = 4.6;
export const MORNING: Light = { bg: 0xf6ead6, sun: 0xffe2b0, power: 2.7, from: [-6, 8, 8], sky: 0xfff6ea, ground: 0xd8b898, fill: 0.9, env: 0.4 };
export const LATE: Light = { bg: 0xb89a94, sun: 0xffc890, power: 1.7, from: [-7, 6, 7], sky: 0xe6cfd6, ground: 0x8a6a78, fill: 0.6, env: 0.22 };
/** Halfway between two lights. */
export function blend(a: Light, b: Light, k: number): Light {
  const c = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), k).getHex(), n = (x: number, y: number) => x + (y - x) * k;
  return { bg: c(a.bg, b.bg), sun: c(a.sun, b.sun), power: n(a.power, b.power), from: a.from.map((v, i) => n(v, b.from[i])) as Light['from'], sky: c(a.sky, b.sky), ground: c(a.ground, b.ground), fill: n(a.fill, b.fill), env: n(a.env, b.env) };
}
/** Arrivals: one belt, round and round, with people waiting behind it. */
export function arrivals(s: Stage) {
  const g = new THREE.Group(); s.add(g);
  g.add(wall(-16, 0, 16, 9, -3.6, 0xf2e2c8), ground(-16, 16, -3.6, 8, 0, 0x2f8a92));
  const trim = [paint(box(32, 0.36, 0.1, 0.03, 1), 0x1f6379, at(0, 0.18, -3.54)), paint(box(32, 0.12, 0.08, 0.02, 1), 0xeea030, at(0, 3.0, -3.55))];
  for (const x of [-7.2, -1.9, 3.4]) { trim.push(...frame(x, 3.6, x + 3.8, 7, -3.5)); g.add(fade(x, 3.6, x + 3.8, 7, -3.56, [[0, 0xffe0b0], [1, 0xbfe4f6]])); }
  g.add(mesh(merge(trim)));
  // Legs only at the ends, so the waiting shoes can be seen underneath.
  const belt = conveyor(-8, 8, BY, 0, 1.45, { edge: 0xc3cad8, beam: 0, legs: false }); g.add(belt.node);
  g.add(mesh(merge([-3.5, 3.5].map((x) => paint(box(0.24, 0.6, 0.9, 0.05), 0x6d7386, at(x, 0.28, 0)))), matte));
  const L = portal(-EDGE, BY, 0x0f5f62, 0xffcf1f, -1), R = portal(EDGE, BY, 0x0f5f62, 0xffcf1f, 1), a = curtain(2.06, 1.42, 8), b = curtain(2.06, 1.42, 8); g.add(L, R, a.node, b.node); a.node.position.set(-EDGE + 0.05, BY + 1.47, 0); b.node.position.set(EDGE + 0.05, BY + 1.47, 0);
  return { node: g, belt, flaps(ps: Puppet[], t: number) { const p = passing(ps, -EDGE), q = passing(ps, EDGE); a.set((i) => p(i) + Math.sin(t * 2 + i) * 0.02); b.set((i) => q(i) + Math.sin(t * 2.2 + i) * 0.02); } };
}
