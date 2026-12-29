import * as THREE from 'three';
import { at, box, cyl, matte, merge, mesh, paint, pill, ball } from '../../render/geo';
import { aeroplane, fade, ground, hand, person, SKIN } from '../props';
import type { Script } from '../stage';
import { pictureMesh, TAG } from '../tags';
import { c01, during, hop, inn, jumpSquash, keys, lin, mix, out, over, ramp, rnd, smooth, wobble } from '../time';
import { arrivals, blend, BY, LATE, MORNING } from './arrivals';

const FIELD = 200;
/** Morning. Somebody is waiting for nearly everyone. */
export const ending: Script = (s) => {
  const C = s.cast, hall = arrivals(s);
  const blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  const red = C.bag('regular', 'red', { tag: TAG.lighthouse, dark: true }), teal = C.bag('regular', 'teal', { tag: TAG.palm }), yellow = C.bag('regular', 'yellow', { tag: TAG.snow }), orange = C.bag('regular', 'orange', { tag: TAG.dog });
  // The airfield at first light.
  const field = new THREE.Group(); s.add(field, FIELD);
  const disc = new THREE.Mesh(paint(ball(4, 36), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false })); disc.position.set(12, 4.4, -58);
  field.add(fade(-90, -4, 90, 44, -60, [[0, 0xffd9a8], [0.2, 0xffe9c8], [0.45, 0xcfeaf4], [1, 0x8fcdf0]]), disc, ground(-90, 90, -58, 12, 0, 0x7a8a86, matte));
  const gs = [ground(-90, 90, -40, -8, 0.01, 0x8fb07a, matte).geometry]; for (let x = -60; x < 60; x += 6) gs.push(paint(box(3, 0.02, 0.3, 0.004, 1), 0xf7f3ea, at(x, 0.02, 0))); for (let i = 0; i < 14; i++) gs.push(paint(pill(1.4 + rnd(i) * 1.4, 7, 10), 0x86a99a, at(-60 + i * 9, -0.4, -52, 0, 0, Math.PI / 2))); field.add(mesh(merge(gs), matte, false));
  const jet = aeroplane({ trim: 0x2f8198 }); field.add(jet.node); s.burst('puff', 2.35, FIELD - 0.8, 0.2, 2, 22, 0xffffff, 2.4); s.burst('puff', 2.55, FIELD + 0.6, 0.2, 2, 14, 0xffffff, 2);

  // The people who came.
  const suit = person({ trousers: 0x2c3656, shoes: 0x1d1a26, sole: 0x3a2a24, coat: 0x39456e, hem: 2.1 }), walker = person({ trousers: 0x6b5a3a, shoes: 0x9a5a2c, boots: true, coat: 0x2f7d5b, hem: 2.0 }), wellies = person({ trousers: 0x35609f, shoes: 0xf3bb1c, sole: 0xd99a10, boots: true, size: 0.62, coat: 0xf3bb1c, hem: 1.75 }), kid = person({ trousers: 0x3f6fb5, shoes: 0xe5342b, size: 0.62, coat: 0x17ab8e, hem: 2.05 }), other = person({ trousers: 0x5b3a58, shoes: 0x6a3cc9, coat: 0xc9566e, hem: 1.8 });
  const folk = [suit, walker, wellies, kid, other]; folk.forEach((p) => hall.node.add(p.node));
  const sleeve = hand({ sleeve: 0x39456e, skin: SKIN[0], long: 2.9 }), rosy = hand({ sleeve: 0xc9566e, skin: SKIN[3], long: 2.2 }), wool = [true, false].map((left) => hand({ sleeve: 0x2f7d5b, cuff: 0xe9dcc0, skin: SKIN[1], left, size: 1.15 })), small = [true, false].map((left) => hand({ sleeve: 0xf3bb1c, cuff: 0xd99a10, skin: SKIN[2], left, size: 0.68 })), mine = [true, false].map((left) => hand({ sleeve: 0x17ab8e, cuff: 0xf7f3ea, skin: SKIN[4], left, size: 0.68 }));
  [sleeve, rosy, ...wool, ...small, ...mine].forEach((h) => hall.node.add(h.node));
  const board = new THREE.Group(), pic = pictureMesh(TAG.house, 1.02); pic.position.z = 0.03; board.add(mesh(paint(box(1.14, 1.14, 0.05, 0.03), 0xd9b27a)), pic, mesh(paint(cyl(0.03, 0.5, 0.03, 8), 0xb98a4a, at(0, -0.78, 0)))); hall.node.add(board);
  const shoes = folk.map((p) => p.node);
  const place = (p: (typeof folk)[number], x: number, z = -1.45, turn = 0, c = 0, amt = 0) => { p.node.position.set(x, 0, z); p.node.rotation.y = turn; p.step(c, amt); };
  s.burst('tag', 8.45, 0.5, BY + 1.3, 0.5, 9, 0, 0.5); s.burst('tag', 12.55, 0.05, BY + 1.7, 0.5, 9, 0, 0.5); s.burst('tag', 14.35, 0.1, BY + 1.4, 0.5, 14, 0, 0.7); s.burst('tag', 25.75, 0.75, BY + 1.4, 0.6, 18, 0, 0.8); s.burst('puff', 22.95, 1.2, 0.1, -0.9, 8, 0xf3ece0, 0.9);
  const V = 0.55, G = 24.95;
  return {
    length: 31.6, iris: { soft: true },
    shots: [
      { at: 0, from: [FIELD - 5, 2.4, 25, FIELD - 5.5, 4.6, 0], to: [FIELD + 4, 2.2, 23, FIELD + 3.5, 3.4, 0], move: [0.2, 4] },
      { at: 4.2, from: [-0.9, 1.25, 9, -0.8, 1.55, 0], to: [0.35, 1.25, 7.8, 0.4, 1.6, 0], move: [4.4, 7.2] },
      { at: 9.1, from: [0, 1.35, 7.8, 0, 1.62, 0], to: [0, 1.35, 7.4, 0, 1.68, 0], ease: lin },
      { at: 13.1, from: [0.1, 1.2, 7.6, 0.1, 1.45, 0], to: [0.1, 1.25, 7.1, 0.1, 1.55, 0], move: [13.1, 14.8] },
      { at: 16.1, from: [-0.7, 1.3, 8.8, -0.6, 1.55, 0], to: [1.3, 1.3, 8.8, 1.4, 1.55, 0], move: [16.3, 19.2], calm: [0.1, 1.4, 11.5, 0.1, 1.75, 0] },
      { at: 19.6, from: [-1.9, 1.3, 7.6, -1.9, 1.5, 0], to: [-0.55, 1.65, 4.6, -0.6, 1.5, 0], move: [19.8, 21.9], calm: [-1.3, 1.3, 7, -1.3, 1.5, 0] },
      { at: 22.5, from: [0.35, 1.2, 8, 0.6, 1.5, 0], to: [0.35, 1.3, 7.2, 0.45, 1.6, 0], move: [23.2, 25.2] },
      { at: 27.5, from: [0, 1.35, 7.2, 0.1, 1.5, 0], to: [0, 1.9, 10.2, 0.2, 1.6, 0], move: [28, 31.6] },
    ],
    cues: [[0, { music: 'ending' }], [2.4, { sound: 'thump' }], [8.4, { sound: 'home', bag: 'briefcase' }], [12.55, { sound: 'home', bag: 'trunk' }], [14.3, { sound: 'home', bag: 'little' }], [23, { sound: 'land', value: 500 }], [25.75, { sound: 'home' }]],
    frame(t) {
      const outside = t < 4.2; field.visible = outside; hall.node.visible = !outside; for (const p of C.all) p.set({ shown: false });
      if (outside) {
        s.light({ bg: 0xcfeaf4, sun: 0xffe6bc, power: 2.8, from: [5, 7, 8], sky: 0xf2faff, ground: 0xb8c8a0, fill: 1, env: 0.45 });
        const k = t / 2.35; jet.node.position.set(keys(t, [[0, -15], [2.35, 0, lin], [4.4, 9, out]]), t < 2.35 ? mix(5.2, 0, out(c01(k))) : hop(t, 2.42, 0.4, 0.16), 0); jet.node.rotation.z = keys(t, [[0, 0.1], [2.3, 0.1], [3.1, 0]]); return;
      }
      s.light(blend(MORNING, LATE, ramp(t, 17.5, 20.5) * (1 - ramp(t, 22.6, 24) * 0.55)));
      const S = t * V; hall.belt.set(S); [sleeve, rosy, ...wool, ...small, ...mine].forEach((h) => (h.node.visible = false)); board.visible = false; shoes.forEach((n) => (n.visible = false));
      const use = (...ps: typeof folk) => ps.forEach((p) => (p.node.visible = true));

      if (t < 9.1) { // Polished shoes, an open hand. Brisk is not brisk any more.
        use(suit, walker, other, wellies); place(suit, 0.65); place(walker, -1.75); place(other, 2.75); place(wellies, 4.0); if (t < 7) wellies.step(t * 9, 0.7);
        const x = keys(t, [[4.5, -5.4], [6.85, 0.45, lin]]), up = ramp(t, 8.3, 9.05, inn) * 2.7;
        brief.set({ x, y: BY + up, walk: t < 6.85 ? 1 : 0, lx: 0.8, air: up > 0.02 ? 1 : 0, kick: up > 0.02 ? 0.5 : 0, sq: wobble(t, 6.85, 3, 7) * 0.14 - Math.min(0.06, up), rz: wobble(t, 6.85, 2, 6) * -0.12 });
        if (t > 6.85) { brief.lx = 0.25; brief.ly = 0.9; brief.turn = 0.3; const bow = during(t, 7.15, 7.8, 0.2); brief.lift = bow * 0.13; brief.tip = bow * 0.24; brief.blush = ramp(t, 7.9, 8.2); brief.smile = ramp(t, 7.9, 8.2) * 0.7; brief.lids(ramp(t, 8.0, 8.3) * 0.3); }
        const reach = ramp(t, 4.6, 5.4, out), hold = ramp(t, 7.75, 8.1); sleeve.node.visible = true; const top = BY + 0.98 + up;
        sleeve.put(mix(1.2, 0.47, hold), mix(mix(3.6, 1.78, reach) + Math.sin(t * 2) * 0.02, top, hold), mix(0.45, 0, hold), mix(-0.9, -0.2, hold), mix(0.24, -0.06, hold), hold > 0.9, mix(0.2, 0, hold));
      } else if (t < 13.1) { // Woolly sleeves. Two pats to wake him.
        use(walker, other); place(walker, 0); place(other, -2.5);
        const pat = hop(t, 10.75, 0.22, 0.2) + hop(t, 11.05, 0.22, 0.2), up = hop(t, 11.95, 0.36, 0.13) + ramp(t, 12.45, 13.1, inn) * 2.8, x = Math.min(0, -1.5 + (t - 9.1) * V * 1.75);
        trunk.set({ x, y: BY + up, air: up > 0.02 ? 1 : 0, kick: up > 0.4 ? 0.4 : 0, sq: wobble(t, 11.25, 3, 6) * 0.05 + wobble(t, 12.31, 3, 7) * 0.16 + during(t, 12.35, 12.6, 0.1) * -0.07 }); trunk.lids(keys(t, [[11.25, 1], [11.45, 0.5], [11.75, 0.5], [11.9, 0.22]])); trunk.lx = 0; trunk.ly = keys(t, [[11.5, 0], [11.75, 0.95]]); trunk.smile = ramp(t, 11.7, 12) * 0.75; trunk.blush = ramp(t, 11.8, 12.1);
        const near = ramp(t, 10.0, 10.6, out); wool.forEach((h, i) => { const d = i ? 1 : -1, hug = ramp(t, 11.5, 11.85); h.node.visible = true; h.put(x + d * mix(0.62, 0.56, hug), mix(3.9, BY + 1.62 + (i ? 0 : pat), near) - hug * 0.62 + up, mix(0.15, 0.47, hug), -0.5 - hug * 0.12, -d * 0.1); });
      } else if (t < 16.1) { // Yellow boots that cannot keep still.
        use(wellies, other); const bounce = t < 14.2 ? Math.abs(Math.sin((t - 13.1) * 8)) * 0.16 : 0, spin = ramp(t, 14.5, 15.9, smooth) * Math.PI * 2; place(wellies, 0.1, -1.0, 0, 0, 0); wellies.node.position.y = bounce + Math.abs(Math.sin(spin * 1.5)) * 0.1; place(other, -2.6);
        const run = ramp(t, 13.1, 13.75, lin), j = c01((t - 13.8) / 0.4), held = j >= 1, lift = ramp(t, 14.2, 14.7, over) * 0.35;
        little.set({ x: mix(-2.8, -0.45, run) + j * 0.55, y: BY + hop(t, 13.8, 0.4, 0.55) + j * 0.3 + lift, z: j * -0.12, walk: run < 1 ? 1 : 0, lx: 0.8, ly: 0.5, air: j > 0 ? 1 : 0, kick: held ? 0.8 : 1, wide: 1.1, smile: 0.7, sq: held ? wobble(t, 14.2, 3, 5) * 0.2 - 0.06 : jumpSquash(t, 13.8, 0.4), rz: held ? Math.sin(spin) * 0.35 : 0 }); if (held) { little.lids(0.25 + ramp(t, 14.4, 14.7) * 0.75); little.blush = 1; }
        const near = ramp(t, 13.1, 13.6, out); small.forEach((h, i) => { const d = i ? 1 : -1, g = ramp(j, 0.6, 1); h.node.visible = true; h.put(0.1 + d * mix(0.5, 0.25, g) + (held ? Math.sin(spin) * 0.06 : 0), mix(mix(3, BY + 1.15, near) + bounce, BY + 0.5 + lift, g), mix(0.3, 0.14, g), -0.62, -d * mix(0.35, 0.2, g)); });
      } else if (t < 19.6) { // Round he goes. Every pair of shoes is somebody else's.
        const a = t - 16.1, x = -4.75 + a * 1.95; use(suit, walker, other); suit.node.rotation.y = 0;
        const off = (p: typeof suit, x0: number, t0: number) => { const d = Math.max(0, t - t0) * 1.9, turn = ramp(t, t0 - 0.25, t0 + 0.05); place(p, x0 + d, -1.55, turn * Math.PI / 2, d * 2.4, d > 0 ? 1 : 0); return x0 + d; };
        const ox = off(other, -1.7, 17.3); off(walker, 0.3, 17.75); off(suit, 2.2, 18.2);
        blue.set({ x, y: BY, walk: 0, lx: 0.9 }); const beat = [[-1.7, 16.9], [0.3, 17.8], [2.2, 18.7]].findIndex(([, q]) => t < q + 0.25), aim = [-1.7, 0.3, 2.2, 6][beat < 0 ? 3 : beat]; blue.see(Math.max(aim, x - 0.6), 3.3, 1); blue.wide = 1.1; blue.y += t < 18.6 ? hop(t, 16.8, 0.25, 0.14) + hop(t, 17.7, 0.25, 0.12) : 0; blue.smile = 0.5 * (1 - ramp(t, 17.6, 18.6)); blue.lids(ramp(t, 18, 19) * 0.3);
        orange.set({ x: ox + 0.5, y: 0.98 + Math.abs(Math.sin(t * 5)) * 0.04, z: -0.8, s: 0.9, air: 1, kick: 0.4, rz: Math.sin(t * 5) * 0.06, turn: 0.2, lx: -0.3, ly: 0.9, smile: 0.7, blush: 1 }); rosy.node.visible = true; rosy.put(ox + 0.5, 1.86 + Math.abs(Math.sin(t * 5)) * 0.04, -0.8, -0.2, 0.2, true);
      } else if (t < 27.5) {
        // Round again, and the hall is empty. He reads his tag, in case it has changed.
        const x = t < 22.5 ? keys(t, [[19.6, -4.9], [21.9, -0.75, lin], [22.5, -0.72]]) : keys(t, [[22.5, -0.72], [23, -0.7], [G, -0.7], [G + 0.55, 0.42, lin]]);
        const up = ramp(t, 26.7, 27.45, inn) * 2.7, hug = ramp(t, 25.5, 25.8), sad = during(t, 19.9, 22.85, 0.6);
        blue.set({ x, y: BY + up, walk: t > G && t < G + 0.55 ? 1 : 0, lx: 0.5, turn: 0.4 });
        blue.lids(sad * 0.42); blue.brow = -sad * 0.35; blue.sq = sad * 0.07; blue.rx = sad * 0.09; blue.lx = keys(t, [[20, 0.4], [20.7, 0], [21.1, -0.7]]); blue.ly = keys(t, [[20, 0.1], [20.7, -0.5], [21.1, -0.95]]); blue.tag = wobble(t, 21.3, 0.9, 0.9) * 0.3;
        use(kid); const kx = keys(t, [[22.45, 6.2], [23.05, 1.25, lin], [23.35, 0.95, out]]); place(kid, kx, -1.15, t < 23.1 ? -Math.PI / 2 : -Math.PI / 2 * (1 - ramp(t, 23.05, 23.3)), t * 22, t < 23.1 ? 1.6 : 0); kid.node.rotation.z = during(t, 22.95, 23.35, 0.12) * 0.16; kid.node.position.y = t > 23.6 && t < 25.5 ? Math.abs(Math.sin((t - 23.6) * 5)) * 0.07 : 0;
        const rise = ramp(t, 23.45, 23.85, over), away = ramp(t, 25.05, 25.45, inn), bx = 0.95, byy = mix(3.9, 2.0, rise) + away * 2.2; board.visible = rise > 0 && away < 1; board.position.set(bx, byy, 0.12); board.rotation.set(0, -0.12, 0.05 + Math.sin(t * 7) * 0.02);
        if (t > 22.5) { // Tag. Sign. Tag. Sign.
          blue.lx = keys(t, [[22.6, -0.7], [22.85, 0.8], [24.0, 0.8], [24.1, -0.7], [24.4, -0.7], [24.5, 0.85]]); blue.ly = keys(t, [[22.6, -0.9], [22.85, -0.2], [23.5, -0.1], [23.8, 0.55], [24.0, 0.55], [24.1, -0.95], [24.4, -0.95], [24.5, 0.55]]); blue.wide = 1 + ramp(t, 23.7, 23.9) * 0.1 + ramp(t, 24.5, 24.7) * 0.14 - hug * 0.24; blue.y += hop(t, 24.62, 0.26, 0.24); blue.sq += jumpSquash(t, 24.62, 0.26); blue.smile = ramp(t, 24.6, 24.8) * 0.65; blue.blink = t < 23.7;
          if (hug) { blue.lids(hug); blue.blush = hug; blue.turn = 0; blue.sq = -0.07 * hug + Math.sin(t * 7) * 0.015; blue.rz = Math.sin(t * 4) * 0.05 * hug; if (up) { blue.air = 1; blue.kick = 0.7; } }
          mine.forEach((h, i) => { const d = i ? 1 : -1; h.node.visible = rise > 0; if (hug < 0.02) h.put(bx + d * 0.55, byy - 0.1, 0.2, -0.35, d * 0.1, true); else h.put(blue.x + d * mix(0.7, 0.45, hug), mix(3, BY + 0.62, hug) + up, 0.34, -0.55, -d * 0.12); });
        }
      } else { // Three still going round. Any minute now.
        const a = (t - 27.5) * V * 0.8, scoot = ramp(t, 29.35, 29.75), hope = during(t, 28.0, 29.2, 0.12);
        red.set({ x: -1.55 + a + scoot * 0.42, y: BY, turn: 0.3 }); teal.set({ x: -0.25 + a, y: BY, turn: 0.2 }); yellow.set({ x: 1.15 + a - ramp(t, 29.7, 30.1) * 0.36, y: BY, turn: 0 }); red.walk = during(t, 29.35, 29.75, 0.1); yellow.walk = during(t, 29.7, 30.1, 0.1);
        for (const [i, p] of [red, teal, yellow].entries()) { p.lx = mix(0, 0.95, hope); p.ly = mix(-0.25, 0.25, hope); p.wide = 1 + hope * 0.12; p.y += hop(t, 28.05 + i * 0.07, 0.24, 0.15); p.lids(during(t, 29.2, 29.9, 0.25) * 0.4); p.brow = during(t, 29.2, 30, 0.2) * -0.3; }
        const lean = ramp(t, 30.0, 30.4); red.rz = -lean * 0.11; yellow.rz = lean * 0.11; if (t > 30) { red.see(teal.x, 1.8, lean * 0.8); yellow.see(teal.x, 1.8, lean * 0.8); teal.ly = lean * 0.5; for (const p of [red, teal, yellow]) p.smile = lean * 0.6; }
      }
      hall.flaps([blue, brief], t);
    },
  };
};
