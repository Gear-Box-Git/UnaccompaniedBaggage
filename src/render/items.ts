import * as THREE from 'three';
import type { ItemKind } from '../sim/types';
import { at, ball, cyl, merge, mesh, metal, paint, pill, toy, tube } from './geo';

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

export function buildItem(kind: ItemKind, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const add = (name: string, m: THREE.Object3D) => { m.name = name; g.add(m); return m; };
  switch (kind) {
    case 'ladder': {
      const m = mesh(ladderGeometry(1.5, false)); m.rotation.z = Math.PI / 2;
      add('ladder', m); break;
    }
    case 'umbrella': {
      const [a, b] = UMBRELLAS[variant % UMBRELLAS.length];
      const top = mesh(once(`canopy${variant % 3}`, () => canopy(a, b)), cloth); top.position.y = 0.72; add('canopy', top);
      add('stick', mesh(once('stick', () => merge([
        paint(cyl(0.028, 1.15, 0.028, 8), 0x8c8794, at(0, 0.72, 0)), paint(ball(0.05, 12), 0x1d1a26, at(0, 1.33, 0)),
        paint(tube([[0, 0.2, 0], [0, 0.05, 0], [0.07, -0.03, 0], [0.15, 0.02, 0], [0.16, 0.09, 0]], 0.042, 16), 0x8a4a1e)]))));
      break;
    }
    case 'spring': {
      const coil = mesh(once('coil', () => {
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 80; i++) { const t = i / 80; pts.push([Math.cos(t * Math.PI * 8) * 0.24, t, Math.sin(t * Math.PI * 8) * 0.24]); }
        return paint(tube(pts, 0.035, 160, 7), 0xc9ccd6);
      }), metal);
      add('coil', coil);
      add('base', mesh(once('springbase', () => paint(cyl(0.36, 0.07, 0.36, 28), RED, at(0, 0.03, 0)))));
      add('top', mesh(once('springtop', () => paint(cyl(0.38, 0.07, 0.38, 28), RED))));
      setSpring(g, 1); break;
    }
    case 'fan': {
      add('stand', mesh(once('fanstand', () => merge([
        paint(cyl(0.27, 0.08, 0.24, 24), 0xf4f1ea, at(0, 0.04, 0)), paint(cyl(0.035, 0.4, 0.035, 10), 0xf4f1ea, at(0, 0.26, 0)),
        paint(new THREE.TorusGeometry(0.5, 0.038, 10, 40), 0xf4f1ea, at(0, 0.92, 0)), paint(new THREE.TorusGeometry(0.5, 0.02, 8, 40), 0xf4f1ea, at(0, 0.92, 0.12)),
        ...[0, 1, 2].map((i) => paint(cyl(0.012, 1, 0.012, 6), 0xf4f1ea, at(0, 0.92, 0.13, 0, 0, (i * Math.PI) / 3)))]))));
      const blades = mesh(once('blades', () => merge([
        ...[0, 1, 2, 3].map((i) => paint(ball(0.21, 16), 0x17ab8e, at(Math.cos((i * Math.PI) / 2) * 0.25, Math.sin((i * Math.PI) / 2) * 0.25, 0, 0.35, 0, (i * Math.PI) / 2, 1.05, 0.52, 0.16))),
        paint(ball(0.1, 16), RED, at(0, 0, 0.05))])));
      blades.position.y = 0.92; add('blades', blades); break;
    }
    case 'duck': {
      add('duck', mesh(once('duck', () => {
        const Y = 0xf9c916;
        return merge([
          paint(ball(0.5, 28), Y, at(0, 0.36, 0, 0, 0, 0, 1.12, 0.74, 0.9)), paint(ball(0.3, 24), Y, at(0.42, 0.82, 0)),
          paint(ball(0.2, 18), Y, at(-0.55, 0.55, 0, 0, 0, 0.5, 1.25, 0.75, 1)), paint(ball(0.13, 16), 0xf0651d, at(0.74, 0.8, 0, 0, 0, 0, 1.25, 0.5, 0.9)),
          paint(ball(0.045, 12), 0x1d1a26, at(0.55, 0.92, 0.23)), paint(ball(0.24, 18), 0xf3b90f, at(-0.1, 0.42, 0.36, 0, 0, 0.2, 1.3, 0.72, 0.5))]);
      }))); break;
    }
    case 'balloons': {
      add('balloons', mesh(once('balloons', () => merge(BALLOONS.map(([x, y, z, c]) => merge([
        paint(ball(0.31, 24), c, at(x, y, z, 0, 0, 0, 1, 1.16, 1)), paint(new THREE.ConeGeometry(0.05, 0.08, 10), c, at(x, y - 0.38, z))]))))));
      add('strings', mesh(once('strings', () => merge(BALLOONS.map(([x, y, z]) =>
        paint(tube([[0, 0, 0], [x * 0.35, (y - 0.4) * 0.55, z], [x, y - 0.4, z]], 0.012, 10, 5), 0xf7f3ea)))), toy, false));
      break;
    }
    case 'cactus': {
      add('cactus', mesh(once('cactus', () => {
        const G = 0x2c9a3d, gs = [
          paint(cyl(0.24, 0.3, 0.33, 24), 0xd9622b, at(0, 0.15, 0)), paint(cyl(0.35, 0.07, 0.35, 24), 0xe5733a, at(0, 0.3, 0)),
          paint(pill(0.22, 0.6, 18), G, at(0, 0.72, 0)), paint(ball(0.13, 16), 0xf0629f, at(0, 1.25, 0, 0, 0, 0, 1.1, 0.6, 1.1)),
          paint(tube([[0.18, 0.6, 0], [0.38, 0.6, 0], [0.44, 0.68, 0], [0.44, 0.95, 0]], 0.095, 20, 12), G), paint(ball(0.095, 14), G, at(0.44, 0.95, 0)),
          paint(tube([[-0.18, 0.5, 0], [-0.36, 0.5, 0], [-0.42, 0.58, 0], [-0.42, 0.8, 0]], 0.09, 20, 12), G), paint(ball(0.09, 14), G, at(-0.42, 0.8, 0))];
        for (let i = 0; i < 46; i++) {
          const a = i * 2.39996, y = 0.42 + (i % 15) * 0.045, r = 0.225;
          gs.push(paint(new THREE.ConeGeometry(0.012, 0.085, 4), 0xfaf3dc, at(Math.sin(a) * r, y, Math.cos(a) * r, Math.PI / 2, a, 0)));
        }
        return merge(gs);
      }))); break;
    }
    case 'magnet': {
      add('magnet', mesh(once('magnet', () => merge([
        paint(tube([[0.3, 0.27, 0], [0, 0.27, 0], [-0.26, 0.38, 0], [-0.34, 0.58, 0], [-0.26, 0.78, 0], [0, 0.89, 0], [0.3, 0.89, 0]], 0.13, 40, 14), RED),
        paint(cyl(0.135, 0.17, 0.135, 16), 0xd6d9e2, at(0.38, 0.27, 0, 0, 0, Math.PI / 2)), paint(cyl(0.135, 0.17, 0.135, 16), 0xd6d9e2, at(0.38, 0.89, 0, 0, 0, Math.PI / 2))]))));
      break;
    }
    case 'clock': {
      add('clock', mesh(once('clock', () => merge([
        paint(cyl(0.44, 0.24, 0.44, 32), 0x1b86d8, at(0, 0.6, 0, Math.PI / 2)), paint(cyl(0.37, 0.02, 0.37, 32), 0xfbf3e2, at(0, 0.6, 0.125, Math.PI / 2)),
        paint(pill(0.05, 0.16, 8), 0x1d1a26, at(-0.28, 0.13, 0, 0, 0, -0.5)), paint(pill(0.05, 0.16, 8), 0x1d1a26, at(0.28, 0.13, 0, 0, 0, 0.5)),
        paint(pill(0.026, 0.2, 8), 0x1d1a26, at(0.01, 0.71, 0.15)), paint(pill(0.026, 0.13, 8), 0x1d1a26, at(0.08, 0.56, 0.15, 0, 0, 1.05)),
        ...[0, 1, 2, 3].map((i) => paint(ball(0.026, 8), 0x1d1a26, at(Math.sin((i * Math.PI) / 2) * 0.31, 0.6 + Math.cos((i * Math.PI) / 2) * 0.31, 0.135)))]))));
      add('bells', mesh(once('bells', () => merge([
        paint(ball(0.18, 20), 0xf3a91c, at(-0.27, 1.06, 0, 0, 0, 0.5, 1, 0.75, 1)), paint(ball(0.18, 20), 0xf3a91c, at(0.27, 1.06, 0, 0, 0, -0.5, 1, 0.75, 1)),
        paint(ball(0.06, 12), 0x1d1a26, at(0, 1.12, 0))]))));
      break;
    }
  }
  return g;
}
/** Sets how tall the spring stands (1 = relaxed). */
export function setSpring(g: THREE.Object3D, h: number) {
  const H = 0.85 * h;
  g.getObjectByName('coil')!.scale.set(1, H, 1); g.getObjectByName('coil')!.position.y = 0.06; g.getObjectByName('top')!.position.y = H + 0.08;
}
