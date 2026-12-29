import * as THREE from 'three';
import { at, ball, box, cyl, matte, merge, mesh, paint, toy, tube } from '../../render/geo';
import { curtain, fade, folded, frame, ground, carton, shaft, wall } from '../props';
import type { Light, Stage } from '../stage';
import { rnd } from '../time';

export const SHELF = [0.32, 2.2, 3.75] as const;
export const HATCH = { x: 4, z: -1.2, w: 1.75, h: 1.75 };
export const NIGHT: Light = { bg: 0x141a38, sun: 0x9fb8ff, power: 1.5, from: [7, 6, 7], sky: 0x6f86d8, ground: 0x2a2140, fill: 0.62, env: 0.14 };
export const EVENING: Light = { bg: 0x3a2b45, sun: 0xffd9a0, power: 2.1, from: [-3, 9, 9], sky: 0xffe9cf, ground: 0x6b4a55, fill: 0.85, env: 0.32 };

/** The Lost Property office at the far end of the airport. The first and the last place in the story. */
export function lostProperty(s: Stage) {
  const W = 0x59618f, HX = HATCH.x, win: [number, number, number, number] = [2.75, 2.75, 5.45, 5.15];
  s.add(wall(-14, 0, 14, 11, -1.2, W, [win, [HX - 0.72, -0.01, HX + 0.72, 1.5]]));
  s.add(ground(-14, 14, -1.2, 9, 0, 0x4a4468, matte));
  s.add(fade(-8, -2, 22, 14, -16, [[0, 0x35458f], [0.45, 0x1c2660], [1, 0x0d1233]]));
  const stars: THREE.BufferGeometry[] = []; for (let i = 0; i < 46; i++) stars.push(paint(ball(0.03 + rnd(i) * 0.035, 5), 0xffffff, at(1 + rnd(i + 50) * 16, 3.2 + rnd(i + 99) * 7, -15.5)));
  s.add(new THREE.Mesh(merge(stars), new THREE.MeshBasicMaterial({ color: 0xdfe8ff })));
  s.add(mesh(merge([...frame(...win, -1.14, 0xcfd3ea, 0.15, 1), paint(box(3.2, 0.12, 0.4, 0.04), 0xcfd3ea, at(4.1, 2.68, -1.02)), paint(box(28, 0.32, 0.1, 0.03, 1), 0x3d4370, at(0, 0.16, -1.15))])));

  s.add(new THREE.Mesh(paint(ball(0.62, 28), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xf4efdc, toneMapped: false })), 8.6, 7.6, -15);
  // Shelves, with everything nobody came back for.
  const wood = 0x8d5a3c, gs: THREE.BufferGeometry[] = [], X0 = -4.75, X1 = 2.05, mid = (X0 + X1) / 2;
  for (const y of [...SHELF, 5.35]) gs.push(paint(box(X1 - X0 + 0.1, 0.11, 1.3, 0.03, 2), wood, at(mid, y - 0.055, -0.4)));
  for (const x of [X0, X1]) gs.push(paint(box(0.13, 5.4, 1.34, 0.03, 2), 0x7a4b32, at(x, 2.7, -0.4)));
  gs.push(paint(box(X1 - X0, 5.2, 0.05, 0.01, 1), 0x4d3444, at(mid, 2.72, -1.08)));
  s.add(mesh(merge(gs)));
  const junk = mesh(merge([
    ...carton(-0.55, SHELF[1], -0.55, 0.9, 0.62, 0.8), ...carton(-0.62, SHELF[1] + 0.62, -0.6, 0.6, 0.42, 0.6, 0xb97a3e), ...carton(-2.2, SHELF[2], -0.6, 0.8, 0.85, 0.7), ...carton(1.15, SHELF[2], -0.55, 1.1, 0.5, 0.8, 0xb97a3e), ...carton(-0.35, SHELF[0], -0.6, 0.75, 1.05, 0.7),
    // A lost ball, a hat and one glove.
    paint(ball(0.3, 20), 0xe5342b, at(1.05, SHELF[2] + 0.8, -0.45)), paint(cyl(0.42, 0.04, 0.42, 24), 0x3a2a3a, at(-2.2, SHELF[2] + 0.87, -0.55)), paint(cyl(0.26, 0.26, 0.23, 24), 0x3a2a3a, at(-2.2, SHELF[2] + 1, -0.55)), paint(cyl(0.268, 0.06, 0.262, 24), 0xe5342b, at(-2.2, SHELF[2] + 0.92, -0.55)),
  ])); s.add(junk);
  // Cobwebs in two corners.
  const web = (x: number, y: number, d: number) => [1, 2, 3].flatMap((k) => [paint(tube([[x + d * 0.17 * k, y, 0.2], [x + d * 0.09 * k, y - 0.09 * k, 0.2], [x, y - 0.17 * k, 0.2]], 0.006, 8, 4), 0xe6e6ff)]).concat([0.2, 0.8, 1.35].map((a) => paint(cyl(0.005, 0.6, 0.005, 4), 0xe6e6ff, at(x + d * Math.sin(a) * 0.28, y - Math.cos(a) * 0.28, 0.2, 0, 0, d * a))));
  const webs = s.add(new THREE.Mesh(merge([...web(X0 + 0.08, 5.28, 1), ...web(X1 - 0.08, SHELF[2] - 0.12, -1)]), new THREE.MeshBasicMaterial({ color: 0xaeb6e8, transparent: true, opacity: 0.4 })));

  // The way out.
  s.add(mesh(merge([paint(box(0.2, 1.72, 0.34, 0.05), 0xeea030, at(HX - 0.8, 0.85, -1.12)), paint(box(0.2, 1.72, 0.34, 0.05), 0xeea030, at(HX + 0.8, 0.85, -1.12)), paint(box(1.95, 0.26, 0.42, 0.08), 0xeea030, at(HX, 1.62, -1.1))])));
  const glow = s.add(fade(HX - 1.6, -0.2, HX + 1.6, 2, -4.2, [[0, 0xffb35c], [1, 0xffe2a8]])); s.add(ground(HX - 1.6, HX + 1.6, -4.2, -1.2, 0.002, 0xd99a5a, matte));
  const flaps = curtain(1.42, 1.44, 6); s.add(flaps.node, HX, 1.5, -1.12); flaps.node.rotation.y = Math.PI / 2;
  const spill = s.add(shaft([[HX - 0.6, 0.012, -1.1], [HX + 0.6, 0.012, -1.1], [HX + 1.3, 0.012, 1.4], [HX - 1.3, 0.012, 1.4]], 0xffb35c, 0));

  // Picture signs: a case with a question, and the way to the planes.
  const sign = signBoard((x) => {
    x.beginPath(); x.roundRect(120, 78, 170, 128, 22); x.fill(); x.lineWidth = 14; x.strokeStyle = '#1d1a26'; x.beginPath(); x.roundRect(170, 44, 70, 50, 16); x.stroke();
    x.fillStyle = '#ffd21f'; x.fillRect(120, 134, 170, 9); x.fillStyle = '#1d1a26'; x.font = '800 190px "Rubik Variable", Arial, sans-serif'; x.textAlign = 'center'; x.fillText('?', 365, 196);
  }); s.add(sign, -1.35, 6.15, -1.05);
  s.add(signBoard((x) => {
    x.translate(190, 128); x.rotate(0.35); x.beginPath(); x.ellipse(0, 0, 104, 19, 0, 0, 7); x.fill(); for (const d of [-1, 1]) { x.beginPath(); x.moveTo(26, 0); x.lineTo(-34, d * 92); x.lineTo(-62, d * 92); x.lineTo(-22, 0); x.fill(); x.beginPath(); x.moveTo(-66, 0); x.lineTo(-96, d * 40); x.lineTo(-112, d * 40); x.lineTo(-92, 0); x.fill(); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.moveTo(350, 150); x.lineTo(470, 150); x.lineTo(410, 220); x.fill(); x.fillRect(392, 50, 36, 110);
  }), HX, 2.1, -1.05).scale.setScalar(0.62);

  // Umbrellas. Nobody ever looks at the umbrellas.
  const stand = new THREE.Vector3(-5.75, 0, 0.1);
  s.add(mesh(merge([paint(cyl(0.4, 0.75, 0.34, 24), 0x6f7690, at(stand.x, 0.38, stand.z)), paint(new THREE.TorusGeometry(0.4, 0.035, 8, 28), 0xaab1cc, at(stand.x, 0.75, stand.z, Math.PI / 2)), paint(cyl(0.37, 0.02, 0.37, 24), 0x262238, at(stand.x, 0.72, stand.z))])));
  const umbrellas = [0xe23b2e, 0x17ab8e, 0x1b86d8].map((c, i) => { const m = mesh(folded(c)); s.add(m, stand.x + (i - 1) * 0.25, 0.2, stand.z + (i % 2 ? -0.1 : 0.08)); m.rotation.z = -(i - 1) * 0.14; return m; });
  const beam = s.add(shaft([[2.8, 5.1, -1.1], [5.4, 5.1, -1.1], [0.6, 0, 3.6], [-3.4, 0, 3.6]], 0x9fb8ff, 0.16));
  return { flaps, spill, glow, junk, webs, umbrellas, beam, stand, sign };
}

function signBoard(draw: (x: CanvasRenderingContext2D) => void) {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#ffd21f'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#1d1a26'; draw(x);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshStandardMaterial({ map, roughness: 0.6 })); p.position.z = 0.07; g.add(mesh(paint(box(2.05, 1.1, 0.12, 0.06), 0x2a2740), toy), p); return g;
}
