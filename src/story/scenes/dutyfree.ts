import * as THREE from 'three';
import { at, ball, box, cyl, merge, mesh, paint, pill } from '../../render/geo';
import { buildDog } from '../../render/scenery';
import { fade, ground, wall } from '../props';
import type { Script } from '../stage';
import { TAG } from '../tags';
import { c01, during, hop, jumpSquash, keys, lin, mix, ramp, smooth } from '../time';

const NEST = 1.4;
/** They creep past the guard dog. Then Sleepy sees the basket. */
export const dutyfree: Script = (s) => {
  s.light({ bg: 0xf7e3ea, sun: 0xffeedd, power: 2.4, from: [-5, 11, 10], sky: 0xffffff, ground: 0xe0b8c8, fill: 1, env: 0.45 });
  const C = s.cast, blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  s.add(wall(-20, -1, 26, 13, -3, 0xf4dfe6)); s.add(ground(-20, 26, -3, 9, 0, 0x8d4a83));
  const tiles: THREE.BufferGeometry[] = []; for (let i = 0; i < 23; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) tiles.push(paint(new THREE.PlaneGeometry(2, 2), 0x9d5a93, at(-19 + i * 2, 0.004, -2 + j * 2, -Math.PI / 2))); s.add(mesh(merge(tiles), undefined, false));
  // Lit shelves of bottles, hearts of glass and other nonsense.
  const gs: THREE.BufferGeometry[] = [], col = [0x6a3cc9, 0x17ab8e, 0xf5b21d, 0xe5342b, 0x1b86d8, 0xf0629f];
  for (const X of [-9.5, -3.2, 3.1, 9.4, 15.7]) {
    s.add(fade(X - 2.6, 0.9, X + 2.6, 5.9, -2.94, [[0, 0xffd9b0], [1, 0xfff1dc]]));
    gs.push(paint(box(0.2, 6.2, 0.9, 0.05), 0xc79a4b, at(X - 2.7, 3.1, -2.7)), paint(box(0.2, 6.2, 0.9, 0.05), 0xc79a4b, at(X + 2.7, 3.1, -2.7)), paint(box(5.6, 0.7, 1, 0.08), 0x9a4d8e, at(X, 6.2, -2.7)), paint(box(5.4, 0.9, 1, 0.05), 0x9a4d8e, at(X, 0.45, -2.7)));
    for (let r = 0; r < 3; r++) { const y = 0.95 + r * 1.65; gs.push(paint(box(5.3, 0.09, 0.8, 0.02, 1), 0xfaf3ea, at(X, y, -2.7))); for (let i = 0; i < 7; i++) { const x = X - 2.2 + i * 0.73, c = col[(i * 2 + r + Math.round(X)) % 6 < 0 ? 0 : (i * 2 + r + Math.round(X + 20)) % 6], k = (i + r) % 3; if (k === 0) gs.push(paint(ball(0.24, 16), c, at(x, y + 0.28, -2.65)), paint(cyl(0.07, 0.2, 0.07, 10), 0xf3c14a, at(x, y + 0.58, -2.65))); else if (k === 1) gs.push(paint(box(0.36, 0.6, 0.3, 0.07, 2), c, at(x, y + 0.35, -2.65)), paint(box(0.16, 0.18, 0.16, 0.03, 1), 0x2a2740, at(x, y + 0.74, -2.65))); else gs.push(paint(cyl(0.17, 0.55, 0.13, 14), c, at(x, y + 0.32, -2.65)), paint(pill(0.05, 0.2, 8), c, at(x, y + 0.72, -2.65))); } }
  }
  s.add(mesh(merge(gs)));
  const dog = buildDog(); s.add(dog.root); s.add(dog.basket); dog.basket.scale.set(1.75, 1.3, 1.5);
  const water = s.add(ground(-20, 26, -3, 9, 0, 0x57bdf5, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.8, roughness: 0.05, metalness: 0.1, envMapIntensity: 1.5 }))); water.visible = false;
  const foam = s.add(mesh(paint(new THREE.TorusGeometry(1.28, 0.05, 6, 44), 0xffffff, at(0, 0, 0, Math.PI / 2, 0, 0, 1, 0.88, 1)), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }), false));
  const zs = [0, 1, 2].map((i) => { const z = s.add(mesh(merge([paint(box(0.3, 0.07, 0.05, 0.02, 1), 0xffffff, at(0, 0.14, 0)), paint(box(0.3, 0.07, 0.05, 0.02, 1), 0xffffff, at(0, -0.14, 0)), paint(box(0.36, 0.07, 0.05, 0.02, 1), 0xffffff, at(0, 0, 0, 0, 0, 0.8))]), undefined, false)); z.userData.i = i; return z; });
  s.burst('spark', 6.55, NEST + 0.4, 1.7, 0.6, 8, 0xff4b3a); s.burst('puff', 9.85, NEST, 0.3, 0.7, 9); for (let i = 0; i < 12; i++) s.burst('drop', 14.4 + i * 0.32, NEST + 1.4 + i * 0.42, 0.35, 0.4, 4, 0x7fd0fa, 0.35);

  const creep = (t: number, t0: number, x0: number, x1: number, v: number) => { const x = Math.min(x1, x0 + Math.max(0, t - t0) * v); return { x, on: t > t0 && x < x1 }; };
  return {
    length: 18.6, iris: { out: [0.5, 0.5] },
    shots: [
      { at: 0, from: [-1.8, 2.7, 13.2, -1.1, 1.75, 0], to: [0.5, 2.6, 12.6, 0.9, 1.7, 0], move: [0.4, 4.4] },
      { at: 5.0, from: [0.4, 1.7, 6.9, 0.5, 1.25, 0], to: [0.5, 1.65, 6.3, 0.65, 1.2, 0], ease: lin },
      { at: 6.6, from: [1.7, 2.3, 11, 1.8, 1.6, 0], to: [1.6, 2.2, 10.2, 1.6, 1.5, 0], move: [7.6, 9.6] },
      { at: 13.6, from: [NEST + 0.2, 2.5, 9.2, NEST, 1.25, 0], to: [NEST + 2.6, 3.0, 11.6, NEST + 2.2, 1.35, 0], move: [14, 18.4] },
    ],
    cues: [[0, { music: 'dutyfree' }], [6.55, { sound: 'dogwake' }], [9.85, { sound: 'thump', bag: 'trunk' }], [12.1, { sound: 'land', bag: 'little', value: 400 }], [12.95, { sound: 'land', bag: 'briefcase', value: 400 }], [13.5, { sound: 'land', value: 400 }], [14.6, { music: 'wetfloor' }], [14.7, { sound: 'float' }]],
    frame(t) {
      const tip = (p: typeof blue, w: { x: number; on: boolean }, z = 1.35) => p.set({ x: w.x, z, walk: w.on ? 1 : 0, high: 1.9, cyc: w.x / 0.62, rz: w.on ? -0.05 : 0, lx: 0.5 });
      // One at a time, on tiptoe, one eye on the dog.
      const b1 = creep(t, 0, -1.2, 4.4, 1.35), l1 = creep(t, 0.1, -2.5, 3.5, 1.3), n1 = creep(t, 0.2, -3.7, 2.95 - 0.35, 1.3), k1 = creep(t, 0.4, -5.6, -0.15, 1.3);
      tip(brief, b1); tip(little, l1); tip(blue, n1); tip(trunk, k1, 1.0);
      for (const p of [brief, little, blue]) { p.see(NEST, 0.9); p.wide = 1.05; if (!(p === brief ? b1 : p === little ? l1 : n1).on) p.turn = 1 - ramp(t, 4.6, 4.9) * 2; if (t > 4.6) p.see(trunk.x, 1.4); }
      blue.brow = -0.25; blue.sq = 0.05;
      // The basket. It looks so soft.
      trunk.lids(keys(t, [[4.2, 0.45], [4.7, 0.3], [5.3, 0.55]])); trunk.see(NEST, 0.4);
      trunk.gape = during(t, 5.55, 6.55, 0.35) * 0.72; trunk.lids(Math.max(trunk.left, during(t, 5.5, 6.5, 0.2) * 1)); trunk.rx = -during(t, 5.5, 6.5, 0.4) * 0.1; trunk.sq = -during(t, 5.5, 6.5, 0.4) * 0.08;
      const fright = during(t, 6.6, 9.2, 0.08); if (fright) { for (const p of [brief, little, blue]) { p.see(NEST - 0.2, 1); p.wide = 1 + 0.22 * fright; p.x += Math.sin(t * 50) * 0.012 * (s.calm ? 0 : fright); p.y += hop(t, 6.6, 0.25, 0.2); } trunk.lids(0.3); trunk.wide = 1 + fright * 0.08; }
      // The dog has a sniff, and decides.
      const nap = t > 10.45, awake = t > 6.5 && !nap, dx = keys(t, [[7.2, NEST], [8, 1.3], [9.1, 1.3], [9.4, 1.9]]), sniff = during(t, 8, 9, 0.2);
      const lifted = keys(t, [[9.9, 0], [10.2, 0.75], [10.45, 1.02]]) , float = ramp(t, 13.9, 15.2) * 0.42, sail = Math.max(0, t - 14.6) ** 1.6 * 0.36, bob = float ? Math.sin(t * 1.9) * 0.05 * ramp(t, 14, 15.5) : 0, roll = float ? Math.sin(t * 1.4) * 0.035 * ramp(t, 14, 15.5) : 0;
      dog.update(t < 7.2 || nap ? NEST + sail : dx, (awake ? 0 : 0.2) + (nap ? 1.0 : lifted) + float + bob, -1, awake ? 'back' : 'sleep', t * 0.8, awake && t > 7.2 && t < 8 ? t * 40 : 0, awake ? 1 : 0);
      dog.root.position.z = nap ? -0.12 : mix(-0.05, 0.1, ramp(t, 7, 7.5)); if (sniff) { dog.root.position.y += Math.abs(Math.sin(t * 14)) * 0.03; dog.root.rotation.z = 0.1 * sniff; }
      if (nap) dog.root.position.y += Math.sin(t * 1.7) * 0.015;
      dog.basket.position.set(NEST + sail, float + bob, 0); dog.basket.rotation.z = roll;
      // In he goes. One by one the others give up being afraid.
      const into = (p: typeof blue, t0: number, d: number, x: number, z: number, y: number, h: number) => { const k = c01((t - t0) / d); if (t < t0 - 0.3) return; const x0 = p.x, z0 = p.z; p.x = mix(x0, x, k) + sail; p.z = mix(z0, z, smooth(k)); p.y = mix(0, y, k) + hop(t, t0, d, h) + float + bob; p.sq = jumpSquash(t, t0, d, 0.9); p.air = k > 0 && k < 1 ? 1 : 0; p.walk = 0; p.legs = 1 - ramp(t, t0 + d - 0.1, t0 + d + 0.15); p.rz = roll; };
      into(trunk, 9.3, 0.55, NEST - 0.1, 0.1, 0.16, 0.6); if (t > 9.85) { trunk.smile = 0.5; trunk.lids(keys(t, [[9.9, 0.3], [10.7, 1]])); trunk.lx = 0.6; trunk.ly = 0.6; }
      if (t > 9.2 && t < 13.6) { for (const p of [brief, little, blue]) p.see(NEST, 1); blue.lx = keys(t, [[10.8, -0.7], [10.95, 0.5], [11.6, 0.5], [11.75, -0.7]]); brief.lx = keys(t, [[10.9, -0.7], [11.05, -0.5]]); }
      if (t > 11.1 && t < 11.62) { little.walk = 1; } little.x -= ramp(t, 11.1, 11.6, lin) * 0.75; into(little, 11.65, 0.45, NEST + 0.52, 0.75, 0.2, 0.75);
      brief.x -= ramp(t, 11.9, 12.4, lin) * 1.6; if (t > 11.9 && t < 12.4) brief.walk = 1; into(brief, 12.5, 0.45, NEST - 0.75, 0.82, 0.2, 0.8);
      if (t > 12.3 && t < 13) { blue.lx = 0; blue.ly = 0; } into(blue, 13.05, 0.42, NEST + 0.02, 0.98, 0.17, 0.6);
      const shut = ramp(t, 13.7, 14.2); if (t > 13.6) { for (const p of [little, brief, blue]) { p.lids(shut); p.turn = 0; p.wide = 1; p.smile = 0; p.sq += Math.sin(t * 1.7 + p.id) * 0.018; } trunk.sq += Math.sin(t * 1.7) * 0.015;
        blue.right = keys(t, [[13.7, 0], [14.2, 1], [16.1, 1], [16.3, 0.25], [17.7, 0.25], [17.9, 1]]); blue.lx = keys(t, [[16.4, 0.4], [16.7, -0.8], [17.2, -0.8], [17.4, 0.6]]); blue.ly = -0.5; }
      water.visible = foam.visible = t > 13.6; water.position.y = -0.03 + ramp(t, 13.5, 15.4) * 0.42 + Math.sin(t * 1.9) * 0.012; foam.position.set(NEST + sail, water.position.y + 0.015, 0); foam.scale.setScalar(1 + Math.sin(t * 3) * 0.03); (foam.material as THREE.MeshBasicMaterial).opacity = ramp(t, 14, 15) * 0.7;
      zs.forEach((z, i) => { const k = ((t * 0.38 + i / 3) % 1), on = t < 6.4 || t > 10.8; z.visible = on; z.position.set(NEST + sail - 0.5 + k * 0.55 + Math.sin(k * 6) * 0.08, (t < 7 ? 1.15 : 2.1) + float + k * 1.1, 0.5); z.scale.setScalar(Math.sin(k * Math.PI) * 0.9 + 0.001); });
    },
  };
};
