import * as THREE from 'three';
import { SUB } from '../../sim/types';
import { surfaceAt } from '../../sim/sim';
import { at, ball, blend, box, cyl, merge, paint, toy, tube } from '../geo';
import { shadowPlane } from '../plane';
import { sheet } from '../water';
import { flat, Kit, movers, PAD, wrap, type Backdrop } from './kit';

type G = THREE.BufferGeometry;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W3 = new THREE.Vector3(), EU = new THREE.Euler();
const set = (x: number, y: number, z: number, rz = 0, sx = 1, sy = sx, sz = sx) => M.compose(V.set(x, y, z), Q.setFromEuler(EU.set(0, 0, rz)), W3.set(sx, sy, sz));

/** Planes taking off beyond the glass, all in one flat colour. */
function traffic(k: Kit, y0: number, y1: number) {
  const n = 2, seed = k.rnd() * 100, i = movers(shadowPlane(blend(k.T.glass, 0xd98a4c, 0.22)), n, flat); k.g.add(i);
  return (now: number) => { for (let j = 0; j < n; j++) { const span = k.W + 50, p = wrap(now * (0.55 + j * 0.25) + seed + j * span * 0.5, span), d = j ? -1 : 1; set(d > 0 ? p - 25 : k.W + 25 - p, y0 + (y1 - y0) * (0.35 + j * 0.3) + p * 0.03, k.back - 1.7, 0.05 * d, 0.16 * d, 0.16, 0.05); i.setMatrixAt(j, M); } i.instanceMatrix.needsUpdate = true; };
}
/** Heights for rows of windows, starting a little above where most bags walk. */
function rowsFrom(y: number, h: number, gap: number, top: number) { const r = []; while (y - h - gap > -1.4) y -= h + gap; for (; y < top; y += h + gap) r.push({ y, h }); return r; }

/** Check-in: tall windows, desks, queues, scales and plants. */
export function checkin(k: Kit): Backdrop {
  const w = k.pick([2.7, 3.1, 3.5]), top = k.deck + 1.25;
  k.floor(); k.wall([...(top > 4.4 ? [{ y: top - 4.4, h: 2.6 }] : []), { y: top, h: 5 }, { y: top + 6.6, h: 5 }], w, 1.05, k.rnd() * 5, { bars: 2, transom: 0.72 }); k.bins();
  const teal = 0x2b8c90, desk = (): G[] => {
    const a = k.pale(teal, 0.45), b = k.pale(0xf0a02a, 0.45), c = 0xf8f3e8;
    return [paint(box(1.5, 0.92, 0.6, 0.1, 2), a, at(0, 0.46, 0)), paint(box(1.66, 0.12, 0.74, 0.05, 2), c, at(0, 0.97, 0)), paint(box(1.3, 0.14, 0.04, 0.02, 1), b, at(0, 0.55, 0.31)),
      paint(box(0.5, 0.38, 0.06, 0.05, 2), k.pale(0x3d4458, 0.45), at(0.36, 1.3, 0)), paint(cyl(0.03, 0.2, 0.03, 6), c, at(0.36, 1.1, 0)),
      // Weighing belt beside it, with its dial.
      paint(box(1.05, 0.36, 0.7, 0.08, 2), k.pale(0x6b7488, 0.5), at(-1.36, 0.18, 0)), paint(box(0.98, 0.05, 0.6, 0.02, 1), k.pale(0x2b2529, 0.45), at(-1.36, 0.38, 0)), paint(cyl(0.035, 0.7, 0.035, 8), c, at(-1.78, 0.7, -0.2)), paint(cyl(0.2, 0.08, 0.2, 18), c, at(-1.78, 1.15, -0.2, Math.PI / 2)), paint(box(0.025, 0.14, 0.02, 0.005, 1), k.pale(0xe5342b, 0.2), at(-1.75, 1.19, -0.15, 0, 0, -0.5))];
  };
  const scale = (): G[] => [paint(box(0.9, 0.16, 0.6, 0.06, 2), k.pale(0x6b7488, 0.45), at(0, 0.08, 0)), paint(cyl(0.05, 1.3, 0.05, 10), k.pale(teal, 0.4), at(-0.3, 0.75, -0.15)), paint(cyl(0.32, 0.12, 0.32, 24), k.pale(teal, 0.4), at(-0.3, 1.55, -0.15, Math.PI / 2)), paint(cyl(0.26, 0.13, 0.26, 24), 0xfdf8ec, at(-0.3, 1.55, -0.145, Math.PI / 2)), paint(box(0.03, 0.2, 0.02, 0.005, 1), k.pale(0xe5342b, 0.2), at(-0.26, 1.62, -0.07, 0, 0, -0.55))];
  k.along(3.4, 0.8, (x, y) => k.put(k.gloss, desk(), x + 0.4, y, k.back + 1.1));
  k.along(2.6, 0.3, (x, y) => k.put(k.gloss, k.barrier(3, 0xe5342b), x, y, k.back + 1.75));
  k.along(1.6, 0.3, (x, y) => (k.rnd() < 0.6 ? k.put(k.gloss, k.plant(1.2), x, y, k.back + 0.7, 1.15) : k.put(k.gloss, scale(), x, y, k.back + 0.8)));
  // Signs hang from the ceiling; lamps between them.
  const y = top + 5.75; for (let x = k.between(-6, -2), i = 0; x < k.W + 8; x += k.between(5.5, 8), i++) i % 3 === 2 ? k.put(k.gloss, [paint(cyl(0.02, 7, 0.02, 6), k.T.frame, at(0, 3.5, 0)), paint(cyl(0.16, 0.3, 0.46, 20), k.pale(0xf0a02a, 0.4), at(0, 0, 0)), paint(ball(0.17, 12), 0xfff6dd, at(0, -0.14, 0))], x, y + 0.2, k.back + 1.3) : k.put(k.gloss, k.panel(k.pick(['bag', 'plane', 'arrow', 'cup']), k.between(2.4, 3.4), k.pale(teal, 0.35), 0xfaf3e2, 7), x, y, k.back + 1.2);
  const fly = traffic(k, top, top + 5);
  return k.done((_S, now, _dt, calm) => fly(calm ? 8 : now));
}

/** Baggage belts: windows, and somebody else's luggage dozing past on belts along the wall. */
export function belts(k: Kit): Backdrop {
  const w = k.pick([3.5, 4, 4.4]), h = 3.6, first = k.deck + 0.95, rows = rowsFrom(first, h, 2.5, k.H + 10);
  k.floor(); k.wall(rows, w, 0.85, k.rnd() * 5); k.bins();
  const lanes: { y: number; v: number }[] = [], beam = k.pale(0xf0a02a, 0.45), lip = k.pale(0xa3aec6, 0.35), dark = k.pale(0x2b2529, 0.42), z = k.back + 0.75;
  for (const r of rows) {
    const y = r.y + r.h + 1.0; if (y < 0 || lanes.length > 2 || k.perches.some((p) => y > p.y - 1.3 && y < p.y + 2.8)) continue;
    const v = k.rnd() < 0.5 ? -0.35 : 0.3; lanes.push({ y, v });
    k.gloss.push(paint(box(k.W + PAD * 2, 0.07, 1.0, 0.02, 1), dark, at(k.W / 2, y, z)), paint(box(k.W + PAD * 2, 0.22, 1.08, 0.04, 1), lip, at(k.W / 2, y - 0.13, z)), paint(box(k.W + PAD * 2, 0.14, 0.96, 0.03, 1), beam, at(k.W / 2, y - 0.3, z)));
    for (let x = -PAD + k.rnd() * 4; x < k.W + PAD; x += 5.2) k.gloss.push(paint(box(0.2, 0.7, 0.9, 0.05, 1), beam, at(x, y - 0.6, z - 0.1, 0, 0, 0)));
    // A chute from a hole in the wall above, now and then.
    if (k.rnd() < 0.8) { const x = k.between(2, k.W - 2), s = v > 0 ? 1 : -1; k.gloss.push(paint(box(1.5, 0.12, 0.9, 0.05, 1), lip, at(x, y + 0.62, z, 0, 0, -s * 0.62)), paint(box(1.5, 0.3, 0.07, 0.03, 1), beam, at(x, y + 0.72, z + 0.45, 0, 0, -s * 0.62)), paint(box(1.05, 1.05, 0.3, 0.1, 2), lip, at(x - s * 0.8, y + 1.3, k.back + 0.1)), paint(box(0.8, 0.8, 0.32, 0.06, 1), dark, at(x - s * 0.8, y + 1.3, k.back + 0.12))); }
  }
  k.along(1.4, 0.13, (x, y) => k.put(k.gloss, k.plant(1.1), x, y, k.back + 0.7, 1.1));
  // Signs and lamps fill the bands that have no belt.
  for (const r of rows) { const y = r.y + r.h + 1.25; if (y < 1 || k.perches.some((p) => y > p.y - 0.8 && y < p.y + 2.2) || lanes.some((l) => Math.abs(l.y - y) < 1.5)) continue; for (let x = k.between(-5, -1); x < k.W + 6; x += k.between(5, 7.5)) k.rnd() < 0.6 ? k.put(k.gloss, k.panel(k.pick(['bag', 'arrow', 'plane']), k.between(2.2, 3), k.pale(0x2a7380, 0.45), 0xf7f2e6, 0.3), x, y, k.back + 0.12) : k.put(k.gloss, [paint(cyl(0.26, 0.24, 0.42, 20), beam, at(0, 0.1, 0.4)), paint(ball(0.24, 14), 0xfff8e6, at(0, -0.02, 0.4)), paint(box(0.12, 0.12, 0.5, 0.03, 1), beam, at(0, 0.2, 0.15))], x, y, k.back); }
  // Sleepy luggage: no legs, eyes shut, washed out.
  const n = lanes.length * 7, bag = (): G => { const W = 0xffffff, ink = 0x7d7480, r = [paint(box(0.94, 0.38, 0.46, 0.1, 2), W, at(0, 0.6, 0)), paint(box(0.94, 0.4, 0.46, 0.1, 2), W, at(0, 0.2, 0)), paint(tube([[-0.14, 0.78, 0], [-0.1, 0.92, 0], [0.1, 0.92, 0], [0.14, 0.78, 0]], 0.03, 12, 6), ink)]; for (const s of [-1, 1]) r.push(paint(box(0.045, 0.78, 0.485, 0.01, 1), ink, at(s * 0.29, 0.4, 0)), paint(tube([[s * 0.12 - 0.08, 0.62, 0.24], [s * 0.12, 0.57, 0.25], [s * 0.12 + 0.08, 0.62, 0.24]], 0.018, 8, 5), ink)); return merge(r); };
  const luggage = n ? movers(bag(), n, toy, true) : null, tones = [0x1b86d8, 0xe5342b, 0x6a3cc9, 0xf0629f, 0x17ab8e, 0xf3bb1c], C = new THREE.Color();
  if (luggage) { for (let i = 0; i < n; i++) luggage.setColorAt(i, C.setHex(k.pale(tones[Math.floor(k.rnd() * 6)], 0.62))); k.g.add(luggage); }
  const fly = traffic(k, first, first + h), span = k.W + PAD * 1.4;
  return k.done((_S, now, _dt, calm) => {
    const t = calm ? 0 : now; fly(calm ? 8 : now); if (!luggage) return;
    lanes.forEach((l, a) => { for (let i = 0; i < 7; i++) { const x = wrap(((i + ((i * 0.37 + a * 0.2) % 0.6)) / 7) * span + t * l.v, span) - PAD * 0.7; luggage.setMatrixAt(a * 7 + i, set(x, l.y + 0.04, z, Math.sin(t * 1.2 + i * 2) * 0.012, 0.8, 0.8 * (1 + Math.sin(t * 1.5 + i) * 0.012), 0.8)); } }); luggage.instanceMatrix.needsUpdate = true;
  });
}

/** Wet floor: pale blue hall, a burst pipe, a yellow sign and water everywhere. */
export function wetfloor(k: Kit): Backdrop {
  const { T, L } = k, h = 3.8, first = k.deck + 0.9, rows = rowsFrom(first, h, 2.9, k.H + 10), pipe = first + h + 1.45, z = k.back + 0.7;
  k.wall(rows, k.pick([3.4, 3.9]), 0.8, k.rnd() * 5); k.bins();
  k.dull.push(paint(new THREE.PlaneGeometry(k.W + PAD * 2, 16), T.floor, at(k.W / 2, k.floorY - 0.02, k.back + 8, -Math.PI / 2)), paint(box(k.W + PAD * 2, 0.4, 0.14, 0.04, 1), T.skirting, at(k.W / 2, k.floorY + 0.2, k.back + 0.07)));
  k.g.userData.sheet = sheet(-PAD, k.W + PAD, k.back + 0.1, 10, k.floorY + 0.03, k.back, 0x7cc6f2, 0x3a93dc);
  // The pipe, with collars and a jet out of the crack over the water.
  const orange = k.pale(0xe8901d, 0.2), dark = k.pale(0xb96a12, 0.25); k.gloss.push(paint(cyl(0.3, k.W + PAD * 2, 0.3, 22), orange, at(k.W / 2, pipe, z, 0, 0, Math.PI / 2)));
  for (let x = -PAD + 2; x < k.W + PAD; x += 6.5) k.gloss.push(paint(cyl(0.38, 0.3, 0.38, 22), dark, at(x, pipe, z, 0, 0, Math.PI / 2)), paint(box(0.12, 0.9, 0.12, 0.02, 1), dark, at(x + 1.2, pipe + 0.6, z - 0.3)));
  const w0 = L.def.water?.[0], jx = w0 ? w0.x + w0.w * k.between(0.35, 0.65) : k.voids[0] ? (k.voids[0].x0 + k.voids[0].x1) / 2 : -2.5;
  const vx = wrap(jx + 7.5, k.W); k.put(k.gloss, [paint(new THREE.TorusGeometry(0.34, 0.06, 8, 24), k.pale(0xe5342b, 0.35)), paint(box(0.62, 0.07, 0.05, 0.02, 1), k.pale(0xe5342b, 0.35)), paint(box(0.07, 0.62, 0.05, 0.02, 1), k.pale(0xe5342b, 0.35)), paint(cyl(0.07, 0.4, 0.07, 10), dark, at(0, 0, -0.2, Math.PI / 2))], vx, pipe, z + 0.5);
  k.along(1.5, 0.34, (x, y) => {
    const r = k.rnd(), Y = k.pale(0xf3d01c, 0.3), grey = k.pale(0x6b7488, 0.45);
    if (r < 0.45) k.put(k.gloss, [paint(box(0.7, 1.05, 0.06, 0.05, 1), Y, at(0, 0.54, 0.12, -0.16)), paint(box(0.7, 1.05, 0.06, 0.05, 1), Y, at(0, 0.54, -0.12, 0.16)), paint(box(0.08, 0.36, 0.03, 0.02, 1), grey, at(0, 0.66, 0.15, -0.16)), paint(ball(0.055, 8), grey, at(0, 0.38, 0.19))], x, y, k.back + 1.3);
    else if (r < 0.75) k.put(k.gloss, [paint(cyl(0.34, 0.5, 0.26, 18), k.pale(0xe5342b, 0.45), at(0, 0.25, 0)), paint(cyl(0.3, 0.02, 0.3, 18), k.pale(0x5fb8f2, 0.2), at(0, 0.48, 0)), paint(cyl(0.028, 1.7, 0.028, 8), k.pale(0xc98f4a, 0.3), at(0.12, 1.0, 0, 0, 0, -0.16)), paint(ball(0.16, 10), 0xf4f4f4, at(-0.02, 0.4, 0, 0, 0, 0, 1.2, 0.8, 1))], x, y, k.back + 1.3);
    else k.put(k.gloss, k.plant(1.1), x, y, k.back + 0.8, 1.1);
  });
  const g = k.g, foot = () => (w0 ? surfaceAt(L, 0, 0) / SUB : k.floorY + 0.05);
  // Hanging sign: off to one side, clear of the shelf in the middle, and low over whichever floor leaves the most room.
  const over = (x: number) => { let t = Math.max(0, ...(L.def.water ?? []).filter((w) => x > w.x - 1.3 && x < w.x + w.w + 1.3).map((w) => Math.max(w.surface, ...(w.rise ?? []).map((q) => q.surface)))); for (let c = Math.max(0, Math.floor(x - 1.3)); c <= Math.min(L.w - 1, Math.floor(x + 1.3)); c++) for (let r = L.h - 1; r >= 0; r--) if (L.cells[r * L.w + c]) { t = Math.max(t, r + 1); break; } return t; };
  const near = (x: number) => [L.def.gate.x, L.def.hatch.x, jx].reduce((n, d) => n + Math.max(0, 2.7 - Math.abs(d - x)) * 4, 0);
  const sx = [0.28, 0.72, 0.24, 0.76, 0.32, 0.68, 0.2, 0.8].map((f) => f * k.W).reduce((a, b) => (over(b) + near(b) < over(a) + near(a) ? b : a)), sy = over(sx) + 2.65;
  const plate = wetSign(); plate.position.set(sx, sy, k.back + 1.0); g.add(plate); k.gloss.push(paint(box(2.36, 1.56, 0.12, 0.06, 2), k.pale(0xf3d01c, 0.12), at(sx, sy, k.back + 0.92)), ...[-1, 1].map((s) => paint(cyl(0.025, 9, 0.025, 6), T.frame, at(sx + s * 0.8, sy + 5.2, k.back + 0.92))));
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1, 20, 24, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; varying float f; uniform float t; void main(){ u=uv; vec3 p=position; float w=sin(p.y*26.0+t*13.0)*0.018; p.x+=w; vec3 n=normalize(normalMatrix*normal); f=n.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);} ', fragmentShader: 'varying vec2 u; varying float f; uniform float t; void main(){ float s=0.5+0.5*sin(u.x*40.0+sin(u.y*9.0+t*9.0)*1.4); float d=0.5+0.5*sin(u.y*46.0+t*17.0+u.x*19.0); vec3 c=mix(vec3(0.60,0.83,0.97),vec3(0.95,0.99,1.0),s*0.55+d*0.25+pow(1.0-f,2.0)*0.5); gl_FragColor=vec4(c,0.86); }' }));
  jet.position.set(jx, pipe - 0.1, z + 0.12); jet.renderOrder = 1; g.add(jet);
  const drops = movers(paint(ball(1, 8), 0xe8f7ff), 26, flat); g.add(drops);
  // Discs drifting on the flooded floor, as if somebody's things had floated off.
  const discs = movers(merge([paint(cyl(0.42, 0.09, 0.42, 24), 0xffffff), paint(cyl(0.3, 0.1, 0.3, 24), 0xe6eef6)]), 9, toy), C = new THREE.Color(), tones = [0xffffff, 0xe5342b, 0x17ab8e, 0xf3bb1c, 0xf0629f]; for (let i = 0; i < 9; i++) discs.setColorAt(i, C.setHex(k.pale(tones[i % 5], 0.35))); g.add(discs);
  const fly = traffic(k, first, first + h), seed = k.rnd() * 9;
  return k.done((S, now, _dt, calm) => {
    const t = calm ? 0 : now, y0 = w0 ? surfaceAt(L, 0, S.tick) / SUB : foot(); fly(calm ? 8 : now);
    jet.scale.y = pipe - 0.1 - y0; (jet.material as THREE.ShaderMaterial).uniforms.t.value = t;
    for (let i = 0; i < 26; i++) { const p = wrap(t * 1.7 + i * 0.618, 1), a = i * 2.4, r = 0.2 + p * (0.7 + (i % 3) * 0.25); drops.setMatrixAt(i, i < 18 ? set(jx + Math.cos(a) * r, y0 + Math.sin(p * Math.PI) * (0.5 + (i % 4) * 0.14), z + 0.2 + Math.sin(a) * r * 0.5, 0, 0.055 * (1 - p * 0.6)) : set(jx + 1.6 + (i - 18) * 2.3, pipe - 0.3 - wrap(t * 0.8 + i * 0.37, 1) ** 2 * (pipe - y0), z, 0, 0.05)); }
    drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 9; i++) discs.setMatrixAt(i, set(wrap(i * 4.3 + seed + t * 0.09, k.W + 14) - 7, k.floorY + 0.08 + Math.sin(t * 1.1 + i) * 0.015, -1.6 + ((i * 0.71) % 1) * 3.4, Math.sin(t + i) * 0.02)); discs.instanceMatrix.needsUpdate = true;
  });
}
function wetSign(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 460; c.height = 300; const g = c.getContext('2d')!; g.fillStyle = '#f0d43c'; g.fillRect(0, 0, 460, 300); g.fillStyle = '#4a4560'; g.textAlign = 'center'; g.font = '800 142px "Rubik Variable", Arial, sans-serif'; g.fillText('WET', 230, 156); g.font = '700 76px "Rubik Variable", Arial, sans-serif'; g.fillText('floor', 230, 240);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.44), new THREE.MeshBasicMaterial({ map: t }));
}
