import * as THREE from 'three';
import { at, box, matte, merge, mesh, paint, toy } from '../../render/geo';
import { conveyor, curtain, fade, frame, ground, passing, portal, wall } from '../props';
import type { Script } from '../stage';
import { TAG } from '../tags';
import { during, hop, keys, lin, mix, ramp, wobble } from '../time';

const IN = 1.6, Y = 1, FAR = 40;
/** The flaps at the end of check-in. Sleepy does not fit, until he does. */
export const checkin: Script = (s) => {
  s.light({ bg: 0xf4efe4, sun: 0xfff0d8, power: 2.5, from: [-5, 11, 10], sky: 0xffffff, ground: 0xd8c4a8, fill: 1, env: 0.45 });
  const C = s.cast, blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  // This side: check-in, all cream and peach.
  s.add(wall(-22, 0, 16, 12, -2.4, 0xf0eadd)); s.add(ground(-22, 16, -2.4, 9, 0, 0x2b8390));
  const trim: THREE.BufferGeometry[] = [paint(box(38, 0.4, 0.12, 0.03, 1), 0x1f6379, at(-3, 0.2, -2.33))];
  for (const x of [-12.5, -7.7, -2.9]) { s.add(fade(x, 2.5, x + 4, 6.3, -2.36, [[0, 0xffd9a0], [1, 0xfcc286]])); trim.push(...frame(x, 2.5, x + 4, 6.3, -2.3)); }
  s.add(mesh(merge(trim)));
  const belt = conveyor(-14, 6, Y, 0, 1.7); s.add(belt.node);
  // The hole in the wall, big enough for nearly everyone.
  const house = s.add(portal(IN, Y, 0x0f5f62, 0xffcf1f, 1)), flaps = curtain(2.06, 1.42, 8); s.add(flaps.node, IN + 0.05, Y + 1.47, 0);

  // The other side: the great hall of belts, far to the right.
  const hall = new THREE.Group(); s.add(hall, FAR);
  hall.add(fade(-40, -10, 60, 34, -19, [[0, 0x8fa3c6], [0.6, 0xcfd9e8], [1, 0xe6ecf4]]), ground(-40, 60, -19, 9, -4, 0x4d5a78));
  const out = portal(-2.6, Y, 0x3f6fb5, 0xf0b429, -1), exit = curtain(2.06, 1.42, 8); hall.add(out, exit.node); exit.node.position.set(-2.55, Y + 1.47, 0);
  const b2 = conveyor(-6, 26, Y, 0, 1.7, { edge: 0xf0b429, beam: 0x3f6fb5 }); hall.add(b2.node); b2.node.scale.y = 1;
  const posts: THREE.BufferGeometry[] = [], far = Array.from({ length: 9 }, (_, i) => {
    const g = new THREE.Group(), y = [-1.6, 2.6, 5.2, 0.4, 7.8, 10.4, 3.9, 13, 9][i], z = -5 - (i % 4) * 3.4, tilt = [0.05, -0.1, 0.12, -0.04, -0.09, 0.07, 0.15, -0.05, 0.02][i], w = 60;
    const gs = [paint(box(w, 0.35, 1.7, 0.05, 1), i % 2 ? 0x5a86c6 : 0xf0b429, at(0, -0.2, 0)), paint(box(w, 0.06, 1.5, 0.01, 1), 0x2b2830, at(0, 0, 0))];
    for (let px = -24; px <= 24; px += 12) posts.push(paint(box(0.45, 40, 0.45, 0.04, 1), 0x7e93bb, at(6 + i * 3 + px * Math.cos(tilt), y + px * Math.sin(tilt) - 20.4, z - 0.3)));
    g.add(mesh(merge(gs), toy, false));
    const cases = mesh(merge(Array.from({ length: 12 }, (_, j) => [paint(box(1.0, 0.8, 0.5, 0.1, 2), [0xe5342b, 0x17ab8e, 0xf2801d, 0x6a3cc9, 0xf3bb1c, 0xf0629f, 0x1b86d8][(i * 3 + j * 2) % 7], at(j * 5 - 30, 0.44, 0)), paint(box(0.06, 0.82, 0.52, 0.01, 1), 0x1d1a26, at(j * 5 - 30.3, 0.44, 0)), paint(box(0.06, 0.82, 0.52, 0.01, 1), 0x1d1a26, at(j * 5 - 29.7, 0.44, 0))]).flat()), toy, false);
    g.add(cases); g.position.set(6 + i * 2, y, z); g.rotation.z = tilt; hall.add(g); return { cases, v: (i % 2 ? -1 : 1) * (1.1 + (i % 3) * 0.5) };
  });
  hall.add(mesh(merge(posts), toy, false));
  const wig = s.add(mesh(merge([paint(box(0.24, 0.045, 0.8, 0.02, 2), 0x3c3746, at(0.1, 0.62, 0.03, 0, 0.1, 0)), paint(box(0.24, 0.5, 0.045, 0.02, 2), 0x3c3746, at(0.13, 0.4, 0.42, -0.35, 0.1, 0.06))]), matte));

  s.burst('puff', 7.95, IN, Y + 1.4, 0.6, 8); s.burst('spark', 7.95, IN - 0.1, Y + 1.5, 0.9, 8, 0xffffff); s.burst('puff', 10.75, IN - 0.2, Y + 0.6, 0.7, 12, 0xf3ece0, 1.4); s.burst('puff', 12.25, FAR + 0.05, Y, 0.6, 9);
  const stuck = IN - 0.52;
  return {
    length: 17.6, iris: { out: [0.5, 0.42] },
    shots: [
      { at: 0, from: [-3.9, 3.0, 12.2, -1.0, 1.75, 0], to: [-3.3, 2.9, 11, -0.5, 1.75, 0], ease: lin },
      { at: 4.1, from: [-2.6, 2.2, 7.2, 0.35, 1.72, 0], to: [-2.6, 2.3, 7.8, 0.1, 1.75, 0], move: [5.8, 7.2] },
      { at: 8.4, from: [-2.6, 2.3, 7.8, 0.35, 1.8, 0], to: [-1.9, 2.1, 6.2, 0.75, 1.85, 0], move: [8.4, 9.4], shake: (t) => during(t, 10.6, 11, 0.1) * 0.05 },
      { at: 11.15, from: [FAR + 0.8, 2.1, 8.6, FAR + 0.5, 1.75, 0], to: [FAR + 0.95, 2.1, 7.7, FAR + 0.7, 1.75, 0], ease: lin },
      { at: 14.0, from: [FAR + 2.2, 2.6, 11, FAR + 2.4, 2.0, 0, 28], to: [FAR + 6, 8.5, 24, FAR + 7, 4.6, -4, 34], move: [14, 17.2] },
    ],
    cues: [[0, { music: 'checkin' }], [2.4, { sound: 'turn', bag: 'briefcase' }], [5.4, { sound: 'bonk' }], [7.95, { sound: 'thump', bag: 'trunk' }], [10.7, { sound: 'pop', bag: 'trunk' }], [12.25, { sound: 'thump', bag: 'trunk' }], [14, { music: 'belts' }]],
    frame(t) {
      const far2 = t >= 11.15, ride = 1.5;
      belt.set(t * ride); b2.set(t * 1.1); far.forEach((f) => (f.cases.position.x = (t * f.v) % 5)); hall.visible = far2; house.visible = belt.node.visible = flaps.node.visible = !far2;
      wig.visible = far2;
      if (!far2) {
        const bx = -3.2 + t * 2.7; brief.set({ x: bx, y: Y, walk: 1, lx: 0.8, shown: bx < IN + 2, rz: -0.05 });
        const lx = -4.9 + t * 2.7; little.set({ x: lx, y: Y, walk: 1, lx: 0.8, shown: lx < IN + 2 });
        // Nervous stops just short, and has to keep walking backwards to stay there.
        const nudge = ramp(t, 6.65, 7.95, lin), nx = keys(t, [[0, -7.4], [3.4, 0.1, lin], [4.7, 0.2], [5.2, 0.62], [5.4, 0.62], [5.62, 0.3], [6.65, 0.35], [7.95, 2.3, lin]]);
        blue.set({ x: nx, y: Y, walk: t < 7.9 ? 1 : 0, cyc: nx / 0.86 - Math.max(0, t - 3.4) * 1.75, lx: 0.9, ly: 0.1, shown: nx < IN + 0.68 });
        blue.wide = 1 + during(t, 3.6, 8, 0.4) * 0.12; blue.rz = -during(t, 4.75, 5.42, 0.25) * 0.14 + during(t, 5.42, 6, 0.1) * 0.12 + nudge * 0.12; blue.y += hop(t, 5.4, 0.25, 0.22);
        if (t > 5.9) { blue.lx = keys(t, [[5.9, 0.9], [6.1, 0, lin], [6.62, 0], [6.75, -0.9]]); blue.ly = keys(t, [[5.9, 0], [6.1, -0.1], [6.62, -0.1], [6.75, 0.4]]); blue.brow = -0.3; }
        // Sleepy rides in fast asleep, plugs the hole, and is pulled through from inside.
        const tug = Math.max(0, wobble(t, 9.7, 1.3, 2)) + Math.max(0, wobble(t, 10.15, 1.3, 2)), tx = t < 10.6 ? Math.min(stuck, stuck - (7.95 - t) * 1.5) + tug * 0.08 : stuck + (t - 10.6) * 14;
        trunk.set({ x: tx, y: Y, shown: tx < IN + 2, sq: (t > 7.9 ? Math.max(-0.1, wobble(t, 7.95, 2.6, 5)) * 0.16 : 0) - tug * 0.09 - during(t, 10.35, 10.7, 0.2) * 0.12, rz: tug * -0.05 });
        trunk.right = keys(t, [[8.55, 1], [8.75, 0.45]]); trunk.left = keys(t, [[8.85, 1], [9.0, 0.45]]);
        trunk.lx = keys(t, [[8.8, 0.7], [9.1, 0.7], [9.25, 0], [9.65, 0], [9.75, 0.8]]); trunk.ly = keys(t, [[8.8, 0.8], [9.1, 0.8], [9.25, -0.15], [9.65, -0.15], [9.75, 0.2]]); trunk.wide = 1 + during(t, 10.3, 11, 0.1) * 0.2; if (t > 10.35) trunk.lids(0);
        if (t > 9 && t < 9.7) trunk.lids(0.5 + during(t, 9.35, 9.55, 0.08) * 0.5);
        const push = passing([brief, little, blue, trunk], IN);
        flaps.hidden = t > 10.72 ? 4 : -1; flaps.set((i, z) => (Math.abs(z) > 0.95 ? 0.25 : 1) * push(i) + (t > 10.7 ? wobble(t, 10.7, 1.7, 1.2) * 0.9 : 0) + Math.sin(t * 2 + i) * 0.02 + (t > 5.15 && t < 5.45 ? during(t, 5.1, 5.45, 0.1) * 0.35 : 0));
        house.position.y = (s.calm ? 0 : 1) * during(t, 10.6, 11, 0.1) * Math.sin(t * 60) * 0.02;
      } else {
        const go = Math.max(0, t - 13.9) * 1.6, dash = (p: typeof blue, t0: number, x: number, extra = {}) => { const k = ramp(t, t0, t0 + 0.75, (q) => 1 - (1 - q) ** 2); p.set({ x: FAR + mix(-3.2, x, k) + go, y: Y, walk: k < 1 || go ? 1 : 0, lx: 0.8, shown: t > t0, ...extra }); return k; };
        dash(brief, 11.15, 3.0); dash(little, 11.3, 1.95); dash(blue, 11.45, -1.2);
        blue.x = FAR + keys(t, [[11.45, -3.2], [12.1, -1.2], [12.25, -1.2], [12.55, -1.75]]) + go; blue.shown = t > 11.45;
        const tk = ramp(t, 11.7, 12.25, lin); trunk.set({ x: FAR + mix(-3.4, 0.35, tk) + go, y: Y + hop(t, 11.7, 0.55, 0.35), shown: t > 11.7, air: tk < 1 ? 1 : 0, kick: 1, walk: go ? 1 : 0, sq: Math.max(-0.08, wobble(t, 12.25, 3, 6)) * 0.45, wide: 1 });
        trunk.lids(keys(t, [[12.3, 0], [12.7, 0.45]])); trunk.lx = keys(t, [[12.7, 0.6], [12.9, 0.1]]); trunk.ly = keys(t, [[12.7, 0], [12.9, 0.95], [13.4, 0.95], [13.55, -0.1]]);
        if (t < 13.9 && t > 12.4) { for (const p of [blue, little, brief]) { p.see(FAR + 0.35, Y + 1.7); p.smile = ramp(t, 13.2, 13.5) * 0.6; } little.turn = brief.turn = 1 - ramp(t, 12.4, 12.6) * 2; little.y += hop(t, 13.3, 0.28, 0.2) + hop(t, 13.6, 0.28, 0.2); }
        C.hold(trunk, wig, 1.15, 0.05, 0.05 - trunk.look.lid, Math.sin(t * 5) * 0.02 + wobble(t, 12.25, 3, 3) * 0.12, true); wig.visible = trunk.shown;
        const push = passing([brief, little, blue, trunk], FAR - 2.55); exit.set((i) => push(i) + Math.sin(t * 2 + i) * 0.02);
      }
    },
  };
};
