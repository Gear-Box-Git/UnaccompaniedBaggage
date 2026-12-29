import * as THREE from 'three';
import { at, ball, box, cyl, merge, mesh, paint, pill, tube } from '../../render/geo';
import { buildDog } from '../../render/scenery';
import { fade, frame, ground, hand, person, SKIN, wall } from '../props';
import type { Light, Script } from '../stage';
import { pictureMesh, TAG, tagMesh } from '../tags';
import { c01, during, hop, inn, jumpSquash, keys, lin, mix, out, pop, ramp, wobble } from '../time';
import { arrivals, BY, MORNING } from './arrivals';
import { EVENING, HATCH, lostProperty, NIGHT, SHELF } from './lostproperty';

const HOME = 100, LOST = 200, CLICK = 18.9;
const LAMP: Light = { bg: 0x3a2a3c, sun: 0xffd8a0, power: 2.0, from: [4, 7, 7], sky: 0xffe6c8, ground: 0x7a5048, fill: 0.75, env: 0.3 };
/** Every single one. Then the lights go off, and it is very nearly quiet. */
export const goldending: Script = (s) => {
  const C = s.cast, hall = arrivals(s);
  const red = C.bag('regular', 'red', { tag: TAG.lighthouse, dark: true }), teal = C.bag('regular', 'teal', { tag: TAG.palm }), yellow = C.bag('regular', 'yellow', { tag: TAG.snow }), blue = C.bag('regular', 'blue');
  const runners = [{ p: red, x: -1.5, who: person({ trousers: 0x5b3a58, shoes: 0x17ab8e, coat: 0x7d4f9a, hem: 1.9 }), arm: { sleeve: 0x7d4f9a, skin: SKIN[3] }, come: 1.7, grab: 3.0, from: -7 }, { p: teal, x: 0, who: person({ trousers: 0x3a4562, shoes: 0xe5342b, coat: 0xd9622b, hem: 1.8 }), arm: { sleeve: 0xd9622b, skin: SKIN[1] }, come: 2.0, grab: 3.7, from: 7 }, { p: yellow, x: 1.5, who: person({ trousers: 0x7a4b32, shoes: 0x2a2230, coat: 0x1b86d8, hem: 2.0 }), arm: { sleeve: 0x1b86d8, skin: SKIN[0] }, come: 2.3, grab: 4.4, from: 8 }].map((r) => ({ ...r, hands: [true, false].map((left) => hand({ ...r.arm, left, size: 1.05 })) }));
  for (const r of runners) { hall.node.add(r.who.node); r.hands.forEach((h) => hall.node.add(h.node)); s.burst('tag', r.grab, r.x, BY + 1.3, 0.5, 14, 0, 0.75); }

  // A front hall somewhere, with a place on the mat.
  const home = new THREE.Group(); s.add(home, HOME); home.add(wall(-9, 0, 9, 8, -1.2, 0xe9b98a), ground(-9, 9, -1.2, 7, 0, 0xa8643c));
  const coat = (x: number, c: number, k: number) => [paint(cyl(0.24 * k, 1.25 * k, 0.42 * k, 18), c, at(x, 2.62 - 0.7 * k, -0.92, 0, 0, 0, 1, 1, 0.55)), ...[-1, 1].map((d) => paint(pill(0.1 * k, 0.75 * k, 10), c, at(x + d * 0.33 * k, 2.55 - 0.62 * k, -0.86, 0, 0, d * 0.16))), paint(ball(0.2 * k, 14), c, at(x, 2.62, -0.92, 0, 0, 0, 1, 0.5, 0.6))];
  const shoe = (x: number, z: number, c: number, k: number) => [paint(ball(0.3 * k, 16), c, at(x, 0.17 * k, z, 0, 0, 0, 0.8, 0.62, 1.4)), paint(cyl(0.2 * k, 0.24 * k, 0.17 * k, 14), c, at(x, 0.28 * k, z - 0.16 * k)), paint(box(0.44 * k, 0.07 * k, 0.8 * k, 0.03), 0xf7f3ea, at(x, 0.035 * k, z))];
  home.add(mesh(merge([paint(box(18, 0.34, 0.1, 0.03, 1), 0xf7efe0, at(0, 0.17, -1.14)), paint(box(3.6, 0.2, 0.1, 0.03), 0x8a5a3a, at(-0.9, 2.78, -1.1)), ...[-2.2, -1.3, -0.4, 0.5].map((x) => paint(cyl(0.035, 0.26, 0.05, 10), 0xd9a441, at(x, 2.78, -0.98, Math.PI / 2))), ...coat(-2.2, 0x35609f, 1.15), ...coat(-1.15, 0x17ab8e, 0.72), ...shoe(1.05, 0.15, 0xe5342b, 0.6), ...shoe(1.42, 0.2, 0xe5342b, 0.6), ...shoe(-1.45, 0.05, 0x3a2a24, 1), ...shoe(-0.98, 0.08, 0x3a2a24, 1), paint(box(2.0, 0.05, 1.1, 0.02, 1), 0xd9622b, at(0.1, 0.025, 0.25)), paint(box(1.8, 0.052, 0.9, 0.02, 1), 0xf3bb1c, at(0.1, 0.027, 0.25))])));
  home.add(mesh(merge([paint(box(2.3, 4.6, 0.16, 0.05), 0x1f7f8a, at(3.6, 2.3, -1.12)), ...frame(2.9, 2.4, 4.3, 3.9, -1.0, 0xf7efe0, 0.12, 1), ...frame(2.4, 0, 4.8, 4.65, -1.1, 0xf7efe0, 0.18, 0), paint(ball(0.09, 14), 0xd9a441, at(2.72, 2.0, -0.92))])), fade(2.9, 2.4, 4.3, 3.9, -1.02, [[0, 0x3a4a90], [1, 0x1c2660]]));
  const art = pictureMesh(TAG.house, 0.95); art.position.set(1.75, 2.35, -1.1); art.rotation.z = -0.05; home.add(art); const hung = tagMesh(TAG.house); hung.scale.setScalar(0.5); hung.position.set(0.5, 2.72, -0.86); home.add(hung);
  const pat = hand({ sleeve: 0x17ab8e, cuff: 0xf7f3ea, skin: SKIN[4], size: 0.7 }); home.add(pat.node);

  // Lost Property, with nothing in it.
  const before = s.scene.children.length, room = lostProperty(s), away = new THREE.Group(); away.position.x = LOST; for (const o of s.scene.children.slice(before)) away.add(o); s.scene.add(away); room.junk.visible = false;
  away.add(mesh(merge([[-3.35, 0, 1.5], [-1.7, 0, 0.95], [1.1, 0, 1.0], [-3.85, 1, 0.5], [-2.35, 1, 0.95], [1.05, 1, 0.95], [-3.75, 2, 0.95], [-0.7, 2, 0.95]].map(([x, y, w]) => paint(box(w, 0.006, 0.6, 0.002, 1), 0xb98560, at(x, SHELF[y] + 0.003, -0.05)))), undefined, false));
  const dog = buildDog(); away.add(dog.root); const collar = tagMesh(TAG.dog); collar.scale.setScalar(0.42); away.add(collar); room.webs.visible = false;
  const guard = person({ trousers: 0x26304f, shoes: 0x1d1a26, sole: 0x3a3344, coat: 0x2f3d66, hem: 2.35 }), glove = hand({ sleeve: 0x2f3d66, cuff: 0xffd21f, stripes: 0xffd21f, skin: SKIN[2], size: 1.05, long: 1.9 }); away.add(guard.node, glove.node);
  const lead = mesh(paint(tube([[0, 0, 0], [0.35, -0.32, 0.1], [0.75, -0.05, 0.1], [1, 0.5, 0]], 0.022, 24, 6), 0xe5342b)); away.add(lead);
  const sw = mesh(merge([paint(box(0.3, 0.42, 0.06, 0.04), 0xf7f3ea, at(0, 0, 0))])), knob = mesh(paint(box(0.12, 0.2, 0.1, 0.03), 0xd8d3c6)); sw.add(knob); sw.position.set(2.45, 1.75, -1.15); away.add(sw);
  const bulb = new THREE.PointLight(0xffdca0, 0, 16, 1.1); bulb.position.set(0, 6.4, 3.4); away.add(bulb); const glow = new THREE.PointLight(0xffb060, 3, 5, 1.6); glow.position.set(HATCH.x, 1.1, -2.2); away.add(glow);
  // Umbrellas, though.
  const legs = room.umbrellas.map(() => { const g = new THREE.Group(); for (const d of [-1, 1]) { const l = mesh(merge([paint(pill(0.024, 0.2, 8), 0x1d1a26, at(0, 0.14, 0)), paint(ball(0.075, 12), 0xf6f3ee, at(0.02, 0.035, 0.03, 0, 0, 0, 1.2, 0.6, 1.3))])); l.position.x = d * 0.07; g.add(l); } away.add(g); return g; });
  const open = C.item('umbrella', 2), wake = [21.6, 23.05, 23.3], jump = [24.3, 24.65, 25.0], land = [0.95, 1.65, 2.35], tint = [0xe23b2e, 0x17ab8e, 0x1b86d8]; s.burst('puff', 26.05, LOST + room.stand.x + 2.35, 0.9, 0.8, 9, 0xc9c4e0); jump.forEach((j, i) => s.burst('puff', j + 0.5, LOST + room.stand.x + land[i], 0.05, 0.9, 5, 0x8d87a4, 0.8));
  s.dustInAir(50, [LOST - 7, 0.3, 0.3, 12, 5, 3]);
  const STAND = LOST + room.stand.x;
  return {
    length: 28.2, iris: { out: [0.56, 0.55] },
    shots: [
      { at: 0, from: [0, 1.3, 7.6, 0, 1.5, 0], to: [0, 1.3, 9.2, 0, 1.7, 0], move: [1.2, 2.6] },
      { at: 5.3, from: [0.6, 1.3, 8.6, 0.6, 1.4, 0], to: [1.3, 1.4, 7.6, 1.5, 1.35, 0], move: [5.3, 7.6] },
      { at: 7.7, from: [HOME + 0.5, 2.0, 9.4, HOME + 0.45, 1.85, 0], to: [HOME + 0.2, 1.5, 6.2, HOME + 0.2, 1.15, 0], move: [8, 11.8] },
      { at: 13, from: [LOST - 0.2, 3.1, 14.8, LOST - 0.4, 2.7, 0], to: [LOST + 1.2, 2.6, 11.4, LOST + 1.3, 2.05, 0], move: [15.4, 18] },
      { at: 19.9, from: [LOST - 1, 3.1, 14.6, LOST - 1.2, 2.7, 0], to: [LOST - 1.6, 3.0, 13.8, LOST - 1.8, 2.6, 0], ease: lin },
      { at: 21.1, from: [STAND + 0.35, 1.5, 5.4, STAND + 0.25, 1.1, 0], to: [STAND + 1.15, 1.6, 6.4, STAND + 1.05, 0.95, 0], move: [23.9, 25.2] },
    ],
    cues: [[0, { music: 'goldending' }], ...runners.map((r): [number, { sound: 'home' }] => [r.grab, { sound: 'home' }]), [CLICK, { sound: 'doorshut' }], [21.6, { sound: 'turn' }], ...jump.map((j): [number, { sound: 'open' }] => [j, { sound: 'open' }]), [26, { sound: 'open' }], [26.6, { music: 'intro' }]],
    frame(t) {
      const A = t < 7.7, B = t >= 7.7 && t < 13; hall.node.visible = A; home.visible = B; away.visible = !A && !B; for (const p of C.all) p.set({ shown: false }); open.visible = false;
      if (A) {
        s.light(MORNING); hall.belt.set(keys(t, [[0, 0], [5.6, 2.6, lin], [7.4, 3.0, out]]));
        for (const [i, r] of runners.entries()) {
          const { p, x } = r, up = ramp(t, r.grab, r.grab + 0.75, inn) * 2.9, ear = ramp(t, 1.0 + i * 0.12, 1.15 + i * 0.12);
          p.set({ x, y: BY + up + hop(t, 1.05 + i * 0.12, 0.25, 0.16), shown: up < 2.8, turn: 0, ly: mix(-0.7, 0.35, ear), lx: mix(0, i === 0 ? -0.95 : 0.95, ear), wide: 1 + ear * 0.12, air: up ? 1 : 0, kick: up ? 0.8 : 0, sq: up ? -0.05 : 0 }); p.lids((1 - ear) * 0.45); p.brow = (1 - ear) * -0.3;
          const near = ramp(t, r.grab - 0.75, r.grab - 0.25, out); if (near > 0.1) { p.lx = 0; p.ly = 0.9; p.smile = near * 0.7; p.blush = ramp(t, r.grab - 0.3, r.grab); if (t > r.grab - 0.1) p.lids(0.9); }
          const end = r.come + 0.95, k = ramp(t, r.come, end, lin), go = Math.max(0, t - r.grab - 0.9) * 2.4, d = Math.sign(-r.from), wx = mix(r.from, x, k) - d * go; r.who.node.position.set(wx, 0, -1.4); r.who.node.rotation.y = k < 1 ? d * Math.PI / 2 : go ? -d * Math.PI / 2 : 0; r.who.step(wx * 2.4, k < 1 || go ? 1.4 : 0); r.who.node.visible = t > r.come;
          r.hands.forEach((h, j) => { const q = j ? 1 : -1; h.node.visible = near > 0 && up < 2.8; h.put(x + q * mix(0.8, 0.47, near), mix(3.9, BY + 0.62, near) + up, 0.36, -0.55, -q * 0.12); });
        }
        hall.flaps([], t); return;
      }
      if (B) {
        const calm = ramp(t, 11.2, 12.6); s.light({ ...LAMP, power: 2 - calm * 0.9, fill: 0.75 - calm * 0.3 });
        const soft = during(t, 9.5, 11.2, 0.3), stroke = Math.sin(Math.max(0, t - 9.7) * 5) * during(t, 9.7, 11, 0.2);
        blue.set({ x: HOME + 0.1, y: 0.05, z: 0.25, turn: 0, legs: 1 - ramp(t, 11.2, 11.6), sq: soft * 0.05 + wobble(t, 11.55, 2.5, 6) * 0.1 }); blue.lx = keys(t, [[8.1, -0.8], [8.6, -0.8], [8.9, 0.8], [9.3, 0.8], [9.6, 0]]); blue.ly = keys(t, [[8.1, 0.5], [9.3, 0.4], [9.6, 0.9]]); blue.smile = 0.55; blue.blush = ramp(t, 9.8, 10.2); blue.lids(soft * 0.55); if (t > 11.1) blue.lids(ramp(t, 11.3, 11.9)); blue.rz = stroke * 0.05;
        pat.node.visible = soft > 0; pat.put(0.12 + stroke * 0.16, mix(3.6, 1.12, soft), 0.42, -0.45, 0.12 + stroke * 0.1); return;
      }
      const dark = t >= CLICK; s.light(dark ? NIGHT : EVENING); bulb.intensity = dark ? 0 : 34; room.beam.visible = dark; room.flaps.set((i) => Math.sin(t * 1.6 + i) * 0.02); glow.intensity = dark ? 2 : 1;
      // The guard, the dog, and a very good evening.
      const walk = ramp(t, 15.5, 17.3, lin), gone = Math.max(0, t - CLICK - 0.25) * 2.2, gx = mix(1.7, 3.1, walk) + gone, dx = mix(0.35, 4.35, ramp(t, 15.4, 17.4, lin)) + gone, moving = t > 15.4 && t < 17.4 || gone > 0, patting = during(t, 13.5, 15.2, 0.3);
      dog.update(dx, 0, 1, moving ? 'run' : 'back', t, moving ? t * 34 : 0, 1); dog.root.position.z = 1.15; guard.node.position.set(gx, 0, 0.75); guard.node.rotation.y = moving ? Math.PI / 2 : -0.25; guard.step(gx * 2.3, moving && (t < 17.3 || gone) ? 1 : 0); dog.root.visible = guard.node.visible = gone < 7;
      collar.position.set(dx + 0.62, 0.62 + (moving ? Math.abs(Math.sin(t * 14)) * 0.05 : 0), 1.42); collar.rotation.z = Math.sin(t * (moving ? 14 : 3)) * 0.2; collar.visible = dog.root.visible;
      const reach = ramp(t, 17.7, 18.5), back = ramp(t, CLICK + 0.1, CLICK + 0.5), rub = Math.sin(t * 9) * 0.1 * patting; knob.rotation.x = dark ? 0.35 : -0.35; glove.node.visible = gone < 5;
      if (t < 17.3) glove.put(mix(gx - 0.1, dx + 0.5 + rub, patting), mix(1.9, 1.32, patting), 1.25, -0.1, mix(0, -0.45, patting)); else glove.put(mix(gx - 0.1, 2.5, reach * (1 - back)) + gone * back, mix(1.9, 1.8, reach) + (t > CLICK - 0.12 && t < CLICK + 0.1 ? -0.08 : 0), mix(1.25, -0.9, reach * (1 - back)), mix(-0.1, -0.35, reach), mix(0, -0.55, reach * (1 - back)));
      lead.visible = t > 15.3 && gone < 5; lead.position.set(dx + 0.45, 0.72, 1.2); lead.scale.set(gx - dx - 0.35, 1.5, 1);
      // One eye. Two. Six.
      room.umbrellas.forEach((u, i) => {
        const j = c01((t - jump[i]) / 0.5), x0 = room.stand.x + (i - 1) * 0.25, on = t > jump[i], hopping = on && j >= 1, flung = i === 2 && t > 26, x = mix(x0, room.stand.x + land[i], j), dy = flung ? 0.12 + Math.sin(t * 9) * 0.04 : 0;
        const legUp = ramp(t, jump[i], jump[i] + 0.3), sq = on ? jumpSquash(t, jump[i], 0.5) : 0, y = mix(0.2, 0.16, j) + hop(t, jump[i], 0.5, 0.9) + dy + (t > 26 && !flung ? hop(t, 26.05, 0.26, 0.2) : 0), lean = -(i - 1) * 0.14 * (1 - j) + (hopping ? wobble(t, jump[i] + 0.5, 2, 4) * 0.12 : 0) - (t > 26 && i < 2 ? ramp(t, 26, 26.15, out) * -0.14 : 0);
        u.position.set(x, y, mix(room.stand.z + (i % 2 ? -0.1 : 0.08), 0.9, j)); u.rotation.z = lean; u.scale.set(1 + sq * 0.4, 1 - sq, 1 + sq * 0.4); u.visible = !flung; legs[i].visible = on; legs[i].position.set(x, y - 0.17, u.position.z); legs[i].scale.y = legUp;
        if (flung) { open.visible = true; const k = pop(t, 26, 3, 8); open.position.set(STAND + land[2], y - 0.02, 0.9); open.rotation.z = Math.sin(t * 7) * 0.06; open.scale.set(1.0 * k, 0.95, 1.0 * k); }
        if (t < wake[i]) return;
        const shut = 1 - pop(t, wake[i], 2.2, 9) + (t > 23.6 + i * 0.3 && t < 23.75 + i * 0.3 ? 1 : 0), all = t > 23.4, fr = t > 26 ? 1 : 0; const lx = all ? (fr ? (i === 2 ? 0 : 0.95) : [0.8, keys(t, [[23.7, -0.9], [23.95, 0.9]]), -0.9][i]) : keys(t, [[21.9, 0], [22.05, -0.95], [22.45, -0.95], [22.6, 0.95], [23.0, 0.95]]);
        const m = new THREE.Matrix4().makeTranslation(LOST + x + (flung ? 0 : -Math.sin(lean) * 0.8), y + (flung ? 0.62 : 0.86) * (1 - sq), u.position.z + 0.15); C.eyes(m, 0.095 * (1 + fr * 0.25), lx, i === 2 && fr ? 0.95 : 0.1, c01(shut), tint[i]);
      });
    },
  };
};
