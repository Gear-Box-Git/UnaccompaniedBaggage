import * as THREE from 'three';
import { bankAt } from '../../sim/sim';
import { at, blend, box, cyl, merge, paint, toy, tube } from '../geo';
import { flat, Kit, movers, PAD, wrap, type Backdrop } from './kit';

type G = THREE.BufferGeometry;
/** The hold: a curved hull with grey ribs, round peach portholes, strapped boxes and swinging straps. */
export function cargo(k: Kit): Backdrop {
  const { T, W } = k, z = k.back, y0 = k.floorY, top = k.H + 12, x0 = -PAD, x1 = W + PAD, lo = new THREE.Color(T.wall), hi = new THREE.Color(T.wallTop), C = new THREE.Color();
  const mid = k.deck + 2, curve = (y: number) => z + 0.018 * Math.max(0, y - mid - 1) ** 2;
  // Hull: the wall bends towards us as it rises.
  const hull = paint(new THREE.PlaneGeometry(x1 - x0, top - y0, 1, 28), 0xffffff, at((x0 + x1) / 2, (y0 + top) / 2, 0)), p = hull.attributes.position, c = hull.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, curve(y)); C.lerpColors(lo, hi, Math.min(1, (y - y0) / 9)); c.setXYZ(i, C.r, C.g, C.b); } hull.computeVertexNormals(); k.dull.push(hull);
  k.floor(); k.bins(0xc8463a);
  // Ribs lean over like the inside of a barrel; panels and rivets between them.
  const gap = k.pick([2.9, 3.3, 3.7]), off = k.rnd() * gap, lean = k.pick([-1, 1]) * 0.9, rib = 0xa3a7ad, ribs: number[] = [];
  for (let x = x0 + off; x < x1; x += gap) { ribs.push(x); k.gloss.push(paint(tube(Array.from({ length: 9 }, (_, i) => { const y = y0 + ((top - y0) * i) / 8, q = Math.max(0, y - mid) / 9; return [x + lean * q * q * 1.6, y, curve(y) + 0.1] as [number, number, number]; }), 0.15, 30, 10), rib)); }
  for (const y of [mid + 3.6, mid + 7.4, mid - 4.4]) if (y > y0 + 0.5) k.dull.push(paint(box(x1 - x0, 0.1, 0.05, 0.02, 1), blend(T.wall, 0x8b8e95, 0.3), at((x0 + x1) / 2, y, curve(y) + 0.02)));
  // Portholes with a deep rim. Clouds slide by behind the glass.
  const holes: { x: number; y: number }[] = [], r = 0.62;
  ribs.forEach((x, i) => { if (i % k.pick([1, 1, 2]) === 0) holes.push({ x: x + gap / 2, y: mid + 0.9 }); if (k.H > 13) holes.push({ x: x + gap / 2, y: mid + 6 }); if (mid - 7 > y0) holes.push({ x: x + gap / 2, y: mid - 5.6 }); });
  for (const h of holes) { const hz = curve(h.y); k.gloss.push(paint(new THREE.TorusGeometry(r + 0.09, 0.13, 10, 30), 0xdddad6, at(h.x, h.y, hz + 0.06))); k.glow.push(paint(new THREE.CircleGeometry(r + 0.05, 30), T.glass, at(h.x, h.y, hz + 0.05))); }
  const cloud = movers(paint(new THREE.CircleGeometry(1, 16), blend(T.glassTop, 0xffffff, 0.3)), holes.length, flat); k.g.add(cloud);
  // Strapped piles of boxes, pale and under nets so they are never mistaken for the ones you can stand on.
  const tan = k.pale(0xc9a27a, 0.4), tan2 = k.pale(0xb98d62, 0.42), tape = k.pale(0xf3e3c4, 0.2), net = k.pale(0x3b5674, 0.45), strap = k.pale(0xf0a02a, 0.35);
  const carton = (x: number, y: number, s: number, c2: number, tilt = 0): G[] => [paint(box(s, s * 0.86, 0.9, 0.03, 1), c2, at(x, y + s * 0.43, 0, 0, tilt)), paint(box(0.16, s * 0.87, 0.915, 0.01, 1), tape, at(x, y + s * 0.43, 0, 0, tilt))];
  k.along(3, 0.6, (x, y, room) => {
    const gs = [...carton(-0.62, 0, 1.2, tan, 0.1), ...carton(0.62, 0, 1.05, tan2, -0.12), ...(room > 2 ? carton(-0.05, 1.0, 0.95, tan, 0.2) : [])], h = room > 2 ? 1.95 : 1.15;
    for (let i = -2; i <= 2; i++) gs.push(paint(cyl(0.022, h, 0.022, 5), net, at(i * 0.5, h / 2 + 0.05, 0.52, 0, 0, i * 0.04))); for (let j = 1; j < 4; j++) gs.push(paint(cyl(0.022, 2.2, 0.022, 5), net, at(0, (j * h) / 3.4, 0.53, 0, 0, Math.PI / 2)));
    k.put(k.gloss, gs, x, y, z + 0.95);
  });
  // Fire bottle and jump seats fill the smaller gaps.
  k.along(1.6, 0.3, (x, y) => (k.rnd() < 0.5 ? k.put(k.gloss, [paint(cyl(0.16, 0.62, 0.16, 16), k.pale(0xd8433a, 0.42), at(0, 0.36, 0)), paint(cyl(0.05, 0.16, 0.12, 10), net, at(0, 0.74, 0)), paint(box(0.24, 0.05, 0.05, 0.02, 1), net, at(0.1, 0.84, 0))], x, y + 0.6, z + 0.5) : k.put(k.gloss, [paint(box(1, 0.16, 0.5, 0.06, 2), k.pale(0x0f7376, 0.5), at(0, 0.55, 0.2)), paint(box(1, 0.8, 0.14, 0.06, 2), k.pale(0x0f7376, 0.5), at(0, 1.05, 0)), paint(box(0.07, 0.8, 0.16, 0.01, 1), strap, at(-0.2, 1.05, 0.01)), paint(box(0.07, 0.8, 0.16, 0.01, 1), strap, at(0.2, 1.05, 0.01))], x, y, z + 0.4)));
  // Straps with buckles hang from a rail and swing when the plane banks.
  const rail = mid + 5.2; k.gloss.push(paint(cyl(0.07, x1 - x0, 0.07, 8), 0x8d939e, at((x0 + x1) / 2, rail, curve(rail) + 0.6, 0, 0, Math.PI / 2)));
  const geo = (l: number) => merge([paint(box(0.13, l, 0.03, 0.01, 1), strap, at(0, -l / 2, 0)), paint(box(0.26, 0.2, 0.06, 0.04, 1), 0xd8d8da, at(0, -l, 0))]), one = [geo(1.1), geo(1.7)], n = 2 * Math.min(8, Math.ceil((W + 6) / 5.2)), hung = one.map((g) => { const i = movers(g, Math.ceil(n / 2), toy, true); k.g.add(i); return i; }), at0 = Array.from({ length: n }, (_, i) => -3 + i * 2.6 + k.rnd());
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), F = new THREE.Vector3(0, 0, 1); let swing = 0, vel = 0; const seed = k.rnd() * 9;
  return k.done((S, now, dt, calm) => {
    const bank = bankAt(k.L, S.tick) / 1000, d = Math.min(dt, 0.05); vel += ((bank * 0.3 - swing) * 26 - vel * 2.2) * d; swing += vel * d; if (calm) swing = bank * 0.2;
    for (let i = 0; i < n; i++) hung[i % 2].setMatrixAt(i >> 1, M.compose(V.set(at0[i], rail, curve(rail) + 0.62), Q.setFromAxisAngle(F, swing + (calm ? 0 : Math.sin(now * 1.1 + i * 1.7) * 0.03)), S1)); hung.forEach((h) => (h.instanceMatrix.needsUpdate = true));
    const t = calm ? 3 : now;
    // A cloud crosses each porthole now and then; it is squeezed so that it never leaves the glass.
    holes.forEach((h, i) => { const q = wrap(t * 0.16 + seed - h.x * 0.07, 1.6), f = Math.min(1, q), x = (f * 2 - 1) * r, half = Math.sqrt(Math.max(0.0001, r * r - x * x)), on = q < 1 ? 1 : 0.0001; cloud.setMatrixAt(i, M.makeScale(Math.min(0.3, r - Math.abs(x)) * on + 0.0001, Math.min(0.2, half * 0.6) * on + 0.0001, 1).setPosition(h.x + x * 0.98, h.y - 0.1 * half, curve(h.y) + 0.07)); }); cloud.instanceMatrix.needsUpdate = true;
  });
}
