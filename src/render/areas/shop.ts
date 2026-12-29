import * as THREE from 'three';
import { at, ball, box, cyl, merge, paint, tube } from '../geo';
import { flat, Kit, movers, PAD, wrap, type Backdrop } from './kit';

type G = THREE.BufferGeometry;
const M = new THREE.Matrix4();
const TONES = [0xf0629f, 0x7b4fd6, 0x3a8fe8, 0x17ab8e, 0xf3bb1c, 0xf2801d, 0xe5342b, 0xc98f4a];

/** Duty free: pink walls, tall lit shelves of bottles, boxes and perfume, lamps and display tables. */
export function shop(k: Kit): Backdrop {
  const z = k.back, tone = (p = 0.6) => k.pale(k.pick(TONES), p), cream = 0xfff5ee, gold = k.pale(0xd7a957, 0.2), glow: THREE.Vector3[] = [];
  k.wall([], 1, 1, 0); k.floor();
  // Checkerboard floor.
  const tile = k.pale(0xdcb3c0, 0.15); for (let x = -PAD; x < k.W + PAD; x += 2) for (let j = 0; j < 6; j++) if ((Math.round(x / 2) + j) % 2) k.dull.push(paint(new THREE.PlaneGeometry(2, 2), tile, at(x + 1, k.floorY + 0.005, z + 1 + j * 2, -Math.PI / 2)));
  k.bins();
  /** Things to buy, standing on y=0, no wider than 0.34. */
  const goods = [
    (): G[] => { const c = tone(), h = k.between(0.3, 0.42); return [paint(cyl(0.11, h, 0.11, 10), c, at(0, h / 2, 0)), paint(cyl(0.045, 0.2, 0.09, 8), c, at(0, h + 0.09, 0)), paint(cyl(0.055, 0.07, 0.055, 8), gold, at(0, h + 0.2, 0)), paint(cyl(0.114, h * 0.42, 0.114, 10), cream, at(0, h * 0.45, 0))]; },
    (): G[] => { const h = k.between(0.26, 0.5); return [paint(box(0.3, h, 0.22, 0.02, 1), tone(), at(0, h / 2, 0)), paint(box(0.31, h * 0.22, 0.225, 0.01, 1), cream, at(0, h * 0.55, 0))]; },
    (): G[] => [paint(box(0.27, 0.27, 0.16, 0.06, 2), tone(0.64), at(0, 0.135, 0)), paint(cyl(0.045, 0.09, 0.045, 8), gold, at(0, 0.31, 0)), paint(ball(0.075, 10), gold, at(0, 0.4, 0))],
    (): G[] => [paint(ball(0.15, 10), tone(), at(0, 0.14, 0, 0, 0, 0, 1, 0.92, 1)), paint(cyl(0.09, 0.07, 0.09, 10), cream, at(0, 0.29, 0))],
    (): G[] => { const c = tone(); return [paint(box(0.32, 0.3, 0.2, 0.02, 1), c, at(0, 0.15, 0)), paint(box(0.05, 0.31, 0.21, 0.01, 1), cream, at(0, 0.15, 0)), ...[-1, 1].map((s) => paint(new THREE.TorusGeometry(0.055, 0.018, 5, 10), cream, at(s * 0.055, 0.35, 0)))]; },
  ];
  const shelf = (w: number, rows: number): G[] => {
    const rh = 0.92, h = rows * rh + 0.3, wood = k.pale(0xf3d9cf, 0.15), back = k.pale(0xe9a3ba, 0.6), gs = [paint(box(w, h, 0.1, 0.03, 1), back, at(0, h / 2, 0.02)), ...[-1, 1].map((s) => paint(box(0.14, h + 0.1, 0.52, 0.04, 1), wood, at((s * w) / 2, h / 2, 0.24))), paint(box(w + 0.3, 0.24, 0.6, 0.06, 2), wood, at(0, h + 0.08, 0.26))];
    for (let r = 0; r < rows; r++) {
      const y = 0.12 + r * rh, kind = k.pick(goods); gs.push(paint(box(w - 0.1, 0.09, 0.46, 0.02, 1), wood, at(0, y, 0.25)), paint(box(w - 0.2, 0.03, 0.02, 0.005, 1), gold, at(0, y - 0.01, 0.485)));
      for (let x = -w / 2 + 0.32; x < w / 2 - 0.2; x += 0.37) if (k.rnd() < 0.9) gs.push(...(k.rnd() < 0.78 ? kind : k.pick(goods))().map((g) => g.applyMatrix4(at(x, y + 0.045, 0.27))));
    }
    return gs;
  };
  // Shelves in bays, standing on a ledge just under where the bags walk, with arches and posters between.
  let y0 = k.deck - 0.1; while (y0 > k.floorY + 4.6) y0 -= 4.6;
  const wide = k.pick([3.2, 3.8, 4.4]);
  for (let y = y0, r = 0; y < k.H + 6; y += 4.9, r++) {
    k.gloss.push(paint(box(k.W + PAD * 2, 0.16, 0.7, 0.04, 1), k.pale(0xffffff, 0.35), at(k.W / 2, y - 0.08, z + 0.3)), paint(box(k.W + PAD * 2, 0.05, 0.04, 0.01, 1), gold, at(k.W / 2, y - 0.04, z + 0.66)));
    for (let x = -9 + k.rnd() * 3 + (r % 2) * 2, i = 0; x < k.W + 9; x += wide + 1.5, i++) {
      if ((i + r) % 3 === 2) {
        // Arched niche with one grand bottle.
        const c = k.pale(0xf0829f, 0.68); k.gloss.push(paint(box(2.2, 2.4, 0.08, 0.05, 1), c, at(x, y + 1.25, z + 0.03)), paint(cyl(1.1, 0.08, 1.1, 32), c, at(x, y + 2.45, z + 0.03, Math.PI / 2)), paint(tube(Array.from({ length: 13 }, (_, j) => { const a = (j / 12) * Math.PI; return [Math.cos(a) * 1.14, 2.45 + Math.sin(a) * 1.14, 0] as [number, number, number]; }), 0.07, 30, 6), cream, at(x, y, z + 0.1)), ...[-1, 1].map((s) => paint(cyl(0.07, 2.45, 0.07, 8), cream, at(x + s * 1.14, y + 1.22, z + 0.1))));
        const t = tone(0.52); k.put(k.gloss, [paint(box(1.3, 0.45, 0.5, 0.06, 2), cream, at(0, 0.22, 0)), paint(box(0.86, 0.86, 0.36, 0.2, 3), t, at(0, 0.9, 0)), paint(box(0.6, 0.3, 0.37, 0.08, 2), cream, at(0, 0.88, 0)), paint(cyl(0.13, 0.2, 0.13, 12), gold, at(0, 1.42, 0)), paint(ball(0.24, 16), gold, at(0, 1.68, 0))], x, y, z + 0.45); glow.push(new THREE.Vector3(x + 0.3, y + 1.9, z + 0.8));
      } else { k.put(k.gloss, shelf(wide, 4), x, y, z, 1); for (let j = 0; j < 2; j++) glow.push(new THREE.Vector3(x + k.between(-wide / 2, wide / 2), y + 0.5 + Math.floor(k.rnd() * 4) * 0.92, z + 0.55)); }
    }
  }
  k.along(2.2, 0.36, (x, y) => {
    const r = k.rnd(); if (r < 0.3) return k.put(k.gloss, k.plant(1.2), x, y, z + 1.0, 1.1);
    if (r < 0.65) { const gs: G[] = [paint(cyl(0.72, 0.1, 0.72, 28), cream, at(0, 0.72, 0)), paint(cyl(0.12, 0.7, 0.3, 14), gold, at(0, 0.35, 0))]; for (const [a, b, s] of [[-0.35, 0, 1], [0.1, 0.05, 1.1], [0.42, 0, 0.9], [0.05, 0.36, 0.85]]) gs.push(...goods[4]().map((g) => g.applyMatrix4(at(a, 0.77 + b, 0, 0, 0, 0, s)))); return k.put(k.gloss, gs, x, y, z + 1.25); }
    k.put(k.gloss, k.barrier(2, 0x8f4a80), x, y, z + 1.4);
  });
  // Lamps on long cords.
  for (let x = k.between(-5, -2); x < k.W + 6; x += k.between(3.6, 5.4)) { const y = k.deck + k.between(5.2, 6.6); k.put(k.gloss, [paint(cyl(0.018, 9, 0.018, 5), gold, at(0, 4.6, 0)), paint(ball(0.36, 18), cream, at(0, 0, 0)), paint(cyl(0.12, 0.14, 0.2, 14), gold, at(0, 0.36, 0))], x, y, z + 1.3); }
  const sparkle = movers(merge([0, Math.PI / 2].map((a) => paint(new THREE.OctahedronGeometry(1), 0xffffff, at(0, 0, 0, 0, 0, a, 1, 0.16, 0.16)))), Math.min(40, glow.length), flat); k.g.add(sparkle);
  return k.done((_S, now, _dt, calm) => { for (let i = 0; i < sparkle.count; i++) { const p = glow[i], s = calm ? 0 : Math.max(0, Math.sin(wrap(now * 0.5 + i * 0.618, 3) * Math.PI)) * (wrap(now * 0.5 + i * 0.618, 3) < 1 ? 0.16 : 0); sparkle.setMatrixAt(i, M.makeScale(s + 0.0001, s + 0.0001, s + 0.0001).setPosition(p)); } sparkle.instanceMatrix.needsUpdate = true; });
}
