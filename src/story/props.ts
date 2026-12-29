import * as THREE from 'three';
import { at, ball, box, cyl, matte, merge, mesh, paint, pill, toy, tube } from '../render/geo';
import { INK } from '../render/palette';
import type { Puppet } from './cast';
import { c01, rnd, smooth } from './time';

/** A flat sheet facing us. */
export const sheet = (x0: number, y0: number, x1: number, y1: number, z: number, colour: number, m: THREE.Material = matte) => mesh(paint(new THREE.PlaneGeometry(x1 - x0, y1 - y0), colour, at((x0 + x1) / 2, (y0 + y1) / 2, z)), m, false);
export const ground = (x0: number, x1: number, z0: number, z1: number, y: number, colour: number, m: THREE.Material = toy) => mesh(paint(new THREE.PlaneGeometry(x1 - x0, z1 - z0), colour, at((x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2)), m, false);
/** A sheet that fades through colours from bottom to top, unlit: skies and glows. */
export function fade(x0: number, y0: number, x1: number, y1: number, z: number, stops: [number, number][], opts: { opacity?: number; add?: boolean } = {}) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 1, 24), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / (y1 - y0) + 0.5; let j = 0; while (j < stops.length - 2 && k > stops[j + 1][0]) j++;
    a.setHex(stops[j][1]).lerp(b.setHex(stops[j + 1][1]), c01((k - stops[j][0]) / (stops[j + 1][0] - stops[j][0]))); col.set([a.r, a.g, a.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, ...(opts.opacity !== undefined || opts.add ? { transparent: true, opacity: opts.opacity ?? 1, depthWrite: false, blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending } : {}) }));
  return m;
}
/** A soft slanted shaft of light. */
export function shaft(pts: [number, number, number][], colour: number, opacity: number) {
  const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))); g.setIndex([0, 1, 2, 0, 2, 3]);
  const c = new THREE.Color(colour); g.setAttribute('color', new THREE.Float32BufferAttribute([c.r, c.g, c.b, 1, c.r, c.g, c.b, 1, c.r, c.g, c.b, 0, c.r, c.g, c.b, 0], 4));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
}
/** A wall with square openings cut in it. */
export function wall(x0: number, y0: number, x1: number, y1: number, z: number, colour: number, holes: [number, number, number, number][] = [], m: THREE.Material = matte) {
  const box4 = (p: THREE.Path, a: number, b: number, c: number, d: number) => { p.moveTo(a, b); p.lineTo(c, b); p.lineTo(c, d); p.lineTo(a, d); p.closePath(); return p; };
  const s = box4(new THREE.Shape(), x0, y0, x1, y1) as THREE.Shape; for (const h of holes) s.holes.push(box4(new THREE.Path(), ...h));
  return mesh(paint(new THREE.ShapeGeometry(s), colour, at(0, 0, z)), m, false);
}
export function frame(x0: number, y0: number, x1: number, y1: number, z: number, colour = 0xf8f6f2, t = 0.14, bars = 1): THREE.BufferGeometry[] {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, gs = [paint(box(w + t, t, 0.24, 0.03, 2), colour, at(cx, y0, z)), paint(box(w + t, t, 0.24, 0.03, 2), colour, at(cx, y1, z)), paint(box(t, h, 0.24, 0.03, 2), colour, at(x0, cy, z)), paint(box(t, h, 0.24, 0.03, 2), colour, at(x1, cy, z))];
  for (let i = 1; i <= bars; i++) gs.push(paint(box(t * 0.7, h, 0.16, 0.02, 1), colour, at(x0 + (w * i) / (bars + 1), cy, z)));
  return gs;
}

/** A moving belt along x. `set` slides it to a distance travelled. */
export function conveyor(x0: number, x1: number, y: number, z: number, depth: number, look: { edge?: number; beam?: number; tread?: number; legs?: boolean } = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2, g = new THREE.Group(), n = Math.round(w / 0.42), gs = [paint(box(w, 0.3, depth, 0.06), look.edge ?? 0xa9b3c9, at(cx, y - 0.2, z))]; if (look.beam !== 0) gs.push(paint(box(w - 0.05, 0.2, depth - 0.08, 0.04), look.beam ?? 0xeea030, at(cx, y - 0.44, z)));
  if (look.legs !== false) for (let i = 0; i <= Math.round(w / 3.4); i++) gs.push(paint(box(0.4, y - 0.4, depth - 0.5, 0.05), 0x6d7386, at(x0 + 0.5 + ((w - 1) * i) / Math.round(w / 3.4), (y - 0.4) / 2, z)));
  g.add(mesh(merge(gs)), mesh(paint(box(w - 0.02, 0.06, depth - 0.12, 0.02, 1), look.tread ?? 0x2f2930, at(cx, y - 0.032, z)), matte, false));
  const slats = new THREE.InstancedMesh(paint(box(0.05, 0.02, depth - 0.18, 0.008, 1), 0x8d8791), matte, n); slats.receiveShadow = true; slats.frustumCulled = false; g.add(slats);
  const m = new THREE.Matrix4();
  return { node: g, set(shift: number) { for (let i = 0; i < n; i++) slats.setMatrixAt(i, m.makeTranslation(x0 + ((((((i + 0.5) / n) * w + shift) % w) + w) % w), y + 0.004, z)); slats.instanceMatrix.needsUpdate = true; } };
}

/** Rubber strips hanging in a doorway, pushed along local +x. `set` takes the angle of each strip. */
export function curtain(depth: number, tall: number, n = 7, a = 0x3c3746, b = 0x544d61) {
  const g = new THREE.Group(), w = depth / n, i0 = new THREE.InstancedMesh(paint(box(0.045, tall, w - 0.03, 0.02, 1), 0xffffff, at(0, -tall / 2, 0)), toy, n), m = new THREE.Matrix4(), c = new THREE.Color();
  i0.castShadow = i0.receiveShadow = true; i0.frustumCulled = false; i0.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  for (let i = 0; i < n; i++) i0.setColorAt(i, c.setHex(i % 2 ? a : b));
  g.add(i0);
  return { node: g, n, hidden: -1, set(f: (i: number, z: number) => number) { for (let i = 0; i < n; i++) { const z = -depth / 2 + (i + 0.5) * w; m.makeRotationZ(f(i, z)).setPosition(0, 0, z); if (i === this.hidden) m.scale(new THREE.Vector3(0.001, 0.001, 0.001)); i0.setMatrixAt(i, m); } i0.instanceMatrix.needsUpdate = true; } };
}
/** How far a strip is pushed when something w long has its front d past it. */
export const pushed = (d: number, w: number, i = 0, most = 1.15) => {
  if (d < -0.05) return 0;
  if (d < w) return most * smooth(c01((d + 0.05) / 0.5));
  const k = d - w; return most * Math.exp(-k * 1.5) * Math.cos(k * 5.5 + rnd(i) * 0.5);
};

/** A piece of round hull along x, from angle a down through b. */
const skin = (r: number, w: number, a: number, b: number) => new THREE.CylinderGeometry(r, r, w, 16, 1, true, a, b).applyMatrix4(at(0, 0, 0, 0, 0, -Math.PI / 2));
/** The aeroplane, nose to the right, standing on y=0. Its cargo door is on our side at x=door. */
export function aeroplane(opts: { body?: number; trim?: number; lit?: boolean; gear?: boolean; hatch?: boolean; pane?: number } = {}) {
  const B = opts.body ?? 0xf6f3ee, R = opts.trim ?? 0xe5342b, g = new THREE.Group(), Y = 3.4;
  const pts = [[0, -9.6], [0.28, -9.5], [0.5, -9], [1.0, -7], [1.5, -5], [1.8, -3], [1.85, 0], [1.85, 5.5], [1.72, 7.2], [1.35, 8.6], [0.8, 9.5], [0.35, 9.9], [0, 10]].map(([r, y]) => new THREE.Vector2(r, y));
  const hull = new THREE.LatheGeometry(pts, 40).applyMatrix4(at(0, 0, 0, 0, 0, -Math.PI / 2)), p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x < -3) p.setY(i, p.getY(i) + (-3 - x) * 0.17); if (x > 6) p.setY(i, p.getY(i) - (x - 6) * 0.08); }
  hull.computeVertexNormals();
  const fin = (w: number, h: number, d: number, lean: number, taper: number) => { const f = box(w, h, d, 0.06, 2), q = f.attributes.position; for (let i = 0; i < q.count; i++) { const k = q.getY(i) / h + 0.5; q.setX(i, q.getX(i) * (1 - k * taper) - k * lean); } f.computeVertexNormals(); return f; };
  const wing = (s: number) => fin(3.4, 7, 0.2, 2.6, 0.55).applyMatrix4(at(0.8, Y - 0.75 + 0.35, s * 4.4, s * (Math.PI / 2 - 0.08)));
  const gs = [paint(hull, B, at(0, Y, 0)), paint(fin(2.6, 3.6, 0.22, 1.7, 0.45), R, at(-7.6, Y + 2.9, 0)), paint(wing(1), B), paint(wing(-1), B),
    ...[-1, 1].map((s) => paint(fin(1.7, 2.7, 0.14, 1.1, 0.5).applyMatrix4(at(0, 0, 0, s * (Math.PI / 2 - 0.12))), B, at(-8, Y + 1.1, s * 1.5))),
    ...[-1, 1].flatMap((s) => [paint(pill(0.62, 1.7, 20), R, at(1.2, Y - 1.35, s * 4, 0, 0, Math.PI / 2)), paint(cyl(0.5, 0.05, 0.5, 20), 0x2a2230, at(2.62, Y - 1.35, s * 4, 0, 0, Math.PI / 2))]),
    ...(opts.hatch ? [[-4.95, 2.7], [2.8, 8.6]] : [[0.4, 13.5]]).map(([x, w]) => paint(box(w, 0.14, 0.08, 0.03, 1), R, at(x, Y - 0.32, 1.83))), paint(box(13.5, 0.14, 0.08, 0.03, 1), R, at(0.4, Y - 0.32, -1.83))];
  if (opts.gear !== false) for (const [x, z] of [[7, 0], [-0.4, 1.3], [-0.4, -1.3]]) gs.push(paint(cyl(0.09, 1.6, 0.09, 10), 0x9aa0ae, at(x, 1.1, z)), ...[-1, 1].map((s) => paint(cyl(0.44, 0.24, 0.44, 22), 0x1d1a26, at(x, 0.44, z + s * 0.2, Math.PI / 2))));
  const pane: THREE.BufferGeometry[] = [paint(box(1.0, 0.42, 1.7, 0.12, 2), 0xffffff, at(8.35, Y + 0.62, 0, 0, 0, -0.5))];
  for (let i = 0; i < 13; i++) pane.push(paint(box(0.34, 0.46, 0.08, 0.1, 2), 0xffffff, at(-4.8 + i * 0.82, Y + 0.36, 1.8, -0.18)));
  g.add(mesh(merge(gs)));
  g.add(mesh(merge(pane), opts.lit ? new THREE.MeshBasicMaterial({ color: opts.pane ?? 0xffd68a }) : new THREE.MeshStandardMaterial({ color: opts.pane ?? 0x16324a, roughness: 0.5 }), false));
  const door = new THREE.Group(), DOUBLE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide });
  if (opts.hatch) {
    g.add(mesh(paint(skin(1.885, 2, -0.14, 0.95), 0x2b1522, at(-2.6, Y, 0)), matte, false)); g.add(mesh(paint(box(2.1, 0.09, 0.95, 0.03), 0xd8c4b4, at(-2.6, Y - 1.5, 1.55))));
    const [hy, hz] = [0.3, 1.9]; door.add(mesh(merge([paint(skin(1.93, 2.1, -0.16, 1.03), B, at(0, -hy, -hz)), paint(skin(1.94, 2.02, -0.14, 0.98), 0xe6dccb, at(0, -hy, -hz)), paint(box(0.4, 0.1, 0.14, 0.03, 1), 0x8c8797, at(0, -hy - 1.2, 1.5 - hz, 0.6))]), DOUBLE)); door.position.set(-2.6, Y + hy, hz); g.add(door);
  }
  return { node: g, door, at: { x: -2.6, y: Y - 1.45, z: 1.7 } };
}

export const SKIN = [0x8a5535, 0xf0c39b, 0xc98d62, 0x5f3a26, 0xe3a77d];
/** Somebody waiting, seen only from the knees down: the picture always ends before the rest of them. */
export function person(o: { trousers: number; shoes: number; sole?: number; size?: number; coat?: number; hem?: number; boots?: boolean }) {
  const g = new THREE.Group(), z = o.size ?? 1, legs: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const gs = [paint(cyl(0.21 * z, 7, 0.25, 16), o.trousers, at(0, 3.5 + 0.3 * z - 2.6, 0)), paint(ball(0.3 * z, 18), o.shoes, at(0, 0.17 * z - 2.6, 0.16 * z, 0, 0, 0, 0.8, 0.62, 1.4)), paint(box(0.46 * z, 0.08 * z, 0.84 * z, 0.04), o.sole ?? 0xf6f3ee, at(0, 0.04 * z - 2.6, 0.17 * z)), paint(cyl(0.25 * z, (o.boots ? 0.75 : 0.18) * z, 0.24 * z, 16), o.boots ? o.shoes : o.trousers, at(0, (o.boots ? 0.48 : 0.36) * z - 2.6, 0))];
    if (!o.boots) gs.push(paint(box(0.24 * z, 0.04 * z, 0.3 * z, 0.015, 1), o.sole ?? 0xf6f3ee, at(0, 0.335 * z - 2.6, 0.24 * z, 0.45)));
    const l = mesh(merge(gs)); l.position.set(s * 0.27 * z, 2.6, 0); g.add(l); legs.push(l);
  }
  if (o.coat !== undefined) g.add(mesh(paint(cyl(0.72 * z, 7, 0.5 * z, 24), o.coat, at(0, 3.5 + (o.hem ?? 1.9) * z, 0))));
  return { node: g, /** Walks on the spot by phase c; hop lifts both feet. */ step(c: number, amount: number, side = 0) { legs.forEach((l, i) => { const p = c + i * Math.PI; l.rotation.x = side ? 0 : Math.sin(p) * 0.22 * amount; l.rotation.z = side ? Math.sin(p) * 0.2 * amount * side : 0; l.position.y = 2.6 + Math.max(0, Math.cos(p)) * 0.16 * amount * z; }); } };
}
/** An arm reaching down from +y, hand at the origin with its palm towards -z. `grip` curls the fingers round a handle. */
export function arm(o: { sleeve: number; cuff?: number; skin: number; size?: number; grip?: boolean; left?: boolean; stripes?: number; long?: number }) {
  const s = o.left ? -1 : 1, gs = [paint(box(0.33, 0.34, 0.15, 0.07, 3), o.skin, at(0, 0.02, 0)), paint(cyl(0.1, 0.3, 0.115, 14), o.skin, at(0, 0.28, 0)), paint(cyl(0.2, 0.14, 0.2, 20), o.cuff ?? 0xf6f3ee, at(0, 0.42, 0)), paint(cyl(0.21, o.long ?? 7, 0.21 + (o.long ?? 7) * 0.03, 20), o.sleeve, at(0, 0.48 + (o.long ?? 7) / 2, 0))];
  if (o.stripes) for (const y of [0.62, 0.78]) gs.push(paint(cyl(0.222, 0.07, 0.222, 20), o.stripes, at(0, y, 0)));
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.083, l = [0.13, 0.17, 0.16, 0.11][i];
    if (o.grip) gs.push(paint(tube([[x, -0.12, 0.02], [x, -0.24, 0], [x, -0.27, -0.1], [x, -0.17, -0.17]], 0.045, 10, 8), o.skin), paint(ball(0.045, 8), o.skin, at(x, -0.17, -0.17)));
    else gs.push(paint(pill(0.045, l + 0.06, 8), o.skin, at(x * 1.15, -0.2 - l / 2, -0.03, 0.22, 0, x * 1.4)));
  }
  gs.push(paint(pill(0.05, 0.16, 8), o.skin, o.grip ? at(-s * 0.13, -0.1, -0.12, 0.9, 0, -s * 0.2) : at(-s * 0.22, -0.02, -0.03, 0.2, 0, -s * 0.75)));
  const m = mesh(merge(gs)); m.scale.setScalar(o.size ?? 1); return m;
}

/** Cardboard boxes and other plain things forgotten on shelves. */
export const carton = (x: number, y: number, z: number, w: number, h: number, d: number, c = 0xc98a4a) => [paint(box(w, h, d, 0.03, 1), c, at(x, y + h / 2, z)), paint(box(w * 0.16, h + 0.01, d + 0.012, 0.01, 1), 0xe8cfa0, at(x, y + h / 2, z))];
/** A folded umbrella on its point, about 1.3 tall, handle up. */
export const folded = (c: number) => merge([paint(new THREE.ConeGeometry(0.15, 0.95, 10), c, at(0, 0.52, 0, Math.PI)), paint(cyl(0.02, 0.4, 0.02, 8), 0x8c8794, at(0, 1.1, 0)), paint(cyl(0.022, 0.1, 0.008, 8), INK, at(0, 0.03, 0)), paint(tube([[0, 1.25, 0], [0, 1.38, 0], [0.07, 1.46, 0], [0.15, 1.41, 0], [0.16, 1.33, 0]], 0.036, 14, 8), 0x8a4a1e), paint(cyl(0.1, 0.05, 0.1, 10), 0xf7f3ea, at(0, 0.72, 0))]);

/** Pushes a curtain strip for whichever puppets are passing through a doorway across x. */
export const passing = (ps: Puppet[], x: number, dir = 1) => (i: number) => { let a = 0; for (const p of ps) { if (!p.shown) continue; const w = p.look.w * p.s, v = pushed((p.x - x) * dir + w / 2, w, i, p.kind === 'little' ? 0.5 : 1.15); if (Math.abs(v) > Math.abs(a)) a = v; } return a * dir; };
/** The housing round a pair of flaps where a belt goes through a wall; sg is which side the machinery is on. */
export const portal = (x: number, y: number, c: number, trim: number, sg: number) => mesh(merge([paint(box(5, 1.1, 2.7, 0.12), c, at(x + sg * 2.5, y + 2.06, 0)), ...[1.2, -1.2].flatMap((z) => [paint(box(5, y + 2.2, 0.3, 0.08), c, at(x + sg * 2.5, (y + 2.2) / 2 - 0.15, z)), paint(box(0.24, 1.7, 0.36, 0.05), trim, at(x, y + 0.75, z))]), paint(box(0.3, 0.3, 2.9, 0.06), trim, at(x + sg * 0.02, y + 1.62, 0)), paint(box(0.05, 1.6, 2.2, 0.01, 1), 0x1b1723, at(x + sg * 1.6, y + 0.75, 0))]));
/** Both shapes of one hand on one arm. */
export function hand(o: Parameters<typeof arm>[0]) {
  const g = new THREE.Group(), a = arm({ ...o, grip: false }), b = arm({ ...o, grip: true }); g.add(a, b);
  return { node: g, put(x: number, y: number, z: number, rx = 0, rz = 0, grip = false, ry = 0) { g.position.set(x, y, z); g.rotation.set(rx, ry, rz); a.visible = !grip; b.visible = grip; } };
}
