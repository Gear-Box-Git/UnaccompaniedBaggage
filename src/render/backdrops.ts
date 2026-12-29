import * as THREE from 'three';
import type { Level } from '../sim/level';
import type { SimState } from '../sim/types';
import { at, ball, box, matte, merge, mesh, paint, toy } from './geo';
import type { Theme } from './themes';

export interface Backdrop extends THREE.Group { floorY: number; update?(S: SimState, now: number, dt: number): void }

/** What is behind and below the level. Each area has its own builder. */
export function buildBackdrop(L: Level, T: Theme): Backdrop {
  const g = new THREE.Group() as Backdrop, W = L.w, H = L.h, back = -2.1, pad = 26;
  g.floorY = -1.6;
  const wall = mesh(paint(new THREE.PlaneGeometry(W + pad * 2, H + 40), T.wall, at(W / 2, H / 2 + 4, back)), matte, false); g.add(wall);
  const floor = mesh(paint(new THREE.PlaneGeometry(W + pad * 2, 14), T.floor, at(W / 2, g.floorY, back + 7, -Math.PI / 2)), toy, false); g.add(floor);
  g.add(mesh(paint(box(W + pad * 2, 0.4, 0.12, 0.03, 1), T.skirting, at(W / 2, g.floorY + 0.2, back + 0.06)), matte, false));
  // Peach windows in white frames.
  const frames: THREE.BufferGeometry[] = [], panes: THREE.BufferGeometry[] = [], w = 4, gap = 0.75, h = 3.6;
  for (let y = Math.max(2.6, (H % 5) + 1.4); y < H + 8; y += 5.4) for (let x = -pad + 6; x < W + pad - 6; x += w + gap) {
    panes.push(paint(new THREE.PlaneGeometry(w - 0.1, h), 0xfdc98c, at(x + w / 2, y + h / 2, back + 0.02)));
    for (const [fx, fy, fw, fh] of [[w / 2, 0, w + 0.12, 0.13], [w / 2, h, w + 0.12, 0.13], [0, h / 2, 0.13, h], [w, h / 2, 0.13, h], [w / 2, h / 2, 0.1, h]]) frames.push(paint(box(fw, fh, 0.16, 0.03, 2), 0xf8f6f2, at(x + fx, y + fy, back + 0.09)));
  }
  g.add(mesh(merge(panes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xfdba74, emissiveIntensity: 0.18 }), false));
  g.add(mesh(merge(frames), toy));
  // Lost Property bins under every drop: whoever falls lands softly in here.
  const bins: THREE.BufferGeometry[] = [], cols = [0x86d3c6, 0xf08aa0, 0xf6dfae];
  let run = -1;
  for (let c = 0; c <= W; c++) {
    let open = c < W; for (let r = 0; r < H && open; r++) if (L.cells[r * W + c]) open = false;
    if (open && run < 0) run = c;
    if (!open && run >= 0) {
      const n = Math.max(1, Math.round((c - run) / 1.4));
      for (let i = 0; i < n; i++) {
        const x = run + ((i + 0.5) * (c - run)) / n, bw = Math.min(1.25, (c - run) / n - 0.12);
        bins.push(paint(box(bw, 0.95, 1.1, 0.05), 0xd92f22, at(x, g.floorY + 0.48, 0)));
        for (let j = 0; j < 9; j++) bins.push(paint(ball(0.2 + ((j * 7) % 3) * 0.035, 14), cols[(j + i) % 3], at(x + (((j * 0.37 + i * 0.2) % 1) - 0.5) * (bw - 0.3), g.floorY + 1 + ((j * 5) % 4) * 0.05, ((j * 0.61) % 1) * 0.7 - 0.3)));
      }
      run = -1;
    }
  }
  if (bins.length) g.add(mesh(merge(bins)));
  return g;
}
