import * as THREE from 'three';
import { at, ball, box, cyl, matte, merge, mesh, paint } from '../../render/geo';
import { aeroplane, fade, frame, ground, wall } from '../props';
import type { Script } from '../stage';
import { TAG } from '../tags';
import { c01, during, hop, inn, jumpSquash, keys, lin, mix, out, pop, ramp, rnd } from '../time';

const ROOF = 90, SPOUT = 9.55;
/** White water in the corridors, and then, all at once, the sky. */
export const wetfloor: Script = (s) => {
  const C = s.cast, blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  const hall = new THREE.Group(), roof = new THREE.Group(); s.add(hall); s.add(roof, ROOF);
  // A long blue corridor with a river in it.
  const A = -14, B = 58; hall.add(wall(A, -3, B, 14, -3, 0xb9dcf2));
  const gs: THREE.BufferGeometry[] = [paint(cyl(0.24, B - A, 0.24, 16), 0xeea030, at((A + B) / 2, 6.2, -2.5, 0, 0, Math.PI / 2))], panes: THREE.BufferGeometry[] = [];
  for (let x = A + 1; x < B - 4; x += 6) { gs.push(...frame(x, 2.1, x + 4.4, 5.4, -2.92, 0xf3f9fd), paint(cyl(0.3, 0.3, 0.3, 16), 0xd98518, at(x - 0.7, 6.2, -2.5, 0, 0, Math.PI / 2))); panes.push(paint(new THREE.PlaneGeometry(4.4, 3.3), 0xfdc98c, at(x + 2.2, 3.75, -2.97))); }
  hall.add(mesh(merge(gs)), mesh(merge(panes), new THREE.MeshBasicMaterial({ vertexColors: true }), false), ground(A, B, -3, 9, -2.2, 0x2a78b8, matte));
  const wet = () => new THREE.MeshStandardMaterial({ color: 0x4fb6f2, transparent: true, opacity: 0.8, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.5 });
  const river = new THREE.PlaneGeometry(B - A, 12, 160, 8); river.rotateX(-Math.PI / 2); const surf = new THREE.Mesh(river, wet()); surf.position.set((A + B) / 2, 0, 3); surf.receiveShadow = true; hall.add(surf);
  const streak = new THREE.InstancedMesh(paint(box(1, 0.02, 0.07, 0.01, 1), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }), 60); streak.frustumCulled = false; hall.add(streak);
  // The end of the line: a wall of light and one very burst pipe.
  hall.add(fade(50, -2, 60, 12, -2.8, [[0, 0xffe9c0], [1, 0xfff8e8]], { opacity: 0.9 }));

  // The roof at sunset.
  const sun = new THREE.Mesh(paint(ball(4.2, 40), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffeebb, toneMapped: false })); sun.position.set(5, 7.4, -44);
  roof.add(fade(-80, -14, 90, 70, -46, [[0, 0xe8566a], [0.16, 0xff8a72], [0.34, 0xffb980], [0.55, 0xf29ab0], [0.8, 0x9b86d6], [1, 0x5a63c0]]), sun, ground(-30, 40, -9, 9, 0, 0x8a4d5f, matte));
  const deck: THREE.BufferGeometry[] = [paint(box(70, 0.5, 0.5, 0.08, 1), 0xf3b27a, at(5, 0.25, -9)), paint(box(2.6, 0.32, 2.4, 0.08), 0x3d7f95, at(0, 0.16, -0.4)), paint(box(1.9, 0.06, 1.7, 0.02, 1), 0x2b1522, at(0, 0.32, -0.4))];
  for (let x = -28; x < 40; x += 4) deck.push(paint(box(0.07, 0.02, 18, 0.005, 1), 0x7a4456, at(x, 0.005, 0))); for (const [x, h] of [[-13, 2.2], [-9.5, 1.4], [13, 1.8], [17, 2.6]]) deck.push(paint(box(2.2, h, 1.6, 0.08), 0x9a5a66, at(x, h / 2, -6)), paint(box(2.4, 0.2, 1.8, 0.05), 0x3d7f95, at(x, h, -6)));
  roof.add(mesh(merge(deck)));
  const clouds: THREE.BufferGeometry[] = []; for (let i = 0; i < 26; i++) { const g = Math.floor(i / 4), x = -34 + g * 12.5 + (i % 4) * 2.2, y = 9 + ((g * 5) % 4) * 4.4 + (i % 2) * 0.6; clouds.push(paint(ball(1.6 + rnd(i) * 0.9, 14), 0xffffff, at(x, y, -40, 0, 0, 0, 1.7, 0.62, 0.5))); }
  const puffs = new THREE.Mesh(merge(clouds), new THREE.MeshBasicMaterial({ color: 0xffd2c4, toneMapped: false })); roof.add(puffs);
  const lid = mesh(merge([paint(box(2.4, 0.16, 2.2, 0.05), 0x4f97ae, at(1.2, 0.08, 0)), paint(box(0.5, 0.1, 0.12, 0.03, 1), 0xf3b27a, at(2.1, 0.2, 0))])); lid.position.set(-1.25, 0.34, -0.4); roof.add(lid);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 1, 24, 6, true).translate(0, 0.5, 0), wet()); roof.add(column); column.position.set(0, 0.2, -0.4); const crown = mesh(merge(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = i ? 0.62 : 0; return paint(ball(0.34 + rnd(i) * 0.2, 12), i % 3 ? 0xf2fbff : 0xa9dff9, at(Math.cos(a) * r, rnd(i + 20) * 0.35 - Math.abs(r) * 0.2, Math.sin(a) * r * 0.8)); }))); roof.add(crown);
  const foam = mesh(merge(Array.from({ length: 12 }, (_, i) => { const a = i * 0.524 + 0.2; return paint(box(0.09, 0.34 + rnd(i) * 0.3, 0.05, 0.02, 1), 0xffffff, at(Math.cos(a) * 0.84, rnd(i + 5) * 0.8 + 0.1, Math.sin(a) * 0.84)); })), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }), false); roof.add(foam);
  const jet = aeroplane({ gear: false, trim: 0x2f8198 }); jet.node.scale.setScalar(0.62); roof.add(jet.node);

  const ducks = [0, 1, 2].map((i) => C.item('duck', i)), spare = C.item('duck');
  const crew = [{ p: brief, t: 9.8, x: 3.6 }, { p: little, t: 10.15, x: -1.95 }, { p: blue, t: 10.5, x: -3.1 }, { p: trunk, t: 11.1, x: 2.2 }];
  const at0 = (t: number) => keys(t, [[0, 0], [3, 7, inn], [9, 44, lin], [10, 51, lin]]) , gap = 3.7;
  for (let i = 0; i < 40; i++) { const t = 1 + i * 0.21; if (t < 9.2) for (const d of [0, 1, 2]) s.burst('drop', t + d * 0.07, at0(t) - d * gap - 0.4, 0.1, 0.5, 3 + (t > 3 ? 3 : 0), 0x9fdcfb, 0.4 + c01((t - 2) / 3) * 0.45); }
  for (const t of [4.9, 6.9]) for (const d of [0, 1, 2]) s.burst('drop', t + d * 0.42 + 0.35, at0(t + d * 0.42 + 0.35) - d * gap, 0.2, 0.6, 14, 0x7fd0fa, 0.9);
  for (let i = 0; i < 26; i++) s.burst('drop', SPOUT + i * 0.1, ROOF, 2.6, -0.2, 9, 0x7fd0fa, 1.05);
  for (const c of crew) { s.burst('drop', c.t + 0.95, ROOF + c.x, 0.15, 0.8, 9, 0x7fd0fa, 0.45); for (let i = 0; i < 5; i++) s.burst('drop', 12.75 + (c.p.id % 3) * 0.12 + i * 0.1, ROOF + c.x, 0.9, 0.9, 7, 0x9fdcfb, 0.55); }

  return {
    length: 20, iris: { out: [0.5, 0.72] },
    shots: [
      { at: 0, from: [1.2, 2.1, 12.5, -1.6, 1.45, 0], to: [2.2, 2.0, 11.5, -1.6, 1.45, 0], ease: lin, track: (t) => [at0(t) - 1.2, 0, 0] },
      { at: 4.0, from: [-0.6, 1.5, 7.4, -3.5, 1.3, 0], to: [-1.6, 1.5, 6.8, -3.8, 1.3, 0], ease: lin, track: (t) => [at0(t), 0, 0], calm: [-3, 1.6, 9, -3.6, 1.35, 0] },
      { at: 6.4, from: [1.8, 2.4, 12.5, -2.8, 1.4, 0], to: [3.4, 2.4, 14.5, -0.6, 1.8, 0], track: (t) => [at0(Math.min(t, 9.0)), 0, 0] },
      { at: SPOUT, from: [ROOF - 0.4, 2.3, 15.5, ROOF, 2.6, 0], to: [ROOF + 0.2, 2.1, 14.2, ROOF, 2.05, 0], move: [SPOUT, 12.2] },
      { at: 13.6, from: [ROOF - 2.5, 1.6, 6.4, ROOF - 2.45, 1.15, 0], to: [ROOF - 2.5, 1.35, 5.9, ROOF - 2.45, 1.4, 0], ease: lin },
      { at: 15.4, from: [ROOF + 4.6, 1.5, 7.5, ROOF + 4.6, 1.5, -5, 30], to: [ROOF + 4.4, 1.5, 16, ROOF + 4.4, 5, -8, 38], move: [15.7, 18.6] },
    ],
    cues: [[0, { music: 'wetfloor' }], [0.3, { sound: 'float' }], [5.2, { sound: 'splash' }], [7.2, { sound: 'splash' }], [SPOUT, { sound: 'splash' }], ...crew.map((c): [number, { sound: 'land' | 'thump'; value: number; bag: typeof c.p.kind }] => [c.t + 0.95, { sound: c.p === trunk ? 'thump' : 'land', value: 900, bag: c.p.kind }]), [13.4, { music: 'rooftop' }]],
    frame(t) {
      const up = t >= SPOUT; hall.visible = !up; roof.visible = up;
      if (!up) {
        s.light({ bg: 0xb9dcf2, sun: 0xffffff, power: 2.4, from: [-3, 11, 9], sky: 0xe8f6ff, ground: 0x8cc4ea, fill: 1.05, env: 0.5 });
        const X = at0(t), fast = ramp(t, 0.5, 4), p = river.attributes.position, wave = (x: number) => Math.sin(x * 1.1 - t * 5) * 0.06 * (0.4 + fast) + Math.sin(x * 2.3 - t * 7) * 0.03 * fast;
        for (let i = 0; i < p.count; i++) p.setY(i, wave(p.getX(i) + surf.position.x) + Math.sin(p.getZ(i) * 1.4 + t * 2) * 0.03); p.needsUpdate = true; river.computeVertexNormals();
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i < 60; i++) { const x = X - 12 + (((rnd(i) * 26 - t * (0.5 + rnd(i + 7))) % 26) + 26) % 26; streak.setMatrixAt(i, m.compose(v.set(x, wave(x) + 0.05, -2.4 + rnd(i + 3) * 7), q, w.set(0.4 + fast * 1.5 * rnd(i + 5), 1, 1))); } streak.instanceMatrix.needsUpdate = true;
        // Three ducks: a captain, two passengers holding on, and one very low in the water.
        [brief, blue, trunk].forEach((b, i) => {
          const x = X - i * gap - ramp(t, 9, 9.5) * 0.5, jump = hop(t, 4.9 + i * 0.42, 0.55, 0.95) + hop(t, 6.9 + i * 0.42, 0.6, 1.15), low = b === trunk ? -0.34 : 0, y = Math.max(wave(x), 0) + low + jump + (jump ? 0 : Math.sin(t * 4 + i) * 0.04) + ramp(t, 8.9 + i * 0.12, 9.6 + i * 0.12, inn) * 7, vy = (hop(t + 0.05, 4.9 + i * 0.42, 0.55, 0.95) - hop(t - 0.05, 4.9 + i * 0.42, 0.55, 0.95) + hop(t + 0.05, 6.9 + i * 0.42, 0.6, 1.15) - hop(t - 0.05, 6.9 + i * 0.42, 0.6, 1.15)) * 1.6;
          const tilt = Math.max(-0.35, Math.min(0.35, vy)) + Math.sin(t * 3 + i * 2) * 0.05 + 0.06 * fast, d = ducks[i], k = b === trunk ? 1.75 : 1.5;
          d.visible = true; d.position.set(x, y - 0.5, 0); d.rotation.set(0, -0.12, tilt); d.scale.setScalar(k);
          const seat = b === trunk ? 0.62 : 0.6, back = -0.28;
          b.set({ x: x + back * Math.cos(tilt) - seat * Math.sin(tilt), y: y + seat - 0.02 + back * Math.sin(tilt), z: 0, legs: 0.35, rz: tilt * 0.9 - 0.05 * fast, lx: 0.8, sq: -Math.min(0.12, jump * 0.12) });
          if (b === trunk) b.lids(1);
          if (b === brief) { b.lx = 0.95; b.lids(0.25); b.legs = 0.9; b.turn = 1; b.rz += -0.06; }
          if (b === blue) {
            b.wide = 1.12 + during(t, 4.5, 8, 0.4) * 0.12; b.brow = -0.3; b.gape = (during(t, 5.0, 5.9, 0.15) + during(t, 7.0, 8.0, 0.15)) * 0.42; b.lx = keys(t, [[1.5, 0.7], [1.7, 0], [2.4, 0], [2.6, 0.8]]); b.lids(during(t, 4.4, 4.75, 0.12));
            const hx = 0.62, hy = 1.12, up2 = hop(t, 2.2, 0.35, 0.3) + hop(t, 2.7, 0.35, 0.3) + jump * 0.38 + hop(t, 8.1, 0.35, 0.35);
            little.set({ x: x + hx * Math.cos(tilt) - hy * Math.sin(tilt), y: y + hy + hx * Math.sin(tilt) + up2 - 0.02, z: 0.02, rz: tilt, lx: 0.7, smile: 0.7, gape: (during(t, 2.1, 3.1, 0.12) + during(t, 4.9, 8.4, 0.15)) * 0.5, wide: 1.1, air: up2 > 0.05 ? 1 : 0, kick: 1 });
          }
        });
        spare.visible = false;
      } else {
        s.light({ bg: 0xff9f80, sun: 0xffc48a, power: 2.7, from: [4, 7, t < 15.4 ? 9 : 3], sky: 0xffd8c8, ground: 0xb0607a, fill: 0.95, env: 0.35 });
        ducks.forEach((d) => (d.visible = false));
        const gush = pop(t, SPOUT, 1.6, 4) * (1 - ramp(t, 11.6, 12.6, inn)), hgt = Math.max(0.01, 3 * gush + Math.sin(t * 13) * 0.08 * gush); column.visible = crown.visible = gush > 0.02; column.scale.set(1 + Math.sin(t * 17) * 0.05, hgt, 1); crown.position.set(0, hgt + 0.1, -0.4); crown.scale.set(1.15 + Math.sin(t * 15) * 0.08, 0.85 + Math.sin(t * 19) * 0.12, 1.1); crown.rotation.y = t * 3; foam.visible = column.visible; foam.position.set(0, 0.2 + ((t * 2.6) % 1) * Math.max(0, hgt - 1.2), -0.4); foam.rotation.y = t * 0.7;
        lid.rotation.z = pop(t, SPOUT, 1.4, 4) * 1.95 * (1 - ramp(t, 12.5, 12.85, inn));
        const S = 0.95;
        for (const c of crew) {
          const k = c01((t - c.t) / S), z = mix(-0.4, 0.75, k), big = c.p === trunk;
          c.p.set({ x: ROOF + mix(0, c.x, k), y: mix(2.6 * Math.min(1, k * 4 + 0.6), 0, k * k) + hop(t, c.t, S, big ? 1.2 : 1.9), z, shown: t > c.t, turn: Math.sign(c.x), air: k < 1 ? 1 : 0, kick: 1, rz: k < 1 ? -Math.sign(c.x) * Math.sin(k * Math.PI) * 0.7 : 0, wide: k < 1 ? 1.2 : 1, sq: jumpSquash(t, c.t, S, 1) });
          if (big) c.p.lids(k < 1 ? 1 : keys(t, [[12.1, 1], [12.3, 0.4]]));
          // A good shake.
          const sh = during(t, 12.7 + (c.p.id % 3) * 0.12, 13.35 + (c.p.id % 3) * 0.12, 0.12); c.p.rz += Math.sin(t * 46) * 0.13 * sh * (s.calm ? 0.4 : 1); if (sh > 0.3) c.p.lids(1);
        }
        const dk = c01((t - 10.75) / 1.1); spare.visible = t > 10.75; spare.position.set(ROOF + mix(0, 5.4, dk), mix(2.4, 0, dk * dk) + hop(t, 10.75, 1.1, 2) + hop(t, 11.85, 0.4, 0.35), mix(-0.4, 0.2, dk)); spare.rotation.set(0, 0.5, -Math.PI * 2 * dk); spare.scale.setScalar(1.1);
        // Oh.
        const look = ramp(t, 13.95, 14.25), rest = 13.45; if (t > rest) { for (const p of [blue, little, brief, trunk]) { const d = p.id * 0.17; p.turn = Math.sign(p.turn) * (1 - ramp(t, 13.5, 13.9)); p.ly = ramp(t, 13.9 + d, 14.2 + d) * 0.95; p.lx = ramp(t, 13.9 + d, 14.2 + d) * 0.25; p.wide = 1 + ramp(t, 14.1 + d, 14.4 + d) * 0.2; p.rx = -look * 0.1; p.blink = false; } blue.lift = ramp(t, 14.4, 14.8, out) * 0.05; blue.gape = ramp(t, 14.5, 15) * 0.32; little.gape = ramp(t, 14.7, 15.1) * 0.3; trunk.lids(0.4 - ramp(t, 14.6, 14.9) * 0.4); }
        if (t > 15.4) { // Seen from behind, small, under all of it.
          const pos: [typeof blue, number][] = [[blue, 2.6], [little, 3.45], [trunk, 4.8], [brief, 6.35]]; for (const [p, x] of pos) p.set({ x: ROOF + x, z: -1.6 + (p === trunk ? -0.2 : 0), ry: Math.PI, turn: 0 });
          const lean = ramp(t, 17.2, 17.9); little.x -= lean * 0.12; little.rz = -lean * 0.16; blue.rz = lean * 0.05; spare.position.set(ROOF + 8.2, 0, -1.6); spare.rotation.set(0, 0.4, 0);
        }
        lid.visible = column.visible || t < 15.4; const f = (t - 15.6) / 5; jet.node.position.set(mix(-24, 26, f), mix(9, 17, f), -30); jet.node.rotation.set(0, 0.1, 0.16); jet.node.visible = t > 15.4; puffs.position.x = (t - 15) * 0.25;
      }
    },
  };
};
