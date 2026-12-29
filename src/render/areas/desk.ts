import * as THREE from 'three';
import { at, ball, blend, box, cyl, paint, ramp } from '../geo';
import type { Theme } from '../themes';

type G = THREE.BufferGeometry;
const slab = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, rz = 0, r = 0.03) => paint(box(w, h, d, r, 1), c, at(x, y, z, 0, 0, rz));
const disc = (r: number, c: number, x: number, y: number, z: number, sx = 1, sy = 1) => paint(new THREE.CircleGeometry(r, 20), c, at(x, y, z, 0, 0, 0, sx, sy, 1));

/**
 * What is set into the front of the check-in blocks: posters, a luggage belt behind a window, a parked trolley, a grille or a row of lights.
 * `(x, y)` is the middle, `z` the face of the block. All of it is washed towards the colour of the block, and joins its mesh.
 */
export function deskPanel(n: number, x: number, y: number, z: number, tall: boolean, T: Theme): G[] {
  const gs: G[] = [], wash = (c: number, k = 0.36) => blend(c, T.fill, k), cream = wash(0xf8f1e2, 0.12), dark = blend(T.fillTrim, 0x14333c, 0.55), orange = wash(0xf0a02a), steel = wash(0xc3c8d4);
  const add = (...g: G[]) => gs.push(...g);
  if (!tall) {
    if (n % 3 === 0) { add(slab(1.7, 0.6, 0.05, dark, x, y, z)); for (let i = 0; i < 4; i++) add(slab(1.56, 0.07, 0.08, T.fillTrim, x, y - 0.2 + i * 0.135, z + 0.01)); } else if (n % 3 === 1) {
      add(slab(1.7, 0.6, 0.06, T.fillTrim, x, y, z), slab(1.6, 0.5, 0.06, wash(0x1f6379, 0.1), x, y, z + 0.02));
      for (const i of [0, 1, 2]) for (const s of [-1, 1]) add(slab(0.24, 0.075, 0.03, cream, x - 0.42 + i * 0.42, y + s * 0.072, z + 0.06, -s * 0.72, 0.01));
    } else { add(slab(1.7, 0.6, 0.06, T.fillTrim, x, y, z), slab(1.58, 0.48, 0.06, T.fill, x, y, z + 0.02)); for (const i of [-1, 0, 1]) add(disc(0.09, wash(0xffe2a6, 0.1), x + i * 0.45, y, z + 0.055)); }
    return gs;
  }
  switch (n % 6) {
    case 0: case 2: case 4: {
      // Posters in cream frames: a plane at dawn, a palm beach, a mountain.
      const W = 1.26, H = 1.56, f = z + 0.055, sky = [[0xffd9a0, 0x8fd0e6], [0xffc08a, 0xf58fa0], [0xfbe3b8, 0x86c4de]][(n % 6) / 2];
      add(slab(W + 0.16, H + 0.16, 0.08, cream, x, y, z), ramp(new THREE.PlaneGeometry(W, H), wash(sky[0], 0.12), wash(sky[1], 0.12), y - H / 2, y + H / 2, at(x, y, f)));
      if (n % 6 === 0) { const c = wash(0xfaf6ee, 0.05), s = 0.42; add(disc(0.2, wash(0xf3bb1c), x + 0.3, y - 0.3, f + 0.005), slab(0.86, 0.17, 0.02, c, x, y + 0.14, f + 0.015, s, 0.01), slab(0.14, 0.62, 0.02, c, x + 0.04, y + 0.16, f + 0.02, s + 0.45, 0.01), slab(0.1, 0.3, 0.02, wash(0xe5342b), x - 0.34, y + 0.06, f + 0.02, s + 0.35, 0.01)); }
      if (n % 6 === 2) {
        add(disc(0.24, wash(0xfff0c0, 0.05), x - 0.26, y + 0.16, f + 0.005), slab(W, 0.42, 0.01, wash(0x2b8fb0), x, y - H / 2 + 0.29, f + 0.008, 0, 0.001), slab(W, 0.18, 0.012, wash(0xf6dfae), x, y - H / 2 + 0.09, f + 0.012, 0, 0.001), slab(0.07, 0.8, 0.02, wash(0x8a5a34), x + 0.24, y - 0.24, f + 0.02, -0.12, 0.01));
        for (const a of [-0.35, 0.4, 2.7, 3.5]) add(disc(0.21, wash(0x2f9a62), x + 0.29 + Math.cos(a) * 0.18, y + 0.17 + Math.sin(a) * 0.12, f + 0.035, 1, 0.34));
      }
      if (n % 6 === 4) {
        const tri = (cx: number, w: number, h: number, c: number, d: number) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); return paint(new THREE.ShapeGeometry(s), c, at(cx, y - H / 2 + 0.24, f + d)); };
        add(tri(x - 0.18, 0.9, 0.86, wash(0x6a3cc9, 0.35), 0.005), tri(x + 0.28, 0.68, 0.6, wash(0x4b64b8, 0.3), 0.01), slab(W, 0.26, 0.012, wash(0x3a9a5a), x, y - H / 2 + 0.13, f + 0.012, 0, 0.001), disc(0.13, wash(0xfff0c0, 0.05), x + 0.36, y + 0.42, f + 0.005));
      }
      break;
    }
    case 1: case 5: {
      // A window on to a luggage belt: plain cases, no faces, so nobody mistakes them for passengers.
      add(slab(1.72, 1.42, 0.08, steel, x, y, z), slab(1.54, 1.24, 0.08, dark, x, y, z + 0.015), slab(1.54, 0.1, 0.05, steel, x, y - 0.3, z + 0.06), slab(1.54, 0.14, 0.04, orange, x, y - 0.42, z + 0.06));
      const c = n % 6 === 1 ? [0xe5342b, 0x1b86d8] : [0x6a3cc9, 0xf3bb1c];
      for (const [i, s] of [-1, 1].entries()) { const px = x + s * 0.36, w = i ? 0.44 : 0.52, h = i ? 0.42 : 0.34; add(slab(w, h, 0.05, wash(c[i], 0.42), px, y - 0.24 + h / 2, z + 0.055, 0, 0.05), slab(0.16, 0.05, 0.03, dark, px, y - 0.2 + h, z + 0.05, 0, 0.01), slab(w, 0.025, 0.02, dark, px, y - 0.24 + h / 2, z + 0.08, 0, 0.005)); }
      for (let i = 0; i < 5; i++) add(slab(0.26, 0.24, 0.03, blend(dark, T.fill, i % 2 ? 0.28 : 0.16), x - 0.6 + i * 0.3, y + 0.5, z + 0.06, 0, 0.01));
      break;
    }
    default: {
      // Two trolleys pushed together in their bay.
      add(slab(1.72, 1.42, 0.06, T.fillTrim, x, y, z), slab(1.6, 1.3, 0.06, dark, x, y, z + 0.015), slab(1.6, 0.12, 0.05, orange, x, y + 0.56, z + 0.05));
      for (const s of [0, 1]) { const q = x - 0.36 + s * 0.46, f = z + 0.06 + s * 0.012; add(slab(0.8, 0.07, 0.04, steel, q + 0.06, y - 0.4, f, 0, 0.01), slab(0.06, 0.92, 0.04, steel, q - 0.3, y + 0.03, f, 0.12, 0.01), slab(0.06, 0.24, 0.04, wash(0xe5342b), q - 0.42, y + 0.42, f + 0.01, 1.2, 0.01), slab(0.5, 0.05, 0.04, steel, q - 0.08, y - 0.12, f, 0, 0.01)); for (const w of [-0.2, 0.32]) add(paint(cyl(0.08, 0.05, 0.08, 14), steel, at(q + w, y - 0.5, f, Math.PI / 2))); }
      add(paint(ball(0.05, 8), orange, at(x + 0.68, y + 0.36, z + 0.05)));
    }
  }
  return gs;
}
