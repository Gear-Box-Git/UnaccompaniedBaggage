import * as THREE from 'three';
import { at, ball, box, cyl, matte, merge, mesh, paint } from '../../render/geo';
import { ladderGeometry } from '../../render/items';
import { conveyor, aeroplane, fade, ground } from '../props';
import type { Script } from '../stage';
import { TAG, tagMesh } from '../tags';
import { c01, during, hop, inn, jumpSquash, keys, lin, mix, out, pop, ramp, rnd, smooth, wobble } from '../time';

/** Last call. Everyone is aboard but the smallest, and the plane has started to roll. */
export const rooftop: Script = (s) => {
  s.light({ bg: 0xff9f80, sun: 0xffc48a, power: 2.9, from: [-4, 8, 9], sky: 0xffd8c8, ground: 0xb0607a, fill: 0.95, env: 0.38 });
  const C = s.cast, blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  const teal = C.bag('regular', 'teal', { tag: TAG.palm }), red = C.bag('regular', 'red', { tag: TAG.wheel, dark: true });
  const SKY = 120, apron = new THREE.Group(); s.add(apron);
  apron.add(fade(-90, -8, 110, 46, -52, [[0, 0xff8f7a], [0.2, 0xffa67c], [0.5, 0xffc08c], [0.8, 0xf2a0b4], [1, 0xc79ad6]])); apron.add(ground(-90, 110, -50, 12, 0, 0x7d4557, matte));
  const low = new THREE.Mesh(paint(ball(6, 40), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffeebb, toneMapped: false })); low.position.set(-15, 6.5, -50); apron.add(low);
  const gs: THREE.BufferGeometry[] = []; for (let x = -40; x < 70; x += 5.5) gs.push(paint(box(2.8, 0.01, 0.24, 0.004, 1), 0xffc04a, at(x, 0.01, 4.2))); for (let i = 0; i < 9; i++) gs.push(paint(box(5 + rnd(i) * 7, 1.4 + rnd(i + 4) * 2, 2, 0.05, 1), 0xc2495c, at(-44 + i * 13, 0.9, -47))); apron.add(mesh(merge(gs), matte, false));
  const plane = aeroplane({ hatch: true, trim: 0x2f8198, body: 0xf8e6d4, pane: 0x2a2238 }); s.add(plane.node); const D = plane.at;
  // The loader: a belt on wheels.
  const cart = new THREE.Group(), L0 = [-8.6, 0.15], L1 = [D.x - 0.95, D.y - 0.06], len = Math.hypot(L1[0] - L0[0], L1[1] - L0[1]), slope = Math.atan2(L1[1] - L0[1], L1[0] - L0[0]);
  const ramp3 = conveyor(0, len, 0, 0, 1.5, { edge: 0xf2a32c, beam: 0xe08a1c, legs: false }); ramp3.node.position.set(L0[0], L0[1], D.z + 0.35); ramp3.node.rotation.z = slope; cart.add(ramp3.node);
  cart.add(mesh(merge([paint(box(2, 0.42, 1.2, 0.1), 0xf2a32c, at(-5, 0.4, D.z + 0.2)), paint(box(0.2, 0.6, 0.8, 0.04), 0x8c8797, at(-4.5, 0.75, D.z + 0.3)), ...[-5.7, -4.3].flatMap((x) => [-0.55, 0.65].map((z) => paint(cyl(0.36, 0.26, 0.36, 20), 0x1d1a26, at(x, 0.36, D.z + 0.2 + z, Math.PI / 2))))]))); s.add(cart);
  const onRamp = (x: number) => (x < L0[0] ? 0 : Math.min(L1[1], L0[1] + (x - L0[0]) * Math.tan(slope)) + 0.03);
  const ladder = s.add(mesh(ladderGeometry(3.4, true))); ladder.visible = false;
  // The big finish: the plane against the sun.
  const sky = new THREE.Group(); s.add(sky, SKY);
  sky.add(fade(-60, -30, 60, 40, -40, [[0, 0xff7f76], [0.35, 0xffa67c], [0.62, 0xffc794], [1, 0xc99ad8]])); const disc = new THREE.Mesh(paint(ball(6.4, 48), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xfff0c4, toneMapped: false })); disc.position.set(0, 0, -34); sky.add(disc);
  const cl: THREE.BufferGeometry[] = []; for (let i = 0; i < 24; i++) cl.push(paint(ball(1.5 + rnd(i) * 1.3, 14), 0xffffff, at(-30 + i * 2.6, -8.6 + Math.sin(i * 1.9) * 0.9, -22 + (i % 3), 0, 0, 0, 1.7, 0.7, 0.6))); sky.add(new THREE.Mesh(merge(cl), new THREE.MeshBasicMaterial({ color: 0xffb7a0, toneMapped: false })));
  const jet = aeroplane({ gear: false, trim: 0x2f8198, body: 0xf8e6d4, pane: 0xffe9a8, lit: true }); jet.node.scale.setScalar(0.3); sky.add(jet.node); const tag = s.add(tagMesh(TAG.snow)); tag.scale.setScalar(0.9);

  const roll = (t: number) => 0.55 * Math.max(0, Math.min(t, 11.4) - 6.2) ** 1.35 * 0.62 + (t > 11.4 ? 1.35 * (t - 11.4) + 1.5 * Math.max(0, t - 12.2) ** 2 : 0);
  s.burst('puff', 6.2, L1[0], L1[1] - 0.2, D.z + 0.8, 8, 0xffd9c0); s.burst('puff', 13, 0, 0.3, 2.4, 12, 0xffd9c0, 2, 0.25, 14.2); s.burst('spark', 10.95, 2.4 - 2.6, D.y + 1.2, D.z + 1, 8, 0xffd21f);
  const climb = (p: typeof blue, t: number, t0: number, x0: number, v: number) => { const x = x0 + Math.max(0, t - t0) * v, inside = x > D.x - 0.1; p.set({ x: Math.min(x, D.x), y: Math.min(D.y, onRamp(x)), z: D.z + 0.35 - ramp(x, D.x - 0.9, D.x) * 0.5, walk: 1, cyc: x / 0.86, rz: x > L0[0] && x < L1[0] ? slope * 0.7 : -0.05, lx: 0.8, shown: !inside }); return x; };
  return {
    length: 20, iris: { out: [0.5, 0.5] },
    shots: [
      { at: 0, from: [-3.2, 3.1, 21, -2.6, 3.3, 0], to: [-5, 2.7, 17.4, -4.6, 2.75, 0], move: [0, 4.4] },
      { at: 4.6, from: [-3.6, 3.0, 8.8, -3.0, 2.72, 1.5], to: [-3.7, 3.0, 8.2, -3.1, 2.75, 1.5], ease: lin },
      { at: 6.6, from: [-9.4, 1.7, 9.6, -8.2, 1.35, 1.8], to: [-5.6, 2.8, 9.4, -4.8, 2.3, 1.8], move: [6.7, 8.3], ease: lin, calm: [-7.4, 2.4, 13, -6.8, 1.9, 1.8] },
      { at: 8.45, from: [-2.4, 2.3, 10.4, -2.5, 2.5, 1.6], to: [0.1, 1.6, 9.4, 0.5, 2.5, 1.6], move: [8.45, 11.5], calm: [-1.2, 1.7, 12.8, -1.0, 2.5, 1.6] },
      { at: 12.3, from: [2.0, 2.9, 19, 2.2, 3.1, 0], to: [6.5, 2.7, 21, 7.5, 3.2, 0], move: [12.3, 14.4] },
      { at: 14.4, from: [SKY, 0.4, 22, SKY, 0.2, -30, 32], to: [SKY, 0, 19, SKY, 0.4, -30, 32], ease: lin },
    ],
    cues: [[0, { music: 'rooftop' }], [6.2, { sound: 'blockland' }], [9.15, { sound: 'open' }], [10.95, { sound: 'pack' }], [11.05, { sound: 'close' }], [12.15, { sound: 'doorshut' }], [13, { sound: 'gust' }], [14.6, { music: 'hold' }]],
    frame(t) {
      const far = t >= 14.4; sky.visible = tag.visible = far; const X = roll(t); plane.node.position.x = X; plane.node.visible = cart.visible = apron.visible = !far;
      plane.node.position.y = ramp(t, 13.4, 14.8, inn) * 2; plane.node.rotation.z = ramp(t, 13.1, 14.4) * 0.08; plane.node.position.y += Math.sin(t * 31) * 0.008 * (s.calm ? 0 : 1);
      plane.door.rotation.x = keys(t, [[0, -1.7], [11.75, -1.7], [12.15, 0, inn]]); cart.position.x = -ramp(t, 6.2, 7) * 0.12; ramp3.set(t * 1.2);
      climb(teal, t, 0, -6.0, 1.7); climb(red, t, 0, -7.6, 1.7); climb(brief, t, 0, -9.4, 2.4);
      // Nervous puts his shoulder to Sleepy.
      const tx = climb(trunk, t, 0, -9.6, 1.55); trunk.lids(0.55); trunk.lx = 0.3; trunk.rz = t > 1 && tx < L1[0] ? slope * 0.7 : 0; trunk.z -= 0.05;
      const bx = climb(blue, t, 0, -10.78, 1.55); blue.shown = !far; blue.cyc = bx / 0.6; blue.rz = -0.16 + (bx > L0[0] && bx < L1[0] ? slope * 0.7 : 0); if (t < 4.6) blue.lids(0.35 + Math.max(0, Math.sin(t * 9)) * 0.2);
      if (t > 4.6) { // In the doorway. He counts. One short.
        const w = wobble(t, 10.95, 3, 5); blue.set({ x: D.x + X - 0.02, y: D.y + plane.node.position.y, z: D.z + 0.12, turn: keys(t, [[4.6, 1], [5.05, 1], [5.3, -1]]), sq: w * 0.25, od: -1, blink: t < 6 });
        blue.lx = keys(t, [[4.6, 0.6], [5.1, 0.6], [5.3, -0.9]]); blue.ly = keys(t, [[5.3, 0], [5.6, -0.4]]); blue.wide = 1 + ramp(t, 5.6, 5.8) * 0.2; blue.y += hop(t, 5.75, 0.24, 0.18) + hop(t, 6.3, 0.3, 0.2);
        if (t > 8.45) { blue.see(little.x, little.y + 0.4); blue.lids(during(t, 8.75, 9.1, 0.12)); blue.brow = -0.2; blue.sq += during(t, 8.7, 9.12, 0.12) * 0.2; blue.open = pop(t, 9.12, 2.4, 9) * (1 - pop(t, 11.0, 2.2, 11)); if (t > 11.1) { blue.lids(ramp(t, 11.1, 11.2) * 0.4); blue.smile = 0.7; blue.wide = 1; blue.lx = 0; blue.ly = -0.3; } }
        if (t > 12.12) blue.shown = false;
      }
      // Little legs, long run.
      const run = keys(t, [[0, -15.5], [5.9, -13.4], [6.6, -10.4, lin], [8.3, L1[0] - 0.12, lin], [9.75, L1[0] - 0.12], [10.5, D.x + roll(10.5) - 1.05, lin]]), edge = t > 8.3 && t < 9.75;
      const over2 = c01((t - 9.75) / 0.75), ly = over2 > 0 ? mix(L1[1], D.y + 0.25, over2) + 0.06 : onRamp(run);
      little.set({ x: run, y: ly, z: D.z + 0.35, walk: edge || t < 0.2 ? 0 : 1, lx: 0.9, ly: 0.2, rz: edge ? Math.sin((t - 8.3) * 13) * 0.16 * (1 - ramp(t, 8.7, 9.1)) : -0.12, wide: 1.1, brow: -0.25 }); little.ly = edge ? keys(t, [[8.3, -0.7], [8.8, -0.7], [9.0, 0.3]]) : 0.2;
      if (t > 10.5) { const k = c01((t - 10.5) / 0.45), bodyX = blue.x, bodyY = blue.y + 0.62; little.x = mix(run, bodyX + 0.02, k); little.y = mix(ly, bodyY, k) + hop(t, 10.5, 0.45, 0.45); little.z = mix(D.z + 0.35, blue.z - 0.02, k); little.walk = 0; little.air = 1; little.kick = 1 - k; little.legs = 1 - ramp(k, 0.8, 1); little.sq = jumpSquash(t, 10.5, 0.45, 0.6); little.s = 1 - ramp(t, 11.0, 11.12) * 0.4; little.shown = t < 11.12; little.rz = Math.sin(k * Math.PI) * 0.3; }
      // The ladder reaches back as the gap opens.
      const reach = ramp(t, 9.12, 9.5, out) * (1 - ramp(t, 10.6, 10.95, inn)), foot = L1[0] - 0.15, hx = D.x + X - 0.35; ladder.visible = reach > 0.03; const dx = foot - hx, dy = L1[1] + 0.06 - (D.y + 0.42), ll = Math.hypot(dx, dy); ladder.position.set(hx, D.y + 0.42, D.z + 0.35); ladder.rotation.set(0, 0, Math.atan2(dy, dx) - (1 - ramp(t, 9.12, 9.5, smooth)) * 0.9); ladder.scale.set((ll / 3.4) * reach, 1, 1);
      if (over2 > 0 && over2 < 1) little.y = mix(L1[1] + 0.06, D.y + 0.42, over2) + 0.05;
      if (far) { for (const p of C.all) p.shown = false; const f = (t - 14.4) / 5.6; jet.node.position.set(mix(-9.5, 8.5, f), mix(-3.2, 3.6, f), -14); jet.node.rotation.set(0.1, -0.15, 0.3); disc.position.y = -0.4;
        const g = c01((t - 15.2) / 4); tag.position.set(SKY + 2.4 + Math.sin(g * 14) * 0.7, mix(6, -5.5, g), 2); tag.rotation.set(Math.sin(g * 9) * 0.6, g * 7, Math.sin(g * 14) * 0.5); }
    },
  };
};
