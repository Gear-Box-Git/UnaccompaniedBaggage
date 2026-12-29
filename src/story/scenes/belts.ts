import * as THREE from 'three';
import { at, ball, box, merge, mesh, paint, tube } from '../../render/geo';
import { buildItem } from '../../render/items';
import type { ItemKind } from '../../sim/types';
import { conveyor, curtain, fade, frame, ground, passing, wall } from '../props';
import type { Script } from '../stage';
import { TAG } from '../tags';
import { during, hop, keys, lin, ramp, wobble } from '../time';

const Y = 1;
/** The scanner sees what everyone is carrying. Even the serious one. */
export const belts: Script = (s) => {
  s.light({ bg: 0xdfe4ea, sun: 0xfff4e4, power: 2.4, from: [4, 11, 10], sky: 0xffffff, ground: 0xb8bccb, fill: 0.95, env: 0.45 });
  const C = s.cast, blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  const door: [number, number, number, number] = [10, 0.3, 17, 5.6];
  s.add(wall(-18, 0, 30, 14, -2.4, 0xd5dce6, [door])); s.add(ground(-18, 30, -2.4, 9, 0, 0x4d5a78));
  const trim = [paint(box(48, 0.4, 0.12, 0.03, 1), 0x3a4562, at(6, 0.2, -2.33)), ...frame(...door, -2.3, 0xf0629f, 0.26, 0)];
  for (let x = -16; x < 10; x += 5.2) trim.push(paint(box(0.7, 14, 0.3, 0.05, 1), 0xc2cbd8, at(x, 7, -2.3))); trim.push(paint(box(48, 0.5, 0.5, 0.08, 1), 0x3f6fb5, at(6, 6.7, -2.1)));
  s.add(mesh(merge(trim)));
  s.add(fade(8, 0, 19, 6.5, -5, [[0, 0xff9ec6], [0.5, 0xffd3e4], [1, 0xfff0e2]]));
  const shop: THREE.BufferGeometry[] = []; for (let j = 0; j < 4; j++) { shop.push(paint(box(9, 0.1, 0.6, 0.02, 1), 0xc79a4b, at(13.5, 1.25 + j * 1.05, -4.2))); for (let i = 0; i < 15; i++) shop.push(paint(i % 2 ? ball(0.22, 14) : box(0.3, 0.55, 0.25, 0.06, 2), [0x6a3cc9, 0x17ab8e, 0xf5b21d, 0xe5342b][(i + j) % 4], at(9.7 + i * 0.56, 1.55 + j * 1.05, -4.2))); } s.add(mesh(merge(shop)));
  const belt = conveyor(-14, 30, Y, 0, 1.7, { edge: 0xf0b429, beam: 0x3f6fb5 }); s.add(belt.node);
  // The scanner, with its screen on top.
  const P = 0xf3f4f8, G = 0x98a2ba;
  s.add(mesh(merge([paint(box(3.6, 0.35, 2.5, 0.12), P, at(0, Y + 1.85, 0)), paint(box(3.6, 2.5, 0.35, 0.12), P, at(0, 1.55, 1.1)), paint(box(3.6, 2.5, 0.35, 0.12), P, at(0, 1.55, -1.1)), paint(box(3.62, 0.2, 0.37, 0.03, 1), 0x3f6fb5, at(0, 1.0, 1.1)), paint(box(0.7, 0.5, 0.7, 0.05), G, at(0, 3.2, 0)), paint(box(3.9, 2.55, 0.5, 0.14), 0x2a2740, at(0, 4.6, 0.5)), ...[-1, 1].map((d) => paint(box(0.05, 1.6, 1.9, 0.01, 1), 0x1b1723, at(d * 0.9, Y + 0.8, 0)))])));
  const lampM = new THREE.MeshStandardMaterial({ color: 0x3fbf63, emissive: 0x3fbf63, emissiveIntensity: 1 }), lamp = s.add(new THREE.Mesh(ball(0.13, 16), lampM), 1.45, Y + 2.15, 0.9);
  s.add(fade(-1.75, 3.5, 1.75, 5.7, 0.77, [[0, 0x0b2a4a], [1, 0x12406b]]));
  const flapsA = curtain(1.84, 1.6, 7), flapsB = curtain(1.84, 1.6, 7); s.add(flapsA.node, -1.75, Y + 1.65, 0); s.add(flapsB.node, 1.75, Y + 1.65, 0);

  // Pictures on the screen: see-through shapes that add up where they cross.
  const ray = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const shell = ray(0x2f9fe8, 0.32), inner = ray(0xa8ecff, 0.5), gold = ray(0xffc83a, 0.72), dots = ray(0xffffff, 0.95); inner.blending = gold.blending = THREE.NormalBlending;
  const line = (w: number, h: number) => merge([paint(new THREE.ShapeGeometry(new THREE.Shape().moveTo(-w / 2 + 0.12, 0).lineTo(w / 2 - 0.12, 0).quadraticCurveTo(w / 2, 0, w / 2, 0.12).lineTo(w / 2, h - 0.12).quadraticCurveTo(w / 2, h, w / 2 - 0.12, h).lineTo(-w / 2 + 0.12, h).quadraticCurveTo(-w / 2, h, -w / 2, h - 0.12).lineTo(-w / 2, 0.12).quadraticCurveTo(-w / 2, 0, -w / 2 + 0.12, 0)), 0xffffff), paint(tube([[-0.2, h, 0], [-0.16, h + 0.16, 0], [0.16, h + 0.16, 0], [0.2, h, 0]], 0.035, 14, 6), 0xffffff)]);
  const show = (w: number, h: number, scale: number) => { const g = new THREE.Group(); g.add(new THREE.Mesh(line(w, h), shell)); g.scale.setScalar(scale); s.add(g, 0, 3.72, 0.9); g.traverse((o) => (o.renderOrder = 5)); return g; };
  const thing = (g: THREE.Group, k: ItemKind, x: number, y: number, z: number, r = 0, m = inner) => { const n = buildItem(k); n.traverse((o) => { if (o instanceof THREE.Mesh) o.material = m; o.renderOrder = 6; }); const w = new THREE.Group(); w.add(n); w.scale.set(z, z, 0.02); w.position.set(x, y, 0.02); w.rotation.z = r; g.add(w); return w; };
  const pLittle = show(1.0, 1.0, 1.35), pBlue = show(1.5, 1.15, 1.35), pBrief = show(1.7, 0.98, 1.4);
  const mini = new THREE.Group(); mini.add(new THREE.Mesh(line(0.5, 0.46), gold)); pLittle.add(mini); mini.position.set(0, 0.1, 0.03);
  const miniEyes = [-1, 1].map((d) => { const e = new THREE.Mesh(ball(0.085, 14), dots); e.position.set(d * 0.1, 0.32, 0.05); e.scale.z = 0.1; e.renderOrder = 8; mini.add(e); return e; });
  thing(pBlue, 'umbrella', -0.4, 0.12, 0.62, 0.35); thing(pBlue, 'clock', 0.32, 0.1, 0.5); thing(pBlue, 'cactus', -0.12, 0.05, 0.62); thing(pBlue, 'spring', 0.56, 0.14, 0.62, -0.3); thing(pBlue, 'magnet', -0.5, 0.05, 0.45, -0.5);
  const quack = thing(pBrief, 'duck', -0.06, 0.12, 0.62, 0, gold);
  const duck = C.item('duck');
  s.burst('spark', 8.6, 0, 4.7, 1.1, 10, 0xffd21f, 1.4);
  for (const [x, y, t] of [[11.4, 3.6, 14.6], [14.6, 2.9, 14.9], [12.4, 4.6, 15.4], [15.8, 4.2, 15.8]]) s.burst('spark', t, x, y, -2, 5, 0xfff3b0, 0.35);

  const travel = (t: number) => keys(t, [[0, 0], [1.7, 3.1], [3.9, 3.1], [5.0, 5.7], [6.8, 5.7], [7.9, 8.3], [10.3, 8.3], [11.4, 10.9], [12.2, 10.9], [15.4, 16.3]]);
  return {
    length: 17, iris: { out: [0.4, 0.6] },
    shots: [
      { at: 0, from: [-0.8, 3.4, 14.2, -0.3, 2.9, 0], to: [-0.1, 3.3, 12.6, 0, 3.0, 0], move: [0, 2.2], calm: [-0.8, 3.4, 14.2, -0.3, 2.9, 0] },
      { at: 2.35, from: [0, 4.2, 8.4, 0, 4.2, 0], to: [0, 4.3, 7.8, 0, 4.3, 0], ease: lin },
      { at: 4.3, from: [0.2, 3.5, 14.2, 0.2, 3.25, 0], to: [0.2, 3.5, 13.6, 0.2, 3.3, 0], ease: lin },
      { at: 8.35, from: [0, 4.2, 8.4, 0, 4.25, 0], to: [0, 4.3, 7.2, 0, 4.35, 0], ease: lin },
      { at: 9.5, from: [0.4, 3.5, 14.2, 0.4, 3.25, 0], to: [1.2, 3.0, 11.6, 1.3, 2.6, 0], move: [10.3, 11.2], calm: [0.8, 3.5, 14.4, 0.8, 3.25, 0] },
      { at: 11.35, from: [2.6, 2.1, 6.8, 2.6, 1.85, 0], to: [2.6, 2.05, 6.1, 2.6, 1.85, 0], ease: lin },
      { at: 13.2, from: [4.2, 2.7, 12.5, 4.6, 2.2, 0], to: [13.0, 2.9, 14, 13.4, 2.75, 0], move: [13.4, 15.8] },
    ],
    cues: [[0, { music: 'belts' }], [2.5, { sound: 'dooropen' }], [5, { sound: 'dooropen' }], [7.9, { sound: 'dooropen' }], [8.6, { sound: 'float' }], [11.75, { sound: 'float' }], [12.05, { sound: 'close', bag: 'briefcase' }], [14, { music: 'dutyfree' }]],
    frame(t) {
      const S = travel(t); belt.set(S);
      const hurry = Math.max(0, Math.min(t, 15.2) - 12.75) * 2.9, off = Math.max(0, Math.min(t, 15.4) - 13.4) * 1.5;
      little.set({ x: -3.1 + S + off * 0.35, y: Y, walk: off && t < 15.4 ? 1 : 0, lx: 0.6 }); blue.set({ x: -5.7 + S + off * 0.2, y: Y, walk: off && t < 15.4 ? 1 : 0, lx: 0.6 }); brief.set({ x: -8.3 + S + hurry, y: Y, walk: hurry && t < 15.2 ? 1 : 0, lx: 0.7 }); trunk.set({ x: -10.8 + S, y: Y, lx: 0.3 }); trunk.lids(0.5);
      const busy = t > 1.7 && t < 3.9 || t > 5 && t < 6.8 || t > 7.9 && t < 10.3; lampM.color.setHex(busy ? 0xffb020 : 0x3fbf63); lampM.emissive.copy(lampM.color); lamp.scale.setScalar(busy ? 1.1 + Math.sin(t * 12) * 0.1 : 1);
      if (t > 15) for (const p of [little, blue, brief]) { p.lx = 0.2; p.ly = ramp(t, 15.2, 15.6) * 0.95; p.wide = 1 + ramp(t, 15.3, 15.6) * 0.14; p.smile = 0; p.y += hop(t, 15.5 + p.id * 0.13, 0.3, 0.2); }
      const up = (g: THREE.Group, a: number, b: number) => { const k = during(t, a, b, 0.25); g.visible = k > 0.01; g.position.x = (1 - ramp(t, a, a + 0.3)) * -0.6 + ramp(t, b - 0.3, b) * 0.6; g.scale.x = g.scale.y * k; };
      up(pLittle, 1.75, 3.9); up(pBlue, 5.05, 6.8); up(pBrief, 7.95, 10.4);
      const peek = (ramp(t, 2.75, 2.85) - ramp(t, 3.25, 3.3) + ramp(t, 3.38, 3.43)); miniEyes.forEach((e) => (e.scale.y = Math.max(0.05, peek))); mini.position.y = 0.1 + hop(t, 2.7, 0.3, 0.12); mini.rotation.z = Math.sin(t * 2) * 0.05;
      quack.rotation.z = wobble(t, 8.6, 2.2, 1.5) * 0.35; quack.position.y = 0.12 + hop(t, 8.55, 0.3, 0.18);
      // Everybody reads the screen, then looks at whoever it was.
      for (const p of [little, blue, trunk, brief]) if (Math.abs(p.x) > 1.7 && t < 11.2) p.see(0, 4.6);
      if (t > 1.6 && t < 3.9) { blue.wide = 1 + ramp(t, 2.8, 2.9) * 0.15; }
      if (t > 9.7) for (const p of [little, blue, trunk]) p.see(brief.x, 1.7);
      if (t > 8.6) { little.y += hop(t, 9.7, 0.25, 0.2) + hop(t, 10.0, 0.25, 0.2); for (const p of [little, blue]) { p.turn = 1 - ramp(t, 7.9, 8.2) * 2 + ramp(t, 13.4, 13.7) * 2; p.smile = ramp(t, 9.7, 10) * 0.65; } trunk.smile = ramp(t, 9.9, 10.2) * 0.5; trunk.lids(0.3); }
      // Out he comes, dignified, until he quacks.
      if (t > 10.4) {
        brief.lx = keys(t, [[10.9, 0.8], [11.45, 0.8], [11.55, -0.7, lin], [11.72, -0.7], [11.76, 0], [12.1, 0], [12.2, 0], [12.35, 0.7]]); brief.ly = keys(t, [[11.7, 0], [11.78, 0.9], [12.1, 0.3], [12.2, -0.15]]);
        brief.blush = ramp(t, 11.6, 12) * 1.1; brief.gape = during(t, 11.72, 12.08, 0.06) * 0.62; brief.sq = wobble(t, 12.08, 3.4, 7) * 0.2; brief.wide = 1 + during(t, 11.72, 12.3, 0.08) * 0.22; brief.blink = t > 12.6; if (t > 12.35 && t < 12.6) brief.lids(during(t, 12.35, 12.6, 0.08)); if (hurry) brief.rz = -0.07;
        const k = during(t, 11.7, 12.08, 0.07); if (k > 0.01) C.hold(brief, duck, 0.46 * k, 0.05, 0.02, 0); else duck.visible = false;
      } else duck.visible = false;
      const push = [passing([little, blue, brief, trunk], -1.75), passing([little, blue, brief, trunk], 1.75)]; flapsA.set((i) => push[0](i)); flapsB.set((i) => push[1](i));
    },
  };
};
