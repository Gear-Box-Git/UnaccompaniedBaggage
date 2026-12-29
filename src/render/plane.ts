import * as THREE from 'three';
import { at, ball, box, cyl, merge, paint, pill, tube } from './geo';

export interface PlanePaint { body: number; trim: number; glass: number; wing: number; tyre: number; metal: number; badge?: boolean }
/**
 * Our own little airliner, nose to the right, about 22 units long. The belly sweeps up to the tail
 * and the wheels stand on y=0. `lite` leaves out what cannot be seen from far away.
 */
export function planeGeometry(p: PlanePaint, lite = false): THREE.BufferGeometry {
  const R = 1.75, CY = 3.3, gs: THREE.BufferGeometry[] = [];
  // Fuselage: a lathe along x whose top line stays level while the belly rises.
  const prof: [number, number][] = [[-10.4, 0.02], [-10.3, 0.3], [-9.6, 0.52], [-7.5, 1.0], [-5, 1.5], [-3.2, R], [6.6, R], [8, 1.66], [9.2, 1.4], [10.1, 1.02], [10.7, 0.58], [10.95, 0.02]];
  const body = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(r, x)), lite ? 14 : 36); body.rotateZ(-Math.PI / 2);
  const pos = body.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); let r = R; for (let j = 1; j < prof.length; j++) if (x <= prof[j][0]) { const k = (x - prof[j - 1][0]) / (prof[j][0] - prof[j - 1][0]); r = prof[j - 1][1] + (prof[j][1] - prof[j - 1][1]) * k; break; } pos.setY(i, pos.getY(i) + (x < 0 ? (R - r) * 0.94 : (r - R) * 0.35)); }
  body.computeVertexNormals(); gs.push(paint(body, p.body, at(0, CY, 0)));
  const fin = (pts: [number, number][], t: number, m: THREE.Matrix4, c: number) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); gs.push(paint(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: !lite, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), c, m)); };
  fin([[-10.2, 0], [-6.4, 0], [-8.7, 4.3], [-10.5, 4.3]], 0.22, at(0, CY + R - 0.35, -0.11), p.trim);
  fin([[-10.0, 0], [-8.0, 0], [-9.3, 2.6], [-10.2, 2.6]], 0.12, at(0, CY + 1.2, 0.2, Math.PI / 2 - 0.08), p.body);
  fin([[-10.0, 0], [-8.0, 0], [-9.3, -2.6], [-10.2, -2.6]], 0.12, at(0, CY + 1.2, -0.2, Math.PI / 2 + 0.08), p.body);
  // Wings, engines and a stripe.
  fin([[-1.4, 0], [3.2, 0], [-0.6, 7.4], [-2.4, 7.4]], 0.2, at(0, CY - 0.75, 1.1, Math.PI / 2 - 0.1), p.wing);
  if (!lite) fin([[-1.4, 0], [3.2, 0], [-0.6, -7.4], [-2.4, -7.4]], 0.2, at(0, CY - 0.75, -1.1, Math.PI / 2 + 0.1), p.wing);
  gs.push(paint(pill(0.72, 1.5, 24), p.trim, at(1.7, CY - 1.55, 3.4, 0, 0, Math.PI / 2)), paint(cyl(0.6, 0.12, 0.6, 24), p.glass, at(3.0, CY - 1.55, 3.4, 0, 0, Math.PI / 2, 1)));
  for (const s of lite ? [1] : [1, -1]) gs.push(paint(box(9.8, 0.2, 0.08, 0.04, 1), p.trim, at(1.7, CY - 0.32, s * (R - 0.02))));
  // Windows, a door, a friendly nose.
  const n = lite ? 9 : 14; for (let i = 0; i < n; i++) gs.push(paint(box(0.36, 0.5, 0.1, 0.09, lite ? 1 : 3), p.glass, at(-2.7 + (i * 8.8) / (n - 1), CY + 0.5, R - 0.1, -0.29)));
  gs.push(paint(box(0.9, 0.52, 1.5, 0.12, 2), p.glass, at(9.35, CY + 0.55, 0, 0, 0, -0.42)));
  if (!lite) {
    gs.push(paint(box(0.95, 1.7, 0.06, 0.1, 3), p.wing, at(7.3, CY + 0.15, R - 0.06)), paint(ball(0.06, 8), p.metal, at(7.62, CY + 0.1, R)));
    gs.push(paint(tube([[8.7, CY - 0.55, 1.42], [9.4, CY - 0.78, 1.12], [10.1, CY - 0.72, 0.72]], 0.045, 16, 6), p.trim));
  }
  for (const [x, z] of [[0.4, 0.9], [0.4, -0.9], [8.2, 0]] as const) {
    gs.push(paint(cyl(0.09, 1.3, 0.09, 10), p.metal, at(x, 1.05, z)));
    for (const s of [-0.22, 0.22]) gs.push(paint(cyl(0.46, 0.26, 0.46, lite ? 12 : 24), p.tyre, at(x, 0.46, z + s, Math.PI / 2)));
  }
  // Tail badge: a suitcase with a smile.
  if (p.badge) { const x = -9.05, y = CY + R + 1.7, z = 0.18, w = 0xffffff; gs.push(paint(box(1.15, 0.86, 0.08, 0.16, 3), w, at(x, y, z)), paint(new THREE.TorusGeometry(0.24, 0.07, 8, 20, Math.PI), w, at(x, y + 0.43, z)), paint(box(1.17, 0.05, 0.1, 0.01, 1), p.trim, at(x, y - 0.02, z)), ...[-1, 1].map((s) => paint(ball(0.085, 10), 0x1d1a26, at(x + s * 0.18, y + 0.2, z + 0.05, 0, 0, 0, 1, 1.2, 0.4)))); }
  return merge(gs);
}
/** One flat colour, for silhouettes far away. */
export const shadowPlane = (c: number) => planeGeometry({ body: c, trim: c, glass: c, wing: c, tyre: c, metal: c }, true);
