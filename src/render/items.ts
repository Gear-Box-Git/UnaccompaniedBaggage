import * as THREE from 'three';
import type { ItemKind } from '../sim/types';
import { at, ball, cyl, merge, mesh, metal, paint, pill, shade, toy, tube } from './geo';

/**
 * Item models. Each is about one unit tall, stands on y=0 and faces right (+x).
 * Parts that move are named so the crowd view can animate them.
 */
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) cache.set(key, (g = make())); return g; };
const RUST = 0xb5461c, RED = 0xe5301f;

/** A ladder lying along +x from 0 to len. Flat ones have rungs across the depth, upright ones across the height. */
export function ladderGeometry(len: number, flat: boolean): THREE.BufferGeometry {
  const L = Math.max(0.4, Math.round(len * 10) / 10);
  return once(`ladder${L}${flat}`, () => {
    const w = 0.21, gs: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) gs.push(paint(cyl(0.05, L, 0.05, 10), RUST, flat ? at(L / 2, 0, s * w * 1.5, 0, 0, Math.PI / 2) : at(L / 2, s * w, 0, 0, 0, Math.PI / 2)));
    const n = Math.max(2, Math.round(L / 0.36));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * L;
      gs.push(paint(cyl(0.036, flat ? w * 3 : w * 2, 0.036, 8), 0xc85a26, flat ? at(x, 0.01, 0, Math.PI / 2) : at(x, 0, 0)));
    }
    return merge(gs);
  });
}

function canopy(a: number, b: number) {
  const N = 8, R = 0.72, rows = 7, gs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < N; i++) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let k = 0; k <= 4; k++) {
      const t = (j / rows) * 1.32, phi = ((i + k / 4) / N) * Math.PI * 2, dip = 1 - 0.07 * (j / rows) * Math.sin((k / 4) * Math.PI);
      const r = Math.sin(t) * R * dip;
      pos.push(Math.cos(phi) * r, Math.cos(t) * R * 0.78 + (1 - dip) * 0.5, Math.sin(phi) * r);
      if (j < rows && k < 4) { const p = j * 5 + k; idx.push(p, p + 1, p + 5, p + 1, p + 6, p + 5); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    gs.push(paint(g, i % 2 ? a : b));
  }
  return merge(gs);
}
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
const UMBRELLAS: [number, number][] = [[0xe23b2e, 0xf7f3ea], [0x7b4fd6, 0xf7f3ea], [0x1b86d8, 0xffd65c]];

export const BALLOONS: [number, number, number, number][] = [
  [-0.55, 1.92, 0, 0x17ab7e], [0.02, 2.02, 0.12, 0xf5b21d], [0.6, 1.96, 0, 0xee5f9c], [-0.27, 1.4, 0.16, 0xe5342b], [0.36, 1.46, 0.1, 0x1b86d8],
];

type Mat = 'toy' | 'metal' | 'cloth';
/** Every piece of every item, by name. The crowd draws these in bulk; buildItem puts them together one at a time. */
export const PIECES = {
  ladder: { mat: 'toy', make: () => ladderGeometry(1.5, false).clone().applyMatrix4(at(0, 0, 0, 0, 0, Math.PI / 2)) },
  canopy0: { mat: 'cloth', make: () => canopy(...UMBRELLAS[0]) }, canopy1: { mat: 'cloth', make: () => canopy(...UMBRELLAS[1]) }, canopy2: { mat: 'cloth', make: () => canopy(...UMBRELLAS[2]) },
  stick: { mat: 'toy', make: () => merge([
    paint(cyl(0.032, 1.15, 0.032, 8), 0x6d6877, at(0, 0.72, 0)), paint(ball(0.055, 12), 0x1d1a26, at(0, 1.33, 0)),
    paint(tube([[0, 0.2, 0], [0, 0.05, 0], [0.07, -0.03, 0], [0.15, 0.02, 0], [0.16, 0.09, 0]], 0.045, 16), 0x8a4a1e)]) },
  coil: { mat: 'metal', make: () => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push([Math.cos(t * Math.PI * 8) * 0.24, t, Math.sin(t * Math.PI * 8) * 0.24]); }
    return paint(tube(pts, 0.04, 84, 5), 0xb4b8c6);
  } },
  springbase: { mat: 'toy', make: () => paint(cyl(0.36, 0.08, 0.36, 28), RED, at(0, 0.03, 0)) },
  springtop: { mat: 'toy', make: () => paint(cyl(0.38, 0.09, 0.38, 28), RED) },
  fanstand: { mat: 'toy', make: () => merge([
    paint(cyl(0.29, 0.1, 0.25, 24), 0x0f6f73, at(0, 0.05, 0)), paint(cyl(0.045, 0.4, 0.045, 10), 0xe9edf3, at(0, 0.27, 0)),
    paint(new THREE.TorusGeometry(0.5, 0.05, 10, 36), 0x0f6f73, at(0, 0.92, 0)), paint(new THREE.TorusGeometry(0.5, 0.022, 6, 36), 0xe9edf3, at(0, 0.92, 0.13)), paint(new THREE.TorusGeometry(0.28, 0.014, 6, 30), 0xe9edf3, at(0, 0.92, 0.15)),
    ...[0, 1, 2].map((i) => paint(cyl(0.013, 1, 0.013, 5), 0xe9edf3, at(0, 0.92, 0.14, 0, 0, (i * Math.PI) / 3)))]) },
  blades: { mat: 'toy', make: () => merge([
    ...[0, 1, 2, 3].map((i) => paint(ball(0.21, 14), 0x22c3b0, at(Math.cos((i * Math.PI) / 2) * 0.25, Math.sin((i * Math.PI) / 2) * 0.25, 0, 0.35, 0, (i * Math.PI) / 2, 1.05, 0.52, 0.16))),
    paint(ball(0.1, 14), RED, at(0, 0, 0.05))]) },
  duck: { mat: 'toy', make: () => {
    const Y = 0xf9c916;
    return merge([
      shade(paint(ball(0.5, 26), Y, at(0, 0.36, 0, 0, 0, 0, 1.12, 0.74, 0.9)), (_, y) => 0.82 + 0.24 * y), paint(ball(0.3, 22), Y, at(0.42, 0.82, 0)),
      paint(ball(0.2, 14), Y, at(-0.55, 0.55, 0, 0, 0, 0.5, 1.25, 0.75, 1)), paint(ball(0.13, 14), 0xf0651d, at(0.74, 0.8, 0, 0, 0, 0, 1.25, 0.5, 0.9)),
      ...[-1, 1].flatMap((z) => [paint(ball(0.05, 10), 0x1d1a26, at(0.54, 0.91, 0.23 * z)), paint(ball(0.018, 6), 0xffffff, at(0.56, 0.93, 0.275 * z)), paint(ball(0.24, 14), 0xf3b40c, at(-0.1, 0.42, 0.36 * z, 0, 0, 0.2, 1.3, 0.72, 0.5))])]);
  } },
  balloons: { mat: 'toy', make: () => merge(BALLOONS.map(([x, y, z, c]) => merge([
    shade(paint(ball(0.31, 16), c, at(x, y, z, 0, 0, 0, 1, 1.16, 1)), (_, h) => 0.9 + 0.35 * (h - y)), paint(new THREE.ConeGeometry(0.05, 0.08, 8), c, at(x, y - 0.38, z))]))) },
  strings: { mat: 'toy', make: () => merge(BALLOONS.map(([x, y, z]) => paint(tube([[0, 0, 0], [x * 0.35, (y - 0.4) * 0.55, z], [x, y - 0.4, z]], 0.014, 8, 4), 0xf7f3ea))) },
  cactus: { mat: 'toy', make: () => {
    const G = 0x25903a, gs = [
      paint(cyl(0.24, 0.3, 0.33, 24), 0xd9622b, at(0, 0.15, 0)), paint(cyl(0.35, 0.07, 0.35, 24), 0xe5733a, at(0, 0.3, 0)),
      paint(pill(0.22, 0.6, 18), G, at(0, 0.72, 0)), paint(ball(0.13, 14), 0xf0629f, at(0, 1.25, 0, 0, 0, 0, 1.1, 0.6, 1.1)),
      paint(tube([[0.18, 0.6, 0], [0.38, 0.6, 0], [0.44, 0.68, 0], [0.44, 0.95, 0]], 0.095, 16, 10), G), paint(ball(0.095, 12), G, at(0.44, 0.95, 0)),
      paint(tube([[-0.18, 0.5, 0], [-0.36, 0.5, 0], [-0.42, 0.58, 0], [-0.42, 0.8, 0]], 0.09, 16, 10), G), paint(ball(0.09, 12), G, at(-0.42, 0.8, 0))];
    for (let i = 0; i < 46; i++) { const a = i * 2.39996, y = 0.42 + (i % 15) * 0.045, r = 0.225; gs.push(paint(new THREE.ConeGeometry(0.014, 0.1, 4), 0xfaf3dc, at(Math.sin(a) * r, y, Math.cos(a) * r, Math.PI / 2, a, 0))); }
    return merge(gs);
  } },
  magnet: { mat: 'toy', make: () => merge([
    paint(tube([[0.3, 0.27, 0], [0, 0.27, 0], [-0.26, 0.38, 0], [-0.34, 0.58, 0], [-0.26, 0.78, 0], [0, 0.89, 0], [0.3, 0.89, 0]], 0.14, 32, 14), RED),
    paint(cyl(0.145, 0.2, 0.145, 16), 0xd6d9e2, at(0.39, 0.27, 0, 0, 0, Math.PI / 2)), paint(cyl(0.145, 0.2, 0.145, 16), 0xd6d9e2, at(0.39, 0.89, 0, 0, 0, Math.PI / 2))]) },
  clock: { mat: 'toy', make: () => merge([
    paint(cyl(0.44, 0.24, 0.44, 32), 0x1573c0, at(0, 0.6, 0, Math.PI / 2)), paint(cyl(0.36, 0.02, 0.36, 32), 0xfbf3e2, at(0, 0.6, 0.125, Math.PI / 2)),
    paint(pill(0.055, 0.16, 8), 0x1d1a26, at(-0.28, 0.13, 0, 0, 0, -0.5)), paint(pill(0.055, 0.16, 8), 0x1d1a26, at(0.28, 0.13, 0, 0, 0, 0.5)),
    paint(pill(0.032, 0.2, 8), 0x1d1a26, at(0.01, 0.71, 0.15)), paint(pill(0.032, 0.13, 8), 0x1d1a26, at(0.08, 0.56, 0.15, 0, 0, 1.05)),
    ...[0, 1, 2, 3].map((i) => paint(ball(0.03, 8), 0x1d1a26, at(Math.sin((i * Math.PI) / 2) * 0.29, 0.6 + Math.cos((i * Math.PI) / 2) * 0.29, 0.135)))]) },
  bells: { mat: 'toy', make: () => merge([
    paint(ball(0.19, 18), 0xf3a91c, at(-0.27, 1.06, 0, 0, 0, 0.5, 1, 0.75, 1)), paint(ball(0.19, 18), 0xf3a91c, at(0.27, 1.06, 0, 0, 0, -0.5, 1, 0.75, 1)),
    paint(ball(0.06, 10), 0x1d1a26, at(0, 1.12, 0))]) },
} satisfies Record<string, { mat: Mat; make: () => THREE.BufferGeometry }>;
export type Piece = keyof typeof PIECES;
export const pieceGeometry = (p: Piece) => once(p, PIECES[p].make);
export const pieceMaterial = (p: Piece): THREE.Material => ({ toy, metal, cloth })[PIECES[p].mat as Mat];

export function buildItem(kind: ItemKind, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const add = (name: string, p: Piece, y = 0) => { const m = mesh(pieceGeometry(p), pieceMaterial(p), p !== 'strings'); m.name = name; m.position.y = y; g.add(m); };
  switch (kind) {
    case 'umbrella': add('canopy', `canopy${(((variant % 3) + 3) % 3) as 0 | 1 | 2}`, 0.72); add('stick', 'stick'); break;
    case 'spring': add('coil', 'coil'); add('base', 'springbase'); add('top', 'springtop'); setSpring(g, 1); break;
    case 'fan': add('stand', 'fanstand'); add('blades', 'blades', 0.92); break;
    case 'balloons': add('balloons', 'balloons'); add('strings', 'strings'); break;
    case 'clock': add('clock', 'clock'); add('bells', 'bells'); break;
    default: add(kind, kind);
  }
  return g;
}
/** Sets how tall the spring stands (1 = relaxed). */
export function setSpring(g: THREE.Object3D, h: number) {
  const H = 0.85 * h;
  g.getObjectByName('coil')!.scale.set(1, H, 1); g.getObjectByName('coil')!.position.y = 0.06; g.getObjectByName('top')!.position.y = H + 0.08;
}
