import * as THREE from 'three';
import { at, ball, blend, blob, box, cyl, merge, paint, ramp } from '../geo';
import { planeGeometry, shadowPlane } from '../plane';
import { flat, Kit, movers, wrap, type Backdrop } from './kit';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W3 = new THREE.Vector3(), EU = new THREE.Euler();

/** Rooftop at sunset: a parked plane, an orange boarding belt, runway lights and a low sun. */
export function roof(k: Kit): Backdrop {
  const { W } = k, cx = W / 2, y0 = k.floorY, far = -62, g = k.g;
  // Sky, sun and layers of cloud.
  k.glow.push(ramp(new THREE.PlaneGeometry(260, 90), 0xffb585, 0xfb9490, y0 + 2, y0 + 34, at(cx, y0 + 42, far - 6)));
  const sun = cx + k.between(-9, 9); k.glow.push(paint(new THREE.CircleGeometry(4.6, 48), 0xffe6b8, at(sun, y0 + 12.5, far - 4)));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: blob(), color: 0xffdf9e, transparent: true, opacity: 0.55, depthWrite: false })); halo.position.set(sun, y0 + 12.5, far - 5); g.add(halo);
  for (let i = 0; i < 9; i++) { const d = k.rnd(); k.puff(cx + k.between(-44, 44), y0 + 12 + d * 24, far - 2 + d, k.between(2, 4.2), blend(0xffc6a6, 0xff9c96, d)); }
  // Far terminal and hills on the horizon.
  for (let x = -60; x < W + 60; x += k.between(5, 11)) { const w = k.between(5, 10), h = k.between(0.9, 2.8); k.glow.push(paint(box(w, h, 1, 0.12, 1), blend(0xc65a62, 0xff9f7e, k.between(0.2, 0.45)), at(x, y0 + h / 2 + 0.1, far + 1 + k.rnd()))); }
  const tw = wrap(sun + 24, 60) + cx - 30, tower = blend(0xc65a62, 0xff9f7e, 0.28); k.glow.push(paint(cyl(0.6, 7, 0.9, 12), tower, at(tw, y0 + 3.5, far + 3)), paint(cyl(1.8, 1.4, 1.2, 14), tower, at(tw, y0 + 7.4, far + 3)), paint(cyl(1.5, 0.5, 1.8, 14), blend(tower, 0x7a3040, 0.35), at(tw, y0 + 8.3, far + 3)));
  // The apron: darker near us, warm at the horizon, with dashes and lights.
  const apron = new THREE.PlaneGeometry(240, 80, 1, 12).rotateX(-Math.PI / 2).translate(cx, y0, far + 40), n = paint(apron, 0xffffff), p = n.attributes.position, c = n.attributes.color as THREE.BufferAttribute, a = new THREE.Color(0x7a4d60), b = new THREE.Color(0xb0727a), m = new THREE.Color();
  for (let i = 0; i < p.count; i++) { m.lerpColors(a, b, Math.min(1, Math.max(0, -p.getZ(i) / 48))); c.setXYZ(i, m.r, m.g, m.b); } k.dull.push(n);
  const dash = 0xd98a45; for (let x = -30 + k.rnd() * 3; x < W + 30; x += 4.4) k.dull.push(paint(box(2.5, 0.02, 0.3, 0.005, 1), dash, at(x, y0 + 0.02, -15)), paint(box(2, 0.02, 0.24, 0.005, 1), dash, at(x, y0 + 0.02, 2.4)));
  k.bins();
  // The parked plane, big and a little hazy, with its own belt reaching up to the door.
  const hz = (col: number, f = 0.3) => blend(col, 0xff9f7e, f), px = k.between(W * 0.3, W * 0.7), s = 1.15, pz = -11;
  k.gloss.push(planeGeometry({ body: hz(0xf6e6d6, 0.1), trim: hz(0x2f8fab, 0.08), glass: hz(0x54303f, 0.12), wing: hz(0xf0dccb, 0.1), tyre: hz(0x3c2531, 0.25), metal: hz(0xa07478, 0.3), badge: true }).applyMatrix4(at(px, y0, pz, 0, 0, 0, s)));
  const o = hz(0xf0a02a, 0.22), bx = px - 5.4 * s; k.gloss.push(paint(box(7.6, 0.34, 1.2, 0.08, 2), o, at(bx, y0 + 2.0, pz + 3.4, 0, 0, 0.36)), paint(box(7.5, 0.08, 0.9, 0.02, 1), hz(0x4a2f3a, 0.25), at(bx - 0.03, y0 + 2.2, pz + 3.4, 0, 0, 0.36)), paint(box(3, 0.9, 1.3, 0.2, 3), o, at(bx, y0 + 0.75, pz + 3.4)), ...[-1, 1].map((q) => paint(cyl(0.4, 0.24, 0.4, 20), hz(0x3c2531, 0.2), at(bx + q, y0 + 0.4, pz + 4.1, Math.PI / 2))));
  // Luggage carts waiting on the apron.
  for (let i = 0, x = k.between(-4, 3); i < 3; i++, x += k.between(7, 12)) { const col = hz([0x2f7f98, 0xe5342b, 0xf0a02a][i], 0.36); k.put(k.gloss, [paint(box(1.9, 0.14, 1, 0.04, 1), col, at(0, 0.42, 0)), paint(box(0.62, 0.6, 0.6, 0.1, 2), hz(0x6a3cc9, 0.45), at(-0.45, 0.8, 0)), paint(box(0.7, 0.46, 0.6, 0.1, 2), hz(0x17ab8e, 0.45), at(0.35, 0.73, 0)), ...[-1, 1].map((q) => paint(cyl(0.2, 0.9, 0.2, 14), hz(0x3c2531, 0.2), at(q * 0.65, 0.2, 0, Math.PI / 2)))], x, y0, -5.5); }
  // Masts with beacons, standing on the roofs themselves.
  const lamps: { x: number; y: number; z: number; s: number; hot: boolean }[] = [];
  k.along(3.5, 0.3, (x, y) => { const h = k.between(1.7, 2.5); k.gloss.push(paint(cyl(0.05, h, 0.05, 8), hz(0x2f7f98, 0.4), at(x, y + h / 2, -1.6)), paint(box(0.5, 0.05, 0.05, 0.01, 1), hz(0x2f7f98, 0.4), at(x, y + h * 0.8, -1.6))); lamps.push({ x, y: y + h + 0.08, z: -1.6, s: 0.11, hot: true }); }, 3);
  k.along(2.6, 0.25, (x, y) => k.put(k.gloss, [paint(box(1.3, 0.8, 0.8, 0.08, 2), hz(0xb07a80, 0.3), at(0, 0.4, 0)), paint(cyl(0.3, 0.06, 0.3, 20), hz(0x7a4456, 0.25), at(0, 0.42, 0.41, Math.PI / 2)), paint(cyl(0.22, 0.4, 0.22, 14), hz(0xd9a79a, 0.3), at(0.3, 0.95, 0))], x, y, -1.9));
  for (let i = 0; i < 22; i++) lamps.push({ x: -34 + i * ((W + 68) / 21), y: y0 + 0.16, z: i % 2 ? -17 : -26, s: i % 2 ? 0.16 : 0.2, hot: i % 4 === 0 });
  const bulbs = movers(paint(ball(1, 10), 0xffffff), lamps.length, new THREE.MeshBasicMaterial({ vertexColors: true })), C = new THREE.Color(); for (let i = 0; i < lamps.length; i++) bulbs.setColorAt(i, C.setHex(0xffffff)); g.add(bulbs);
  // Two planes a long way off, climbing out, with short trails.
  const fly = movers(merge([shadowPlane(0xe0706c), paint(box(26, 0.14, 0.1, 0.02, 1), 0xffc9ae, at(-24, 3.3, 0))]), 2, flat), seed = k.rnd() * 90; g.add(fly);

  return k.done((_S, now, _dt, calm) => {
    const t = calm ? 6 : now;
    for (let j = 0; j < 2; j++) { const q = wrap(t * (1.1 + j * 0.5) + seed + j * 60, 130), d = j ? -1 : 1; fly.setMatrixAt(j, M.compose(V.set(cx + d * (q - 65), y0 + 20 + j * 7 + q * 0.06, far + 2), Q.setFromEuler(EU.set(0, 0, 0.08 * d)), W3.set(0.24 * d, 0.24, 0.02))); } fly.instanceMatrix.needsUpdate = true;
    lamps.forEach((l, i) => { const on = calm || (l.hot ? wrap(t * 0.8 + i * 0.13, 1) < 0.5 : wrap(t * 0.7 - i * 0.09, 1) > 0.18); bulbs.setMatrixAt(i, M.makeScale(l.s, l.s, l.s).setPosition(l.x, l.y, l.z)); bulbs.setColorAt(i, C.setHex(l.hot ? (on ? 0xff5a3c : 0x9a4a44) : on ? 0xffe9a8 : 0xc98a62)); });
    bulbs.instanceMatrix.needsUpdate = true; bulbs.instanceColor!.needsUpdate = true;
  });
}
