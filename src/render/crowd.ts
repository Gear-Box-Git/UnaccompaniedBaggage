import * as THREE from 'three';
import { SUB, TPS, type Bag, type BagKind, type ItemKind, type SimState } from '../sim/types';
import { at, ball, box, cyl, merge, paint, pill, toy, tube } from './geo';
import { buildItem, ladderGeometry, setSpring } from './items';
import { BAG_HEX, INK } from './palette';

/** Looks of each kind: body width, height of base and lid, depth, leg length, eye size. */
const LOOK: Record<BagKind, { w: number; base: number; lid: number; d: number; leg: number; eye: number; shoe: number }> = {
  regular: { w: 0.94, base: 0.4, lid: 0.38, d: 0.46, leg: 0.24, eye: 0.125, shoe: 1 },
  little: { w: 0.48, base: 0.24, lid: 0.25, d: 0.3, leg: 0.14, eye: 0.095, shoe: 0.66 },
  briefcase: { w: 1.04, base: 0.3, lid: 0.28, d: 0.34, leg: 0.2, eye: 0.1, shoe: 0.85 },
  trunk: { w: 1.5, base: 0.6, lid: 0.55, d: 0.66, leg: 0.24, eye: 0.17, shoe: 1.3 },
};
export const topOf = (k: BagKind) => LOOK[k].leg + LOOK[k].base + LOOK[k].lid;

type Part = 'lid' | 'lidTrim' | 'base' | 'baseTrim';
function parts(kind: BagKind): Record<Part, THREE.BufferGeometry> {
  const { w, base, lid, d } = LOOK[kind], r = Math.min(0.1, base * 0.28), white = 0xffffff, sx = w * 0.31, tw = kind === 'little' ? 0.034 : 0.052;
  const strap = (h: number, y: number) => [-1, 1].map((s) => paint(box(tw, h * 0.96, d + 0.03, 0.015, 2), INK, at(s * sx, y, 0)));
  const lidG = [paint(box(w, lid, d, r, 4), white, at(0, lid / 2, 0))];
  // Little ones have ears.
  if (kind === 'little') for (const s of [-1, 1]) lidG.push(paint(pill(0.06, 0.09, 12), white, at(s * w * 0.29, lid + 0.06, 0, 0, 0, -s * 0.12)));
  const hr = Math.min(0.2, w * 0.17), t = kind === 'little' ? 0.022 : 0.035;
  const lidTrim = [...strap(lid, lid / 2), paint(tube([[-hr, lid - 0.02, 0], [-hr * 0.85, lid + hr * 0.55, 0], [0, lid + hr * 0.85, 0], [hr * 0.85, lid + hr * 0.55, 0], [hr, lid - 0.02, 0]], t, 20, 8), INK),
    paint(box(w * 0.97, 0.022, d * 0.97, 0.01, 1), 0x3a1f22, at(0, -0.004, 0))];
  const baseTrim = [...strap(base, base / 2), paint(box(w * 0.94, 0.03, d * 0.9, 0.012, 1), 0x33191f, at(0, base, 0)),
    ...[-1, 1].map((s) => paint(box(tw * 1.9, tw * 1.55, 0.05, 0.012, 2), 0xd5d8e0, at(s * sx, base - 0.02, d / 2 + 0.02))),
    paint(box(w * 0.15, w * 0.2, 0.014, 0.006, 1), 0xf7efd9, at(-w * 0.47, base * 0.42, d / 2 + 0.035, 0, 0.15, -0.18))];
  if (kind === 'briefcase' || kind === 'trunk') {
    const c = kind === 'briefcase' ? 0xc9ccd6 : 0xd9a441, corner = (y: number) => [-1, 1].map((s) => paint(box(0.11, 0.11, d + 0.025, 0.035, 2), c, at(s * (w / 2 - 0.045), y, 0)));
    lidTrim.push(...corner(lid - 0.045)); baseTrim.push(...corner(0.045));
  }
  return { lid: merge(lidG), lidTrim: merge(lidTrim), base: merge([paint(box(w, base, d, r, 4), white, at(0, base / 2, 0))]), baseTrim: merge(baseTrim) };
}

interface Look {
  /** 0 closed to 1 open, with its own speed so lids bounce. */
  open: number; openV: number; turn: number; squash: number; squashV: number;
  blink: number; nextBlink: number; lids: number; x: number; y: number; px: number; py: number; tilt: number; walk: number;
  items: { kind: ItemKind; node: THREE.Group; ladder?: THREE.Mesh; ramp?: THREE.Mesh }[]; spin: number; boing: number; seen: boolean; fade: number;
}
const MAX = 72, EYES = MAX * 2;
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), EU = new THREE.Euler();
const C = new THREE.Color();

/** Draws every bag with a handful of draw calls, however many there are. */
export class Crowd extends THREE.Group {
  private meshes = {} as Record<BagKind, Record<Part, THREE.InstancedMesh>>;
  private eye: THREE.InstancedMesh; private pupil: THREE.InstancedMesh; private eyelid: THREE.InstancedMesh; private leg: THREE.InstancedMesh; private shoe: THREE.InstancedMesh; private blush: THREE.InstancedMesh; private ring: THREE.InstancedMesh; private ice: THREE.InstancedMesh;
  private looks: Look[] = [];
  private counts = { eye: 0, lid: 0, leg: 0, shoe: 0, blush: 0, ring: 0, ice: 0 };
  /** Bags drawn with a ring under them: id to colour. */
  marks = new Map<number, number>();
  /** Cosmetic stickers: which sticker (0 = none) each bag wears; drawn by the caller-supplied hook. */
  onPose?: (bag: Bag, lid: THREE.Matrix4, base: THREE.Matrix4, kind: BagKind) => void;
  calm = false;

  constructor() {
    super();
    for (const k of Object.keys(LOOK) as BagKind[]) {
      const p = parts(k);
      this.meshes[k] = {} as Record<Part, THREE.InstancedMesh>;
      for (const n of Object.keys(p) as Part[]) this.meshes[k][n] = this.inst(p[n], n === 'lid' || n === 'base', MAX);
    }
    this.eye = this.inst(paint(ball(1, 20), 0xffffff, at(0, 0, 0, 0, 0, 0, 1, 1.08, 0.72)), false, EYES);
    this.pupil = this.inst(merge([paint(ball(0.48, 14), 0x0c0a12, at(0, 0, 0, 0, 0, 0, 1, 1.15, 0.5)), paint(ball(0.13, 8), 0xffffff, at(-0.14, 0.24, 0.2))]), false, EYES);
    this.eyelid = this.inst(paint(new THREE.SphereGeometry(1.1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, at(0, 0, 0, 0, 0, 0, 1, 1.08, 0.8)), true, EYES);
    this.leg = this.inst(paint(pill(0.036, 0.94, 8), INK, at(0, 0, 0)), false, MAX * 4);
    this.shoe = this.inst(merge([paint(ball(0.115, 16), 0xffffff, at(0.035, 0.06, 0, 0, 0, 0, 1.35, 0.62, 0.92)), paint(cyl(0.05, 0.06, 0.045, 10), 0xffffff, at(-0.02, 0.11, 0))]), true, EYES);
    this.blush = this.inst(paint(ball(0.07, 12), 0xff6f83, at(0, 0, 0, 0, 0, 0, 1.3, 0.8, 0.2)), false, EYES);
    this.ring = this.inst(paint(new THREE.TorusGeometry(0.62, 0.045, 8, 36), 0xffffff, at(0, 0, 0, Math.PI / 2)), true, MAX, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.ring.castShadow = false;
    this.ice = this.inst(paint(box(1.16, 1.2, 0.8, 0.12, 2), 0xbfe9ff, at(0, 0.6, 0)), false, MAX, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.34, roughness: 0.1, depthWrite: false }));
    this.ice.castShadow = false;
  }
  private inst(g: THREE.BufferGeometry, tint: boolean, max: number, m: THREE.Material = toy) {
    const i = new THREE.InstancedMesh(g, m, max);
    i.castShadow = true; i.receiveShadow = true; i.frustumCulled = false; i.count = 0;
    if (tint) i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.add(i);
    return i;
  }
  reset() {
    for (const l of this.looks) l?.items.forEach((i) => this.drop(i));
    this.looks = [];
  }
  private drop(i: Look['items'][number]) { this.remove(i.node); if (i.ladder) this.remove(i.ladder); if (i.ramp) this.remove(i.ramp); }
  /** Smoothed position of a bag's feet, in units. */
  where(id: number): { x: number; y: number } | null { const l = this.looks[id]; return l?.seen ? { x: l.x, y: l.y } : null; }
  boing(id: number) { const l = this.looks[id]; if (l) l.boing = 1; }

  /**
   * `alpha` is how far we are between the last tick and the next, `dt` real seconds,
   * `flow` is how fast game time runs (0 paused, negative rewinding).
   */
  update(S: SimState, alpha: number, dt: number, now: number, flow: number) {
    const n = {} as Record<BagKind, number>;
    for (const k of Object.keys(LOOK) as BagKind[]) n[k] = 0;
    this.counts = { eye: 0, lid: 0, leg: 0, shoe: 0, blush: 0, ring: 0, ice: 0 };
    for (const b of S.bags) {
      const shown = b.phase !== 'queue' && b.phase !== 'chute' && !((b.phase === 'home' || b.phase === 'lost') && (S.tick - b.doneAt > 40 || (b.phase === 'lost' && b.lost === 'flight' && S.over === null)));
      let l = this.looks[b.id];
      if (!shown) { if (l) { l.items.forEach((i) => this.drop(i)); l.items = []; l.seen = false; } continue; }
      const X = b.x / SUB, Y = b.y / SUB;
      if (!l) l = this.looks[b.id] = { open: 0, openV: 0, turn: b.dir, squash: 0, squashV: 0, blink: 0, nextBlink: now + 1 + (b.id * 0.7) % 3, lids: 0, x: X, y: Y, px: X, py: Y, tilt: 0, walk: 0, items: [], spin: 0, boing: 0, seen: false, fade: 1 };
      if (!l.seen) { l.x = l.px = X; l.y = l.py = Y; l.seen = true; l.open = b.open ? 1 : 0; l.turn = b.dir; }
      this.pose(S, b, l, X, Y, alpha, dt, now, flow, n);
    }
    for (const k of Object.keys(LOOK) as BagKind[]) for (const p of Object.values(this.meshes[k])) this.commit(p, n[k]);
    const c = this.counts;
    this.commit(this.eye, c.eye); this.commit(this.pupil, c.eye); this.commit(this.eyelid, c.lid); this.commit(this.leg, c.leg); this.commit(this.shoe, c.shoe); this.commit(this.blush, c.blush); this.commit(this.ring, c.ring); this.commit(this.ice, c.ice);
  }
  private commit(m: THREE.InstancedMesh, count: number) {
    m.count = count; m.visible = count > 0;
    if (count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  private pose(S: SimState, b: Bag, l: Look, X: number, Y: number, alpha: number, dt: number, now: number, flow: number, n: Record<BagKind, number>) {
    const k = LOOK[b.kind], i = n[b.kind]++, meshes = this.meshes[b.kind], tint = C.setHex(BAG_HEX[b.colour]);
    const d = Math.min(dt, 0.05), ease = (v: number, to: number, rate: number) => v + (to - v) * (1 - Math.exp(-rate * d));
    // Short hops of the simulation (stepping on to a duck, off a ladder) are smoothed; everything else is exact.
    const jump = Math.abs(X - l.px) > 0.12 || Math.abs(Y - l.py) > 0.45;
    if (jump && Math.abs(X - l.x) < 3) { l.x = ease(l.x, X, 14); l.y = ease(l.y, Y, 14); if (Math.abs(l.x - X) + Math.abs(l.y - Y) < 0.05) { l.px = X; l.py = Y; } }
    else { l.x = X; l.y = Y; l.px = X; l.py = Y; }
    void alpha;
    const target = b.open ? 1 : 0;
    if (this.calm) { l.open = ease(l.open, target, 16); l.openV = 0; }
    else { l.openV += ((target - l.open) * 320 - l.openV * 20) * d; l.open += l.openV * d; }
    l.turn = ease(l.turn, b.open ? b.openDir : b.dir, 11);
    l.squashV += (-l.squash * 420 - l.squashV * 16) * d; l.squash += l.squashV * d;
    l.boing = ease(l.boing, 0, 5);
    const done = b.phase === 'home' ? (S.tick - b.doneAt) / 40 : 0, gone = b.phase === 'lost' ? (S.tick - b.doneAt) / 40 : 0;

    // Walking comes from distance covered, so it runs backwards in a rewind.
    const moving = b.phase === 'walk' && !b.open && b.frozen === 0;
    const stride = b.kind === 'trunk' ? 1 : b.kind === 'little' ? 0.5 : 0.86;
    const cyc = moving ? ((S.tick * (b.kind === 'briefcase' ? 32 : b.kind === 'trunk' ? 12 : 20)) / SUB / stride + b.id * 0.37) * Math.PI * 2 : 0;
    const air = b.phase === 'air', bob = moving ? Math.abs(Math.cos(cyc)) * 0.035 : 0;
    const thrown = b.thrown && b.thrown.up > 1000 ? (S.tick - b.thrown.t0) / b.thrown.ticks : 0;
    const wantTilt = b.phase === 'climb' ? 0 : air && !b.open ? (thrown ? -b.dir * Math.sin(thrown * Math.PI * 2) * 0.35 : Math.sin(now * 14 + b.id) * 0.06) : air && b.open ? Math.sin(now * 2.2 + b.id) * 0.09 : moving ? Math.sin(cyc) * 0.035 - b.dir * 0.03 : b.phase === 'carried' ? 0.35 : 0;
    l.tilt = ease(l.tilt, this.calm && !thrown ? 0 : wantTilt, 14);
    const sq = Math.max(-0.35, Math.min(0.35, l.squash)), sulk = b.open && b.openFor > 10 * TPS;
    const z = ((b.id * 0.618) % 1) * 0.36 - 0.18 + (b.phase === 'climb' ? 0.25 : 0) + done * -1.4;
    const lift = (b.phase === 'ride' ? 0.32 : 0) + (b.phase === 'float' ? -0.06 : 0) + (done ? Math.sin(Math.min(1, done * 1.6) * Math.PI) * 0.35 : 0);
    const scale = done ? Math.max(0.001, 1 - Math.max(0, done - 0.45) * 1.8) : gone ? Math.max(0.001, 1 - gone) : 1;
    const legH = k.leg * (1 - Math.max(0, sq) * 0.8), y0 = l.y + lift + 0.02;

    M.compose(V.set(l.x, y0 + legH + bob, z), Q.setFromEuler(EU.set(0, l.turn * 0.3, l.tilt)), W.set(scale * (1 + sq * 0.5), scale * (1 - sq), scale));
    meshes.base.setMatrixAt(i, M); meshes.baseTrim.setMatrixAt(i, M); meshes.base.setColorAt(i, tint);

    // Lid: closed on top, or thrown open away from the item.
    const o = l.open, od = b.openDir, sway = b.open ? Math.sin(now * (sulk ? 1.4 : 3) + b.id) * 0.04 : 0;
    const px = -od * (k.w * 0.52) * o, py = k.base + 0.012 + (k.lid * 0.75 + 0.1) * o;
    M2.compose(V.set(px, py, 0), Q.setFromEuler(EU.set(0, 0, od * (1.42 * o + sway))), W.set(1, 1, 1));
    M2.premultiply(M);
    meshes.lid.setMatrixAt(i, M2); meshes.lidTrim.setMatrixAt(i, M2); meshes.lid.setColorAt(i, tint);
    this.onPose?.(b, M2, M, b.kind);

    // Eyes.
    if (now > l.nextBlink) { l.blink = 1; l.nextBlink = now + 1.6 + ((b.id * 1.3 + now) % 3); }
    l.blink = Math.max(0, l.blink - d * 7);
    const base = b.kind === 'trunk' ? 0.42 : (b.id * 7) % 5 === 0 ? 0.24 : 0;
    const mood = b.phase === 'home' ? 0.95 : b.frozen > 0 ? 0.62 : sulk ? 0.55 : air && !b.open ? -0.2 : b.open ? 0 : base;
    l.lids = ease(l.lids, mood, 10);
    const shut = Math.max(l.lids, Math.sin(l.blink * Math.PI)), e = k.eye * (air && !b.open ? 1.14 : 1);
    const lookX = sulk ? -od * 0.3 : b.open ? -Math.sin(now * 1.7 + b.id) * 0.12 : 0.34 * l.turn, lookY = b.open ? (sulk ? -0.2 : 0.28) : air ? -0.3 : Math.sin(now * 0.7 + b.id * 2) * 0.08;
    for (const s of [-1, 1]) {
      const j = this.counts.eye++, ex = s * e * 1.02, ey = k.lid * 0.56, ez = k.d / 2 + 0.01;
      M3.compose(V.set(ex, ey, ez), Q.identity(), W.set(e, e, e)).premultiply(M2); this.eye.setMatrixAt(j, M3);
      // Pupils look where the world is, whichever way the lid is turned.
      const r = od * 1.42 * o, cx = Math.cos(r) * lookX + Math.sin(r) * lookY, cy = -Math.sin(r) * lookX + Math.cos(r) * lookY;
      M3.compose(V.set(ex + cx * e, ey + cy * e, ez + e * 0.6), Q.identity(), W.set(e, e * (1 - shut * 0.3), e)).premultiply(M2); this.pupil.setMatrixAt(j, M3);
      if (shut > 0.04) {
        const m = this.counts.lid++;
        M3.compose(V.set(ex, ey, ez + 0.004), Q.setFromEuler(EU.set(-0.12 + shut * 1.55, 0, sulk ? s * 0.32 : 0)), W.set(e, e, e)).premultiply(M2); this.eyelid.setMatrixAt(m, M3); this.eyelid.setColorAt(m, tint);
      }
      if (b.open && !sulk && b.kind !== 'briefcase') { M3.compose(V.set(s * e * 2.35, ey - e * 0.95, k.d / 2 + 0.012), Q.identity(), W.setScalar(e / 0.125)).premultiply(M2); this.blush.setMatrixAt(this.counts.blush++, M3); }
    }

    // Legs: hip to knee to shoe.
    const face = l.turn >= 0 ? 1 : -1, shoeTint = C.setHex(b.id % 3 === 0 ? 0x2a2230 : 0xf6f3ee).clone();
    for (const s of [-1, 1]) {
      const hx = l.x + s * k.w * 0.19, hy = y0 + legH + 0.03, ph = cyc + (s > 0 ? Math.PI : 0);
      let fx = hx, fy = y0;
      if (moving) { fx = l.x + Math.sin(ph) * stride * 0.25 * face; fy = y0 + Math.max(0, Math.cos(ph)) * 0.09; }
      else if (air) { const kick = b.open ? Math.sin(now * 4 + s) * 0.05 : Math.sin(now * 22 + s * 1.6) * 0.13; fx = l.x + s * 0.07 + kick; fy = y0 - 0.02 + (b.open ? 0 : Math.cos(now * 22 + s * 1.6) * 0.05); }
      else if (b.phase === 'climb') { fy = y0 + (Math.sin(b.climb / 90 + (s > 0 ? Math.PI : 0)) > 0 ? 0.13 : 0); fx = l.x + s * 0.12; }
      else if (b.phase === 'float') { fx = hx; fy = y0 + 0.02; }
      const fz = z + s * 0.05, kx = (hx + fx) / 2 + face * 0.045, ky = (hy + fy) / 2 + 0.02;
      this.bone(hx, hy, z, kx, ky, fz, scale); this.bone(kx, ky, fz, fx, fy + 0.07, fz, scale);
      const j = this.counts.shoe++;
      M3.compose(V.set(fx, fy, fz), Q.setFromAxisAngle(UP, face > 0 ? 0.25 : Math.PI - 0.25), W.setScalar(k.shoe * scale)); this.shoe.setMatrixAt(j, M3); this.shoe.setColorAt(j, shoeTint);
    }
    const mark = this.marks.get(b.id);
    if (mark !== undefined) { const j = this.counts.ring++; M3.compose(V.set(l.x, l.y + 0.05, z), Q.identity(), W.setScalar(k.w * (1 + Math.sin(now * 6) * 0.03))); this.ring.setMatrixAt(j, M3); this.ring.setColorAt(j, C.setHex(mark)); }
    if (b.frozen > 0) { const j = this.counts.ice++; M3.compose(V.set(l.x, l.y, z), Q.identity(), W.set(k.w, topOf(b.kind), 1)); this.ice.setMatrixAt(j, M3); }

    this.items(b, l, k, M, M2, d, now, flow, scale, z);
  }
  land(id: number, hard: number) { const l = this.looks[id]; if (l && !this.calm) l.squashV += Math.min(5.5, 1.6 + hard * 1.5); }

  private bone(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s: number) {
    V.set(x1 - x0, y1 - y0, z1 - z0);
    const len = V.length() || 0.001;
    Q.setFromUnitVectors(UP, V.divideScalar(len));
    M3.compose(V.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Q, W.set(s, len, s));
    this.leg.setMatrixAt(this.counts.leg++, M3);
  }

  private items(b: Bag, l: Look, k: (typeof LOOK)[BagKind], base: THREE.Matrix4, lid: THREE.Matrix4, d: number, now: number, flow: number, scale: number, z: number) {
    if (l.items.length !== b.items.length || l.items.some((it, i) => it.kind !== b.items[i])) {
      l.items.forEach((i) => this.drop(i));
      l.items = b.items.map((kind) => { const node = buildItem(kind, b.id); this.add(node); return { kind, node }; });
    }
    const two = l.items.length > 1, o = Math.max(0, Math.min(1.15, l.open));
    l.items.forEach((it, i) => {
      const { node, kind } = it, small = (b.kind === 'little' ? 0.42 : b.kind === 'trunk' ? 0.72 : 0.6) * (kind === 'balloons' ? 0.62 : kind === 'umbrella' ? 0.82 : 1);
      const off = two ? (i ? 0.36 : -0.36) : 0;
      const big = b.kind === 'little' ? 0.7 : 1, s = (small + (big - small) * o) * scale;
      // Packed: poking out of the lid, behind the handle. Open: standing in the base.
      const px = off, py = o < 0.5 ? k.base + k.lid - 0.05 : k.base, pz = o < 0.5 ? -0.08 : 0;
      M3.compose(V.set(px, py + (o >= 0.5 ? 0.02 : 0), pz), Q.identity(), W.set(s, s, s)).premultiply(base);
      void lid;
      M3.decompose(node.position, node.quaternion, node.scale);
      const face = o < 0.5 ? (l.turn >= 0 ? 1 : -1) : b.openDir;
      if (kind === 'duck' || kind === 'magnet' || kind === 'umbrella' || kind === 'fan') node.scale.x *= face;
      const run = flow === 0 ? 0 : Math.sign(flow);
      if (kind === 'spring') setSpring(node, b.open ? 1.05 + l.boing * Math.sin(now * 38) * 0.35 : 0.8);
      if (kind === 'fan') { l.spin += (b.open ? 24 : 1.2) * d * run; node.getObjectByName('blades')!.rotation.z = -l.spin; if (b.open) node.rotation.y += b.openDir * 0.75; }
      if (kind === 'balloons') { node.rotation.z += Math.sin(now * 1.8 + b.id) * 0.07; if (o < 0.5) node.position.y -= 0.12; }
      if (kind === 'umbrella' && b.open) { node.position.y += 0.18; node.rotation.z += b.phase === 'air' ? Math.sin(now * 2.4 + b.id) * 0.1 : -b.openDir * 0.15; }
      if (kind === 'clock' && b.open && b.openFor < 300) { node.rotation.z += Math.sin(now * 60) * 0.07 * Math.abs(run); node.position.y += Math.abs(Math.sin(now * 30)) * 0.04 * Math.abs(run); }
      if (kind === 'magnet' && b.open) node.rotation.z += Math.sin(now * 30) * 0.02 * Math.abs(run);
      if (kind === 'duck' && b.open && b.phase === 'float') {
        node.position.set(l.x + b.openDir * 0.12, l.y - 0.78 + Math.sin(now * 2 + b.id) * 0.02, z); node.quaternion.identity(); node.rotation.z = Math.sin(now * 1.6 + b.id) * 0.025; node.scale.set(1.62 * b.openDir, 1.2, 1.35);
      }
      node.visible = scale > 0.01;
      if (kind === 'ladder') this.ladder(b, l, it, o);
    });
  }
  private ladder(b: Bag, l: Look, it: Look['items'][number], o: number) {
    const shape = b.open ? b.ladder : null;
    const hide = () => { if (it.ladder) { this.remove(it.ladder); it.ladder = undefined; } if (it.ramp) { this.remove(it.ramp); it.ramp = undefined; } };
    if (!shape) { hide(); it.node.visible = true; if (o > 0.5) it.node.rotation.z += -b.openDir * 0.7; return; }
    it.node.visible = false;
    const make = (len: number, flat: boolean) => { const m = new THREE.Mesh(ladderGeometry(len, flat), toy); m.castShadow = m.receiveShadow = true; this.add(m); return m; };
    const from = V.set(l.x + b.openDir * 0.1, l.y + LOOK[b.kind].leg + LOOK[b.kind].base * 0.9, 0.1).clone();
    if (shape.mode === 'bridge') {
      const near = (shape.dir > 0 ? shape.x0 : shape.x1) / SUB, far = (shape.dir > 0 ? shape.x1 : shape.x0) / SUB, a = near - shape.dir * 0.12, len = Math.abs(far - a) + 0.12;
      it.ladder ??= make(len, true);
      it.ladder.position.set(a, shape.y / SUB + 0.045, 0.1); it.ladder.rotation.set(0, shape.dir > 0 ? 0 : Math.PI, 0); it.ladder.scale.set(Math.min(1, o), 1, 1);
      const dx = a - from.x, dy = shape.y / SUB + 0.04 - from.y, rl = Math.hypot(dx, dy);
      it.ramp ??= make(1, true); it.ramp.position.copy(from); it.ramp.scale.set(rl, 1, 1); it.ramp.rotation.set(0, 0, Math.atan2(dy, dx));
    } else if (shape.mode === 'climb') {
      const h = (shape.yt - shape.yb) / SUB, x = shape.xf / SUB + shape.d * 0.18;
      it.ladder ??= make(h + 0.35, false);
      it.ladder.position.set(x - shape.d * 0.16, shape.yb / SUB, -0.05); it.ladder.rotation.set(0, 0, Math.PI / 2 - shape.d * 0.05); it.ladder.scale.set(Math.min(1, o), 1, 1);
    } else {
      it.ladder ??= make(4, true);
      it.ladder.position.set(l.x + shape.dir * 0.5, l.y + 0.06, 0.1); it.ladder.rotation.set(0, shape.dir > 0 ? 0 : Math.PI, 0); it.ladder.scale.set(Math.min(1, o), 1, 1);
    }
  }
}
