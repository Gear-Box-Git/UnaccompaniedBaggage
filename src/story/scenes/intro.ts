import type { Puppet } from '../cast';
import { aeroplane, pushed } from '../props';
import type { Cue, Script } from '../stage';
import { TAG } from '../tags';
import { c01, during, hop, inn, jumpSquash, keys, lin, mix, out, pop, ramp, smooth, wobble } from '../time';
import { HATCH, lostProperty, NIGHT, SHELF } from './lostproperty';
import * as THREE from 'three';

/** Night. A plane goes over, and one bag remembers where he was going. */
export const intro: Script = (s) => {
  s.light(NIGHT); const room = lostProperty(s), C = s.cast;
  const blue = C.bag('regular', 'blue', { tag: TAG.house }), little = C.bag('little', 'pink', { tag: TAG.boat, dark: true }), trunk = C.bag('trunk', 'purple', { tag: TAG.mountain }), brief = C.bag('briefcase', 'cream', { tag: TAG.wheel, dark: true });
  const teal = C.bag('regular', 'teal', { tag: TAG.palm }), orange = C.bag('regular', 'orange', { tag: TAG.snow, dark: true }), yellow = C.bag('regular', 'yellow', { tag: TAG.lighthouse }), red = C.bag('regular', 'red', { tag: TAG.wheel, dark: true });
  const lamp = s.add(new THREE.PointLight(0xffe6b8, 0, 14, 1.2), 4, 5, 3), warm = s.add(new THREE.PointLight(0xffb060, 5, 5, 1.6), HATCH.x, 1.1, -2.2);
  const jet = aeroplane({ lit: true, gear: false, trim: 0x2f8198 }); jet.node.scale.setScalar(0.25); s.add(jet.node);
  s.dustInAir(70, [-5, 0.3, 0.3, 11, 5.5, 3]);

  // x, shelf, when his eyes open, when his legs pop, when he jumps, when he sets off for the hatch.
  const FL = 0.95, crew: { p: Puppet; x: number; y: number; eyes: number; legs: number; jump: number; go: number; land: number; v: number }[] = [
    { p: blue, x: 1.05, y: SHELF[1], eyes: 9.1, legs: 15.75, jump: 22.2, go: 23.7, land: 2.0, v: 1.5 },
    { p: brief, x: 1.1, y: SHELF[0], eyes: 19.0, legs: 19.35, jump: 22.7, go: 23.35, land: 1.2, v: 2.5 },
    { p: little, x: -3.85, y: SHELF[1], eyes: 18.7, legs: 19.65, jump: 22.75, go: 23.4, land: -0.1, v: 1.9 },
    { p: teal, x: -2.35, y: SHELF[1], eyes: 19.2, legs: 19.95, jump: 22.95, go: 23.6, land: -0.9, v: 1.7 },
    { p: red, x: -1.7, y: SHELF[0], eyes: 19.4, legs: 20.25, jump: 23.1, go: 23.75, land: -1.5, v: 1.7 },
    { p: orange, x: -3.75, y: SHELF[2], eyes: 19.6, legs: 20.55, jump: 23.2, go: 23.9, land: -2.5, v: 1.75 },
    { p: yellow, x: -0.7, y: SHELF[2], eyes: 19.8, legs: 20.85, jump: 23.35, go: 24.1, land: -3.3, v: 1.75 },
    { p: trunk, x: -3.35, y: SHELF[0], eyes: 21.1, legs: 21.75, jump: 23.6, go: 24.5, land: -3.4, v: 1.62 },
  ];
  for (const c of crew) { s.burst('puff', c.legs, c.x, c.y + 0.9, 0.1, 9, 0xa9a3ba, 1.1); s.burst('puff', c.jump + 0.55, c.land, 0.08, FL, 7, 0x8d87a4); }
  for (const t of [17.55, 18.05]) s.burst('puff', t + 0.3, 1.05, SHELF[1] + 0.05, 0.2, 7, 0xa9a3ba);
  for (let i = 0; i < 7; i++) s.burst('puff', 18.4 + i * 0.03, -4 + i * 0.95, SHELF[1 + (i % 2)] - 0.15, 0.3, 5, 0x9a93a8, 0.9);

  /** Seconds after setting off when each one reaches the flaps, for the strips. */
  const way = (c: (typeof crew)[number], t: number) => {
    const long = (HATCH.x - c.land) / c.v, a = c01((t - c.go) / long), k = Math.max(0, t - c.go - long + 0.25);
    return { x: mix(c.land, HATCH.x, a), z: FL - k * c.v * 0.95, turned: ramp(k, 0, 0.45), gone: k * c.v, walked: Math.max(0, t - c.go) * c.v };
  };
  return {
    length: 30.4, iris: { out: [0.52, 0.72] },
    shots: [
      { at: 0, from: [0.6, 3.6, 17.2, 0.1, 3.05, 0], to: [0.1, 3.3, 14.8, -0.1, 2.95, 0], ease: lin },
      { at: 4.2, from: [-4.3, 2.75, 5.4, -3.5, 2.6, 0], to: [1.0, 2.75, 4.9, 1.05, 2.68, 0], move: [4.4, 8.1] },
      { at: 10.3, from: [2.5, 3.3, 10.6, 2.95, 3.5, 0], to: [2.7, 3.35, 10.2, 3.1, 3.55, 0], ease: lin },
      { at: 13.5, from: [1.0, 2.72, 4.5, 1.05, 2.62, 0], to: [1.0, 2.85, 5.9, 1.05, 2.82, 0], move: [15.3, 15.9], ease: out },
      { at: 18.35, from: [0, 3.2, 15.2, -0.6, 2.75, 0], to: [-0.2, 3.1, 14.4, -0.4, 2.7, 0], ease: lin, shake: (t) => during(t, 17.9, 18.8, 0.3) * 0.03 },
      { at: 24.0, from: [2.4, 2.1, 10.2, 2.7, 1.45, 0], to: [3.3, 1.7, 8.6, 3.75, 1.2, 0], move: [24, 29] },
    ],
    cues: [[0, { music: 'intro' }], [9.1, { sound: 'turn' }], [15.75, { sound: 'open' }], [17.85, { sound: 'land', value: 700 }], [18.35, { sound: 'land', value: 900 }], ...crew.slice(1).map((c): Cue => [c.legs, { sound: 'open', bag: c.p.kind }]), ...crew.map((c): Cue => [c.jump + 0.55, { sound: c.p === trunk ? 'thump' : 'land', value: 700, bag: c.p.kind }]), [28.4, { music: 'checkin' }]],
    frame(t) {
      // The plane: light sweeps the shelves first, then it crosses the window.
      const fly = (t - 10.3) / 3.1; jet.node.visible = fly > -0.2 && fly < 1.25; jet.node.position.set(mix(1.2, 8.2, fly), 4.1 + fly * 1.0, -9.5); jet.node.rotation.set(0, -0.12, 0.07);
      lamp.position.set(keys(t, [[8.5, 6], [10.4, -5, lin], [10.41, 6.2], [13.2, -4, lin]]), 4.6, 3.2); lamp.intensity = during(t, 8.5, 10.4, 0.6) * 26 + during(t, 10.4, 13.2, 0.8) * 13;
      const rumble = (during(t, 8.5, 13, 1.2) + during(t, 18.0, 18.7, 0.2) * 1.6) * (s.calm ? 0 : 1); room.junk.position.y = Math.abs(Math.sin(t * 37)) * 0.012 * rumble; room.sign.rotation.z = Math.sin(t * 6) * 0.012 * rumble;

      for (const c of crew) {
        const { p } = c, awake = t >= c.eyes, up = pop(t, c.legs, 2.6, 7), shelfZ = p === trunk ? -0.25 : -0.12;
        if (t < c.jump + 0.55) {
          const j = c01((t - c.jump) / 0.55), side = c.land > c.x ? 1 : -1;
          p.set({ x: mix(c.x, c.land, j), y: mix(c.y, 0, inn(j)) + (t > c.jump ? hop(t, c.jump, 0.55, 0.45) : 0), z: mix(shelfZ, FL, smooth(j)), legs: up, turn: ramp(t, c.jump - 0.4, c.jump - 0.1) * side || 0, air: j > 0 && j < 1 ? 1 : 0, kick: j > 0 ? 1 : 0, dust: 1 - ramp(t, c.legs - 0.02, c.legs + 0.12), blink: awake && t > c.eyes + 0.4 });
          p.sq = during(t, c.legs - 0.3, c.legs + 0.02, 0.14) * 0.22 + wobble(t, c.legs + 0.05, 3, 6) * 0.16 + during(t, c.jump - 0.25, c.jump + 0.05, 0.12) * 0.2;
          p.lids(awake ? 1 - pop(t, c.eyes, 2, 9) * 0.98 : 1);
          if (p !== blue && awake) { p.see(1.05, 2.9); if (t > 21.4 && t < 22.1) p.see(-3.35, 1); }
        } else {
          const w = way(c, t), going = t > c.go ? 1 : 0;
          p.set({ x: w.x, z: w.z, turn: 1 - w.turned, ry: w.turned * 2.75, walk: going, cyc: w.walked / (p === trunk ? 1 : p === little ? 0.5 : 0.86), lx: 0.8, sq: Math.max(-0.08, wobble(t, c.jump + 0.55, 3.2, 8)) * 0.5, shown: w.gone < 2.6 });
        }
      }
      // Blue. Asleep, startled, homesick, decided.
      if (t < 22) {
        const k = blue;
        k.right = keys(t, [[9.05, 1], [9.25, 0.35, out], [9.6, 0.35], [9.75, 0]]); k.left = keys(t, [[9.75, 1], [9.95, 0]]); k.blink = t > 10.3;
        k.wide = 1 + pop(t, 9.95, 2, 5) * 0.12 - ramp(t, 11, 11.5) * 0.12 + during(t, 15.8, 17.3, 0.2) * 0.14;
        k.lx = keys(t, [[9.3, 0], [9.45, 0.9], [9.75, 0.9], [9.9, -0.7], [10.3, -0.7]]); k.ly = 0;
        if (t > 10.3) k.see(jet.node.position.x * 0.75 + 0.6, 4.2);
        if (t > 13.5) { k.lx = keys(t, [[13.5, 0.7], [13.75, 0.7], [13.95, -0.75], [15, -0.75], [15.2, 0.8]]); k.ly = keys(t, [[13.5, 0.6], [13.75, 0.6], [13.95, -0.95], [15, -0.95], [15.2, 0.6]]); k.tag = wobble(t, 14.05, 1.2, 1.4) * 0.35; k.lids(during(t, 14.1, 15, 0.3) * 0.4); k.brow = during(t, 14.1, 15.1, 0.3) * -0.3; }
        // New legs. He had no idea.
        if (t > 15.75) { const look = during(t, 16.15, 17.25, 0.15); k.lx = mix(0.5, Math.sin((t - 16.2) * 5.5) * 0.6, look); k.ly = mix(0.4, -1, look); k.tap = during(t, 16.5, 16.62, 0.05) + during(t, 16.78, 16.9, 0.05); k.rz = wobble(t, 15.8, 1.6, 2.6) * 0.16; }
        for (const j of [17.55, 18.05]) { k.y += hop(t, j, 0.3, 0.26); k.sq += jumpSquash(t, j, 0.3, 0.9); }
        if (t > 17.3) { k.smile = ramp(t, 17.3, 17.5) * 0.5; k.see(-3, 2.5); if (t > 21.8) k.see(3, 0.5); }
      }
      // Sleepy opens one eye, thinks better of it, and gives in.
      if (t < trunk0(crew)) { trunk.right = keys(t, [[21.05, 1], [21.3, 0.5], [21.6, 0.5], [21.7, 0.55]]); trunk.left = keys(t, [[21.5, 1], [21.9, 0.5]]); }
      else trunk.lids(0.5);
      if (t > 24.5) trunk.gape = during(t, 25.6, 27.2, 0.45) * 0.5, trunk.lids(0.5 + during(t, 25.6, 27.2, 0.4) * 0.5);
      blue.rz -= during(t, 24.4, 25.2, 0.2) * 0.06;

      room.flaps.set((i) => { let a = 0; for (const c of crew) { if (t < c.go) continue; const w = way(c, t); if (Math.abs((i - 2.5) * 0.236) > c.p.look.w * 0.62) continue; const v = pushed(FL - w.z + -1.12 - 0.75, 0.75, i, c.p === little ? 0.45 : 1.1); if (Math.abs(v) > Math.abs(a)) a = v; } return a; });
      const open = Math.min(1, crew.reduce((a, c) => a + during(way(c, t).gone, 1.2, 3.2, 0.5), 0)); warm.intensity = 2 + open * 7; (room.spill.material as THREE.MeshBasicMaterial).opacity = 0.12 + open * 0.3;
    },
  };
  function trunk0(c: typeof crew) { return c[7].jump + 0.55; }
};
