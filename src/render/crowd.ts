import * as THREE from 'three';
import { SUB, TPS, type Bag, type BagKind, type ItemKind, type SimState } from '../sim/types';
import { at, ball, blob, box, cyl, dyeable, dyed, merge, outline, paint, pill, rim, shade, toy, tube } from './geo';
import { ladderGeometry, pieceGeometry, pieceMaterial, PIECES, type Piece } from './items';
import { BAG_HEX, GOLD, INK } from './palette';
import { SHEET, stickerCell, stickerSheet } from './stickers';

/** Looks of each kind: body width, height of base and lid, depth, leg length, eye size. */
export const LOOK: Record<BagKind, { w: number; base: number; lid: number; d: number; leg: number; eye: number; shoe: number }> = {
  regular: { w: 0.94, base: 0.4, lid: 0.38, d: 0.46, leg: 0.24, eye: 0.125, shoe: 1 },
  little: { w: 0.48, base: 0.24, lid: 0.25, d: 0.3, leg: 0.14, eye: 0.095, shoe: 0.66 },
  briefcase: { w: 1.04, base: 0.3, lid: 0.28, d: 0.34, leg: 0.2, eye: 0.1, shoe: 0.85 },
  trunk: { w: 1.5, base: 0.6, lid: 0.55, d: 0.66, leg: 0.24, eye: 0.17, shoe: 1.3 },
};
export const topOf = (k: BagKind) => LOOK[k].leg + LOOK[k].base + LOOK[k].lid;

/** An eyelid: a cap over the eye with a dark lash line round its edge. Never drawn over a shut eye: that is only a lash line. */
export const lidShape = () => merge([shade(paint(new THREE.SphereGeometry(1.07, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff), (_, y) => 0.8 + 0.2 * y), paint(new THREE.TorusGeometry(1.05, 0.085, 6, 22), 0x0c0a12, at(0, 0, 0, Math.PI / 2))]);
/** A shut eye: one dark curve lying on the lid, sagging in sleep. Upside down it is a happy squint. */
export const lashShape = () => paint(tube([[-0.8, 0.14, 0], [-0.44, -0.17, 0], [0, -0.28, 0], [0.44, -0.17, 0], [0.8, 0.14, 0]], 0.15, 14, 6), INK);
/** Past this an eye counts as shut. */
export const SHUT = 0.6;
/** Eyes sink flat into the lid as they close, so that they never bulge. */
export const flatten = (shut: number) => 1 - 0.8 * Math.min(1, Math.max(0, shut) / SHUT);
/** Puts an eyelid at a place on the face, hinged down by `rx` and slanted by `rz`. */
export const lidAt = (m: THREE.Matrix4, x: number, y: number, z: number, e: number, flat: number, rx: number, rz: number) =>
  m.makeRotationFromQuaternion(Q.setFromAxisAngle(FWD, rz).multiply(Q2.setFromEuler(EU.set(rx, 0, 0)))).premultiply(M4.makeScale(e, e * 1.08, e * 0.92 * flat)).setPosition(x, y, z);
/** How far the hinge has come round, and how high a pupil may sit without poking through the lid. */
export const hinge = (shut: number) => -0.95 + shut * 2.05;
export const under = (shut: number) => (shut > 0.05 ? -Math.sin(hinge(shut)) * 1.1 - 0.02 : 1);

export type Part = 'lid' | 'lidTrim' | 'base' | 'baseTrim';
export function parts(kind: BagKind): Record<Part, THREE.BufferGeometry> {
  const { w, base, lid, d } = LOOK[kind], r = Math.min(0.1, base * 0.28), white = 0xffffff, sx = w * 0.31, tw = kind === 'little' ? 0.034 : 0.052;
  const strap = (h: number, y: number) => [-1, 1].map((s) => paint(box(tw, h * 0.96, d + 0.03, 0.015, 1), INK, at(s * sx, y, 0)));
  // Painted-on shading: a touch darker towards the bottom and where the halves meet.
  const lidG = [shade(paint(box(w, lid, d, r, 3), white, at(0, lid / 2, 0)), (_, y) => 0.86 + 0.14 * Math.min(1, y / (lid * 0.6)))];
  // Little ones have ears.
  if (kind === 'little') for (const s of [-1, 1]) lidG.push(paint(pill(0.06, 0.09, 12), white, at(s * w * 0.29, lid + 0.06, 0, 0, 0, -s * 0.12)));
  const hr = Math.min(0.2, w * 0.17), t = kind === 'little' ? 0.022 : 0.035;
  const lidTrim = [...strap(lid, lid / 2), paint(tube([[-hr, lid - 0.02, 0], [-hr * 0.85, lid + hr * 0.55, 0], [0, lid + hr * 0.85, 0], [hr * 0.85, lid + hr * 0.55, 0], [hr, lid - 0.02, 0]], t, 14, 7), INK),
    paint(box(w * 0.97, 0.022, d * 0.97, 0.01, 1), 0x3a1f22, at(0, -0.004, 0))];
  const baseTrim = [...strap(base, base / 2), paint(box(w * 0.94, 0.03, d * 0.9, 0.012, 1), 0x33191f, at(0, base, 0)),
    ...[-1, 1].map((s) => paint(box(tw * 1.9, tw * 1.55, 0.05, 0.012, 2), 0xd5d8e0, at(s * sx, base - 0.02, d / 2 + 0.02))),
    paint(box(w * 0.15, w * 0.2, 0.014, 0.006, 1), 0xf7efd9, at(-w * 0.47, base * 0.42, d / 2 + 0.035, 0, 0.15, -0.18))];
  if (kind === 'briefcase' || kind === 'trunk') {
    const c = kind === 'briefcase' ? 0xc9ccd6 : 0xd9a441, corner = (y: number) => [-1, 1].map((s) => paint(box(0.11, 0.11, d + 0.025, 0.035, 1), c, at(s * (w / 2 - 0.045), y, 0)));
    lidTrim.push(...corner(lid - 0.045)); baseTrim.push(...corner(0.045));
  }
  return { lid: merge(lidG), lidTrim: merge(lidTrim), base: merge([shade(paint(box(w, base, d, r, 3), white, at(0, base / 2, 0)), (_, y) => 0.76 + 0.24 * Math.min(1, y / (base * 0.7)))]), baseTrim: merge(baseTrim) };
}

interface Look {
  /** 0 closed to 1 open, with its own speed so lids bounce. */
  open: number; openV: number; wasOpen: boolean; wind: number;
  /** How far the item has come out, on a looser spring than the lid. */
  pop: number; popV: number; held: number; drop: number;
  turn: number; squash: number; squashV: number; gape: number;
  blink: number; nextBlink: number; lids: number; wide: number; x: number; y: number; px: number; py: number; tilt: number;
  spin: number; boing: number; room: number; dizzy: number;
  /** Where he is drawn, a little aside and nearer or further when bags bunch up, and where he is heading. */
  gx: number; fx: number; fz: number; toX: number; toZ: number;
  seen: boolean; ladder?: THREE.Mesh; ramp?: THREE.Mesh; shape?: Bag['ladder'];
}
const MAX = 80, KINDS = Object.keys(LOOK) as BagKind[], PIECE_NAMES = Object.keys(PIECES) as Piece[], PALE = 0xf6f3ee, DARK = 0x2a2230, HOME_TICKS = 62;
const STRIDE: Record<BagKind, number> = { regular: 0.86, little: 0.5, briefcase: 0.86, trunk: 1 }, PACE: Record<BagKind, number> = { regular: 20, little: 20, briefcase: 32, trunk: 12 };
/** How big items are while packed, so that each one still reads from far away. */
const PACKED: Record<ItemKind, number> = { ladder: 0.62, umbrella: 0.62, spring: 0.66, fan: 0.6, duck: 0.66, balloons: 0.46, cactus: 0.62, magnet: 0.72, clock: 0.62 };
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), M4 = new THREE.Matrix4(), N = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), EU = new THREE.Euler(), C = new THREE.Color();
const set = (m: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => m.compose(V.set(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), W.set(sx, sy, sz));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** An instanced mesh that is refilled every frame, with an optional dark shell sharing its positions. */
class Batch {
  readonly mesh: THREE.InstancedMesh; readonly shell: THREE.InstancedMesh | null = null; n = 0;
  constructor(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, max: number, o: { tint?: boolean; cast?: boolean; receive?: boolean; shell?: boolean; order?: number } = {}) {
    const i = (this.mesh = new THREE.InstancedMesh(g, m, max));
    i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.castShadow = o.cast ?? false; i.receiveShadow = o.receive ?? true; i.frustumCulled = false; i.count = 0; i.visible = false; i.renderOrder = o.order ?? 0;
    if (o.tint) i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    parent.add(i);
    if (o.shell) { const s = (this.shell = new THREE.InstancedMesh(g, outline, 1)); s.instanceMatrix = i.instanceMatrix; s.frustumCulled = false; s.visible = false; parent.add(s); }
  }
  put(m: THREE.Matrix4, tint?: THREE.Color) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); if (tint) this.mesh.setColorAt(this.n, tint); this.n++; }
  done(shells: boolean) {
    const i = this.mesh; i.count = this.n; i.visible = this.n > 0;
    if (this.n) { i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, this.n * 16); i.instanceMatrix.needsUpdate = true; if (i.instanceColor) { i.instanceColor.clearUpdateRanges(); i.instanceColor.addUpdateRange(0, this.n * 3); i.instanceColor.needsUpdate = true; } }
    if (this.shell) { this.shell.count = this.n; this.shell.visible = shells && this.n > 0; }
    this.n = 0;
  }
  free() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.shell?.dispose(); }
}

/** Draws every bag and everything they carry with a few dozen draw calls, however many there are. */
export class Crowd extends THREE.Group {
  private base = {} as Record<BagKind, Batch>; private lid = {} as Record<BagKind, Batch>; private piece = {} as Record<Piece, Batch>;
  /** Rims for cream bags, used where the sky is as pale as they are. */
  private rims = {} as Record<BagKind, [Batch, Batch]>; sunset = false;
  private eye: Batch; private pupil: Batch; private eyelid: Batch; private lash: Batch; private leg: Batch; private shoe: Batch; private blush: Batch; private ring: Batch; private ice: Batch; private star: Batch; private shadow: Batch; private patch: Batch;
  private patchCell: THREE.InstancedBufferAttribute;
  private all: Batch[] = [];
  private looks: Look[] = [];
  /** Bags drawn with a ring under them: id to colour. */
  marks = new Map<number, number>();
  /** Cosmetic stickers the crowd wears, cycled from bag to bag. Empty for none; '' in the list means a bare bag. */
  stickers: string[] = [];
  calm = false;
  /** Dark outlines and brighter colours. */
  contrast = false;
  /** Makes packed items bigger when the whole level is zoomed far out. */
  boost = 1;
  /** Height of the floor under a point, for contact shadows. */
  floorAt: (x: number, y: number) => number | null = (_, y) => y;
  /** Free height above a point, so that balloons fit under ceilings. */
  roomAt: (x: number, y: number) => number = () => 4;
  /** Where he stands in depth. The title scene spreads the crowd out with this. */
  depth: ((b: Bag) => number) | null = null;
  /** Lets open bags keep walking (title scene only). */
  march = false;

  constructor() {
    super();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, max: number, o: ConstructorParameters<typeof Batch>[4] = {}) => { const b = new Batch(this, g, m, max, o); this.all.push(b); return b; };
    for (const k of KINDS) {
      const p = parts(k);
      this.lid[k] = add(dyeable([p.lid], [p.lidTrim]), dyed, MAX, { tint: true, cast: true, shell: true });
      this.base[k] = add(dyeable([p.base], [p.baseTrim]), dyed, MAX, { tint: true, cast: true, shell: true });
      const thin = { receive: false }; this.rims[k] = [add(this.base[k].mesh.geometry, rim, MAX, thin), add(this.lid[k].mesh.geometry, rim, MAX, thin)];
    }
    this.eye = add(paint(ball(1, 18), 0xffffff, at(0, 0, 0, 0, 0, 0, 1, 1.08, 0.72)), toy, MAX * 2, { shell: true });
    this.pupil = add(merge([paint(ball(0.48, 12), 0x0c0a12, at(0, 0, 0, 0, 0, 0, 1, 1.15, 0.5)), paint(ball(0.14, 6), 0xffffff, at(-0.15, 0.25, 0.2))]), toy, MAX * 2, { receive: false });
    this.eyelid = add(lidShape(), toy, MAX * 2, { tint: true }); this.lash = add(lashShape(), toy, MAX * 2, { receive: false });
    this.leg = add(paint(new THREE.CapsuleGeometry(0.036, 0.94, 2, 7), INK), toy, MAX * 4, { cast: true });
    this.shoe = add(merge([paint(ball(0.115, 12), 0xffffff, at(0.035, 0.06, 0, 0, 0, 0, 1.35, 0.62, 0.92)), paint(cyl(0.05, 0.06, 0.045, 7), 0xffffff, at(-0.02, 0.11, 0))]), toy, MAX * 2, { tint: true, cast: true, shell: true });
    this.blush = add(paint(ball(0.07, 12), 0xff6f83, at(0, 0, 0, 0, 0, 0, 1.3, 0.8, 0.2)), toy, MAX * 2);
    this.star = add(starShape(), new THREE.MeshBasicMaterial({ vertexColors: true }), 64, { receive: false, shell: false });
    for (const p of PIECE_NAMES) this.piece[p] = add(pieceGeometry(p).clone(), pieceMaterial(p), MAX, { cast: p !== 'strings', shell: p !== 'strings' && p !== 'blades' });
    this.shadow = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), color: 0x15101f, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX, { receive: false, order: 1 });
    this.ring = add(paint(new THREE.TorusGeometry(0.66, 0.05, 6, 36), 0xffffff, at(0, 0, 0, Math.PI / 2)), new THREE.MeshBasicMaterial({ vertexColors: true }), MAX, { tint: true, receive: false });
    this.ice = add(paint(box(1.18, 1.12, 0.9, 0.14, 2), 0xbfe9ff, at(0, 0.54, 0)), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.32, roughness: 0.06, envMapIntensity: 1.6, depthWrite: false }), MAX, { receive: false, order: 3 });
    // Stickers: one sheet, one draw call; each instance picks its own square.
    const quad = new THREE.PlaneGeometry(1, 1), mat = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.patchCell = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); quad.setAttribute('cell', this.patchCell);
    mat.onBeforeCompile = (s) => { s.vertexShader = `attribute vec2 cell;\n${s.vertexShader}`.replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = uv * ${SHEET.toFixed(4)} + cell;\n#endif`); };
    this.patch = add(quad, mat, MAX, { order: 1 });
  }
  reset() { for (const l of this.looks) if (l) this.hideLadder(l); this.looks = []; }
  free() { this.reset(); for (const b of this.all) b.free(); }
  /** Smoothed position of a bag's feet as drawn, in units. */
  where(id: number): { x: number; y: number; z: number } | null { const l = this.looks[id]; return l?.seen ? { x: l.gx, y: l.y, z: l.fz } : null; }
  boing(id: number) { const l = this.looks[id]; if (l) l.boing = 1; }
  /** He bumped his head: stars, and eyes that go round. */
  dizzy(id: number) { const l = this.looks[id]; if (l) l.dizzy = 1.7; }
  /** Squash (positive) or stretch (negative). */
  land(id: number, hard: number) { const l = this.looks[id]; if (l && !this.calm) l.squashV += hard < 0 ? hard * 2.4 : Math.min(6, 1.6 + hard * 1.6); }

  /**
   * `alpha` is how far we are between the last tick and the next, `dt` real seconds,
   * `flow` is how fast game time runs (0 paused, negative rewinding).
   */
  update(S: SimState, _alpha: number, dt: number, now: number, flow: number) {
    if (this.stickers.length && !(this.patch.mesh.material as THREE.MeshStandardMaterial).map) { const m = this.patch.mesh.material as THREE.MeshStandardMaterial; m.map = stickerSheet(); m.needsUpdate = true; }
    this.fan(S);
    for (const b of S.bags) {
      const since = S.tick - b.doneAt, shown = b.phase !== 'queue' && b.phase !== 'chute' && !(b.phase === 'home' && since > HOME_TICKS) && !(b.phase === 'lost' && (since > 40 || (b.lost === 'flight' && S.over === null)));
      let l = this.looks[b.id];
      if (!shown) { if (l) { this.hideLadder(l); l.seen = false; } continue; }
      const X = b.x / SUB, Y = b.y / SUB;
      if (!l) l = this.looks[b.id] = { open: 0, openV: 0, wasOpen: false, wind: 0, pop: 0, popV: 0, held: 0, drop: 0, turn: b.dir, squash: 0, squashV: 0, gape: 0, blink: 0, nextBlink: now + 1 + ((b.id * 0.7) % 3), lids: 0, wide: 1, x: X, y: Y, px: X, py: Y, tilt: 0, spin: b.id, boing: 0, room: 4, dizzy: 0, gx: X, fx: 0, fz: 0, toX: 0, toZ: 0, seen: false };
      if (!l.seen) { l.x = l.px = X; l.y = l.py = Y; l.seen = true; l.wasOpen = b.open; l.open = l.pop = b.open ? 1 : 0; l.openV = l.popV = l.wind = l.squash = l.squashV = l.dizzy = l.drop = 0; l.held = b.items.length; l.turn = b.dir; l.wide = 1; l.fx = l.toX; l.fz = l.toZ; }
      this.pose(S, b, l, X, Y, dt, now, flow);
    }
    for (const b of this.all) b.done(this.contrast);
    this.patchCell.needsUpdate = this.stickers.length > 0;
  }

  /** Bags in a bunch stand one behind another and a little apart, so that each can be seen. Only the picture changes: the rules know nothing of it. */
  private fan(S: SimState) {
    const out = S.bags.filter((b) => b.phase === 'walk');
    for (const b of S.bags) { const l = this.looks[b.id]; if (l) { l.toX = 0; l.toZ = ((b.id * 0.618) % 1) * 0.5 - 0.25; } }
    if (this.depth) return;
    for (const b of out) {
      const l = this.looks[b.id]; if (!l) continue;
      let n = 1, before = 0; for (const o of out) if (o !== b && Math.abs(o.x - b.x) < 520 && Math.abs(o.y - b.y) < 300) { n++; if (o.id < b.id) before++; }
      if (n < 2) continue;
      const p = before / (n - 1) - 0.5;
      // Steps are shuffled in depth, so that neighbours in the row are never at the same distance. Open bags keep their place: what they hold must line up.
      l.toZ = 0.02 - ((before % 2 ? Math.ceil(n / 2) + (before >> 1) : before >> 1) / (n - 1) - 0.5) * 1.0; if (!b.open) l.toX = p * Math.min(0.64, 0.24 * (n - 1));
    }
  }

  private pose(S: SimState, b: Bag, l: Look, X: number, Y: number, dt: number, now: number, flow: number) {
    const k = LOOK[b.kind], tint = this.tint(b), d = Math.min(dt, 0.05), ease = (v: number, to: number, rate: number) => v + (to - v) * (1 - Math.exp(-rate * d));
    // Short hops of the simulation (stepping on to a duck, off a ladder) are smoothed; everything else is exact.
    const jump = Math.abs(X - l.px) > 0.12 || Math.abs(Y - l.py) > 0.45;
    if (jump && Math.abs(X - l.x) < 3) { l.x = ease(l.x, X, 14); l.y = ease(l.y, Y, 14); if (Math.abs(l.x - X) + Math.abs(l.y - Y) < 0.05) { l.px = X; l.py = Y; } }
    else { l.x = l.px = X; l.y = l.py = Y; }

    l.fx = ease(l.fx, l.toX, 5); l.fz = ease(l.fz, l.toZ, 5); l.gx = l.x + l.fx;

    // Lid and item. He crouches first, the lid flings back, and the item jumps out a moment after it.
    const target = b.open ? 1 : 0;
    if (b.open !== l.wasOpen) { l.wasOpen = b.open; if (!this.calm) { l.wind = b.open ? 0.07 : 0; l.squashV += b.open ? 5 : 1.5; } }
    if (b.items.length > l.held && !this.calm) l.drop = 1;
    l.held = b.items.length; l.drop = Math.max(0, l.drop - d * 4.5);
    if (this.calm) { l.open = ease(l.open, target, 16); l.pop = ease(l.pop, target, 16); l.openV = l.popV = 0; }
    else if (l.wind > 0) { l.wind -= d; if (l.wind <= 0) { l.squashV = -5.5; l.openV = 6; } }
    else for (let i = 0; i < 2; i++) {
      const h = d / 2;
      l.openV += ((target - l.open) * 340 - l.openV * (target ? 17 : 30)) * h; l.open += l.openV * h;
      l.popV += ((target - l.pop) * (target ? 230 : 420) - l.popV * (target ? 13 : 34)) * h; l.pop += l.popV * h;
      if (l.open < 0) { if (l.openV < -2.5) l.squashV += 2.2; l.open = 0; l.openV *= -0.25; }
      if (l.pop < 0) { l.pop = 0; l.popV = 0; }
    }
    l.squashV += (-l.squash * 420 - l.squashV * 15) * d; l.squash += l.squashV * d;
    l.turn = ease(l.turn, b.open ? b.openDir : b.dir, 11);
    l.boing = ease(l.boing, 0, 5); l.dizzy = Math.max(0, l.dizzy - d);

    // Walking comes from distance covered, so it runs backwards in a rewind.
    const moving = b.phase === 'walk' && (!b.open || this.march) && b.frozen === 0, air = b.phase === 'air', stride = STRIDE[b.kind];
    const cyc = moving ? ((S.tick * PACE[b.kind]) / SUB / stride + b.id * 0.37) * Math.PI * 2 : 0, step = moving && !this.calm ? Math.abs(Math.cos(cyc)) : 0;
    const flying = b.thrown && b.thrown.up > 900 ? clamp((S.tick - b.thrown.t0) / b.thrown.ticks, 0, 1) : 0;
    const scared = air && !b.open && !flying && b.peak - b.y > 700, sulk = b.open && b.openFor > 10 * TPS, frozen = b.frozen > 0;
    const done = b.phase === 'home' ? (S.tick - b.doneAt) / HOME_TICKS : 0, gone = b.phase === 'lost' && b.lost !== 'flight' ? (S.tick - b.doneAt) / 40 : 0;
    const wantTilt = b.phase === 'climb' ? Math.sin(b.climb / 90) * 0.05 : air && !b.open ? (flying ? -b.dir * Math.sin(flying * Math.PI * 2) * 0.35 : scared ? Math.sin(now * 26 + b.id) * 0.1 : 0) : air ? Math.sin(now * 2.2 + b.id) * 0.09 : moving ? Math.sin(cyc) * 0.04 - b.dir * 0.03 : b.phase === 'carried' ? 0.35 : l.dizzy > 0 ? Math.sin(now * 7) * 0.09 : sulk ? b.openDir * -0.05 : 0;
    l.tilt = ease(l.tilt, this.calm && !flying ? 0 : wantTilt, 14);
    // Proud at the gate: two hops with his lid flapping, then in he goes.
    const hop = done ? Math.abs(Math.sin(Math.min(1, done / 0.62) * Math.PI * 2)) * (done < 0.31 ? 0.42 : 0.26) : 0, into = clamp((done - 0.6) / 0.4, 0, 1);
    l.gape = this.calm ? 0 : ease(l.gape, b.open ? 0 : done && done < 0.62 ? 0.34 : scared ? 0.3 + Math.sin(now * 30 + b.id) * 0.14 : flying ? 0.18 : 0, 18);
    const shiver = frozen && !this.calm && flow !== 0 ? Math.sin(now * 55 + b.id) * 0.008 : 0;
    const sq = clamp(l.squash + (moving && !this.calm ? Math.cos(cyc * 2) * 0.014 : 0) + (sulk ? 0.05 : 0), -0.35, 0.35);
    const z = this.zOf(b, l) + (b.phase === 'climb' ? 0.25 : 0) - into * 1.1;
    const lift = (b.phase === 'ride' ? 0.32 : 0) + (b.phase === 'float' ? -0.06 : 0) + hop;
    const scale = done ? Math.max(0.001, 1 - into * into * 0.75) * (into >= 1 ? 0.001 : 1) : gone ? Math.max(0.001, 1 - gone) : 1;
    const legH = k.leg * (1 - Math.max(0, sq) * 0.8) * scale, x = l.gx + shiver, y0 = l.y + lift + 0.02;
    set(M, x, y0 + legH + step * 0.04, z, 0, l.turn * 0.3, l.tilt, scale * (1 + sq * 0.5), scale * (1 - sq), scale * (1 + sq * 0.5));
    const edged = this.sunset && b.colour === 'cream' && !this.contrast;
    this.base[b.kind].put(M, tint); if (edged) this.rims[b.kind][0].put(M);

    // Lid: closed on top, ajar like a mouth, or thrown right back away from the item.
    const o = l.open, od = b.openDir, sway = b.open && !this.calm ? Math.sin(now * (sulk ? 1.4 : 3) + b.id) * 0.04 : 0, roll = od * (1.42 * o + sway);
    set(M2, -od * k.w * 0.52 * o, k.base + 0.012 + (k.lid * 0.75 + 0.1) * o + step * 0.012 * (1 - Math.min(1, o)), 0, 0, 0, roll).premultiply(M);
    if (l.gape > 0.005) { set(M3, 0, 0, -k.d / 2, -l.gape).multiply(M4.makeTranslation(0, 0, k.d / 2)); M2.multiply(M3); }
    this.lid[b.kind].put(M2, tint); if (edged) this.rims[b.kind][1].put(M2);

    this.face(b, l, k, tint, now, d, { o, roll, sulk, scared, frozen, air, done, flying });
    this.legs(b, l, k, now, { x, y0, z, legH, cyc, moving, air, stride, scale, scared });

    // Contact shadow on whatever is below him.
    const fy = b.phase === 'ride' || b.phase === 'float' || b.phase === 'climb' || gone ? null : this.floorAt(l.gx, l.y);
    if (fy !== null) { const h = Math.max(0, l.y + lift - fy), s = Math.max(0, 1 - h / 5) * scale; if (s > 0.05) this.shadow.put(set(M3, l.gx, fy + 0.02, z, 0, 0, 0, k.w * 1.45 * (0.55 + 0.45 * s), 1, k.d * 2.1 * (0.55 + 0.45 * s))); }
    const mark = this.marks.get(b.id);
    if (mark !== undefined) this.ring.put(set(M3, l.gx, l.y + lift + 0.06, z, 0, 0, 0, k.w * (1.04 + (this.calm ? 0 : Math.sin(now * 6) * 0.03))), C.setHex(mark));
    if (frozen) this.ice.put(set(M3, l.gx, l.y, z, 0, 0, 0, k.w * (b.open ? 1.4 : 1), topOf(b.kind) + 0.12, k.d + 0.75));
    if (l.dizzy > 0) for (let i = 0; i < 4; i++) { const a = now * 5 + (i * Math.PI) / 2; this.star.put(set(M3, l.gx + Math.cos(a) * k.w * 0.55, l.y + lift + topOf(b.kind) + 0.24 + Math.sin(a * 2) * 0.03, z + Math.sin(a) * 0.35, 0, 0, Math.sin(a) * 0.4, Math.min(1, l.dizzy * 3) * (1 + Math.sin(a) * 0.2))); }
    const st = this.stickers.length ? stickerCell(this.stickers[b.id % this.stickers.length]) : null;
    if (st && this.patch.n < MAX) { this.patchCell.setXY(this.patch.n, st[0], st[1]); this.patch.put(set(M3, k.w * 0.04, k.base * 0.44, k.d / 2 + 0.006, 0, 0, ((b.id * 0.37) % 1 - 0.5) * 0.5, k.base * 0.88).premultiply(M)); }

    this.items(b, l, k, d, now, flow, scale);
  }
  private zOf(b: Bag, l: Look) { return this.depth ? this.depth(b) : l.fz; }
  private tint(b: Bag) { const c = C2.setHex(this.sunset && b.colour === 'cream' ? 0xf4f8ff : BAG_HEX[b.colour]); if (this.contrast) { c.getHSL(HSL); c.setHSL(HSL.h, Math.min(1, HSL.s * 1.25), Math.min(0.9, HSL.l * 1.12)); } return c; }

  private face(b: Bag, l: Look, k: (typeof LOOK)[BagKind], tint: THREE.Color, now: number, d: number, f: { o: number; roll: number; sulk: boolean; scared: boolean; frozen: boolean; air: boolean; done: number; flying: number }) {
    if (now > l.nextBlink + 0.15) l.nextBlink = now + 1.6 + ((b.id * 1.3 + now) % 3);
    l.blink = Math.max(0, Math.min(1, (now - l.nextBlink) / 0.15));
    const ease = (v: number, to: number, rate: number) => v + (to - v) * (1 - Math.exp(-rate * d)), od = b.openDir;
    // How far the lids are down: sleepy trunks, a few drowsy regulars, startled when opened, cross when left.
    const own = b.kind === 'trunk' ? 0.44 : (b.id * 7) % 5 === 0 ? 0.3 : 0, shock = b.open && b.openFor < 40;
    l.lids = ease(l.lids, f.done ? 0.92 : f.frozen ? 0 : f.sulk ? 0.56 : l.dizzy > 0 ? 0.36 : f.scared || f.flying || b.open ? 0 : own, 11);
    l.wide = ease(l.wide, f.scared ? 1.26 : shock || f.frozen ? 1.18 : f.air && !b.open ? 1.12 : 1, 16);
    const shut = Math.max(l.lids, f.scared || f.frozen ? 0 : Math.sin(l.blink * Math.PI)), e = k.eye * l.wide, flat = flatten(shut), small = f.scared ? 0.7 : shock || f.frozen ? 0.82 : 1;
    let lx: number, ly: number;
    if (l.dizzy > 0) { lx = 0; ly = 0; }
    else if (f.frozen) { lx = 0.05; ly = 0; }
    else if (f.sulk) { lx = -od * 0.36; ly = -0.14; }
    // Embarrassed: a look at the item, then quick glances to see who is watching.
    else if (b.open) { const t = b.openFor / TPS; lx = t < 0.7 ? od * 0.42 : this.calm ? 0.1 : clamp(Math.sin(t * 2.6 + b.id) * 3, -1, 1) * 0.4; ly = t < 0.7 ? 0 : 0.06; }
    else if (f.scared) { lx = 0; ly = -0.42; }
    else { lx = 0.36 * l.turn; ly = f.flying ? 0.3 : this.calm ? 0 : Math.sin(now * 0.7 + b.id * 2) * 0.09; }
    const cx = Math.cos(f.roll) * lx + Math.sin(f.roll) * ly, cy = -Math.sin(f.roll) * lx + Math.cos(f.roll) * ly;
    for (const s of [-1, 1]) {
      const ex = s * k.eye * 1.02 * Math.max(1, l.wide * 0.97), ey = k.lid * 0.56, ez = k.d / 2 + 0.01, slant = -f.roll + (f.sulk ? s * 0.34 : f.done ? -s * 0.12 : 0);
      if ((b.open && !f.sulk) || f.done) this.blush.put(set(M3, s * k.eye * 2.3, ey - k.eye * 0.95, k.d / 2 + 0.012, 0, 0, 0, (k.eye / 0.125) * (b.open ? Math.min(1, b.openFor / 14) : 1)).premultiply(M2));
      if (shut >= SHUT) { this.lash.put(set(M3, ex, ey, ez, 0, 0, slant + (f.done ? Math.PI : 0), e).premultiply(M2)); continue; }
      this.eye.put(set(M3, ex, ey, ez, 0, 0, 0, e, e, e * flat).premultiply(M2));
      let px = cx, py = cy;
      if (l.dizzy > 0) { const a = now * 11 * s + s; px = Math.cos(a) * 0.34; py = Math.sin(a) * 0.34; }
      if (Math.abs(f.roll) < 0.3) py = Math.min(py, under(shut));
      // Pupils sit on the curve of the eye, so they never sink in when he looks hard to one side.
      this.pupil.put(set(M3, ex + px * e, ey + py * e, ez + (e * 0.72 * Math.sqrt(Math.max(0.2, 1 - px * px - (py * py) / 1.17)) - e * 0.12) * flat, 0, 0, 0, e * small, e * small, e * small * flat).premultiply(M2));
      // Lids hinge from above the eye as we see it, whichever way his lid is turned.
      if (shut > 0.05) this.eyelid.put(lidAt(M3, ex, ey, ez + 0.004, e, flat, hinge(shut), slant).premultiply(M2), tint);
    }
  }

  private legs(b: Bag, l: Look, k: (typeof LOOK)[BagKind], now: number, f: { x: number; y0: number; z: number; legH: number; cyc: number; moving: boolean; air: boolean; stride: number; scale: number; scared: boolean }) {
    const face = l.turn >= 0 ? 1 : -1, shoe = C.setHex(b.id % 3 === 0 ? DARK : PALE), { x, y0, z, scale } = f, sulk = b.open && b.openFor > 10 * TPS;
    for (const s of [-1, 1]) {
      const hx = x + s * k.w * 0.19 * scale, hy = y0 + f.legH + 0.03, ph = f.cyc + (s > 0 ? Math.PI : 0);
      let fx = hx, fy = y0;
      if (f.moving) { fx = x + Math.sin(ph) * f.stride * 0.25 * face; fy = y0 + Math.max(0, Math.cos(ph)) * 0.09; }
      else if (f.air) { const fast = f.scared ? 30 : 20, kick = b.open ? Math.sin(now * 4 + s) * 0.05 : Math.sin(now * fast + s * 1.6) * (f.scared ? 0.17 : 0.1); fx = x + s * 0.07 + kick; fy = y0 - 0.02 + (b.open ? 0 : Math.cos(now * fast + s * 1.6) * 0.06); }
      else if (b.phase === 'climb') { fy = y0 + (Math.sin(b.climb / 90 + (s > 0 ? Math.PI : 0)) > 0 ? 0.13 : 0); fx = x + s * 0.12; }
      else if (sulk && s === b.openDir && !this.calm) fy = y0 + Math.max(0, Math.sin(now * 7 + b.id)) * 0.045;
      const fz = z + s * 0.05, kx = (hx + fx) / 2 + face * 0.045 * scale, ky = (hy + fy) / 2 + 0.02;
      this.bone(hx, hy, z, kx, ky, fz, scale); this.bone(kx, ky, fz, fx, fy + 0.07 * scale, fz, scale);
      M3.compose(V.set(fx, fy, fz), Q.setFromAxisAngle(UP, face > 0 ? 0.25 : Math.PI - 0.25), W.setScalar(k.shoe * scale)); this.shoe.put(M3, shoe);
    }
  }
  private bone(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s: number) {
    V.set(x1 - x0, y1 - y0, z1 - z0);
    const len = V.length() || 0.001;
    Q.setFromUnitVectors(UP, V.divideScalar(len));
    this.leg.put(M3.compose(V.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Q, W.set(s, len, s)));
  }

  private items(b: Bag, l: Look, k: (typeof LOOK)[BagKind], d: number, now: number, flow: number, scale: number) {
    const two = b.items.length > 1, o = clamp(l.pop, 0, 1.25), t = Math.min(1, o), run = flow === 0 ? 0 : Math.sign(flow), size = b.kind === 'little' ? 0.62 : b.kind === 'trunk' ? 1.25 : 1;
    let ladder = false;
    if (b.items.includes('balloons')) l.room += (this.roomAt(l.x, l.y) - l.room) * (1 - Math.exp(-8 * d));
    for (let i = 0; i < b.items.length; i++) {
      const kind = b.items[i], small = Math.min(PACKED[kind] * size * this.boost, 0.9), big = kind === 'balloons' ? Math.min(b.kind === 'little' ? 0.75 : 1.05, Math.max(0.5, (l.room - k.leg - k.base) / 2.35)) : b.kind === 'little' ? 0.7 : 1, s = (small + (big - small) * o) * scale, off = two ? (i ? 0.38 : -0.38) : 0;
      // Packed: poking out of the lid, behind the handle. On the way out he hops up over the edge and lands in the base.
      const fall = i === b.items.length - 1 ? l.drop : 0, py = k.base + (k.lid - 0.04) * (1 - t) + 0.02 * t + Math.sin(t * Math.PI) * 0.3 + fall * fall * 1.1, pz = -0.09 * (1 - t);
      let rz = 0, ry = ((1 - l.turn) / 2) * Math.PI, up = 0;
      if (kind === 'balloons') { rz = Math.sin(now * 1.8 + b.id) * 0.07; up = -0.1 * (1 - t); ry = 0; }
      else if (kind === 'umbrella') { up = 0.18 * t; rz = b.open ? (b.phase === 'air' ? Math.sin(now * 2.4 + b.id) * 0.1 : -b.openDir * 0.15) : -b.dir * 0.06; }
      else if (kind === 'clock' || kind === 'cactus' || kind === 'spring') ry = l.turn * 0.12;
      else if (kind === 'fan') ry = b.openDir * 0.75 * t + l.turn * 0.35 * (1 - t);
      if (this.calm) rz *= 0.3;
      if (kind === 'clock' && b.open && b.openFor < 300) { const v = Math.abs(run) * (this.calm ? 0.3 : 1); rz += Math.sin(now * 60) * 0.07 * v; up += Math.abs(Math.sin(now * 30)) * 0.04 * v; }
      if (kind === 'magnet' && b.open) rz += Math.sin(now * 30) * 0.02 * Math.abs(run);
      if (kind === 'duck' && b.phase === 'float') {
        set(N, l.x + b.openDir * 0.12, l.y - 0.78 + (this.calm ? 0 : Math.sin(now * 2 + b.id) * 0.02), this.zOf(b, l), 0, b.openDir > 0 ? 0 : Math.PI, Math.sin(now * 1.6 + b.id) * 0.025, 1.62, 1.2, 1.35);
        this.piece.duck.put(N); continue;
      }
      if (kind === 'ladder') { ladder = this.ladder(b, l, k, Math.min(1.06, o)); if (ladder) continue; if (t > 0.5) rz = -b.openDir * 0.7; ry = 0.12; }
      set(N, off, py + up, pz, 0, ry, rz, s).premultiply(M);
      switch (kind) {
        case 'umbrella': { this.piece[`canopy${(b.id % 3) as 0 | 1 | 2}`].put(M3.copy(N).multiply(M4.makeTranslation(0, 0.72, 0))); this.piece.stick.put(N); break; }
        case 'spring': {
          const h = 0.85 * (b.open ? 1.05 + l.boing * Math.sin(now * 38) * 0.35 : 0.8);
          this.piece.coil.put(M3.copy(N).multiply(set(M4, 0, 0.06, 0, 0, 0, 0, 1, h, 1))); this.piece.springbase.put(N); this.piece.springtop.put(M3.copy(N).multiply(M4.makeTranslation(0, h + 0.08, 0))); break;
        }
        case 'fan': l.spin -= (b.open ? 24 : 1.2) * d * run; this.piece.fanstand.put(N); this.piece.blades.put(M3.copy(N).multiply(set(M4, 0, 0.92, 0, 0, 0, l.spin))); break;
        case 'balloons': this.piece.balloons.put(N); this.piece.strings.put(N); break;
        case 'clock': this.piece.clock.put(N); this.piece.bells.put(N); break;
        default: this.piece[kind].put(N);
      }
    }
    if (!ladder) this.hideLadder(l);
  }
  private hideLadder(l: Look) { if (l.ladder) { this.remove(l.ladder); l.ladder = undefined; } if (l.ramp) { this.remove(l.ramp); l.ramp = undefined; } }
  /** A ladder at work: bridging, climbing or lying flat. Slides out of him to its full length. */
  private ladder(b: Bag, l: Look, k: (typeof LOOK)[BagKind], o: number): boolean {
    const shape = b.open ? b.ladder : null;
    if (!shape) return false;
    if (l.shape !== shape) { this.hideLadder(l); l.shape = shape; }
    const make = (len: number, flat: boolean) => { const m = new THREE.Mesh(ladderGeometry(len, flat), toy); m.castShadow = m.receiveShadow = true; this.add(m); return m; }, long = Math.max(0.05, o);
    if (shape.mode === 'bridge') {
      const near = (shape.dir > 0 ? shape.x0 : shape.x1) / SUB, far = (shape.dir > 0 ? shape.x1 : shape.x0) / SUB, a = near - shape.dir * 0.12, y = shape.y / SUB + 0.045;
      l.ladder ??= make(Math.abs(far - a) + 0.12, true);
      l.ladder.position.set(a, y, 0.1); l.ladder.rotation.set(0, shape.dir > 0 ? 0 : Math.PI, 0); l.ladder.scale.set(long, 1, 1);
      const fx = l.x + b.openDir * 0.1, fy = l.y + k.leg + k.base * 0.9, dx = a - fx, dy = y - fy;
      l.ramp ??= make(1, true); l.ramp.position.set(fx, fy, 0.1); l.ramp.scale.set(Math.hypot(dx, dy), 1, 1); l.ramp.rotation.set(0, 0, Math.atan2(dy, dx));
    } else if (shape.mode === 'climb') {
      l.ladder ??= make((shape.yt - shape.yb) / SUB + 0.35, false);
      l.ladder.position.set(shape.xf / SUB + shape.d * 0.02, shape.yb / SUB, -0.05); l.ladder.rotation.set(0, 0, Math.PI / 2 - shape.d * 0.05); l.ladder.scale.set(long, 1, 1);
    } else {
      l.ladder ??= make(4, true);
      l.ladder.position.set(l.x + shape.dir * 0.5, l.y + 0.06, 0.1); l.ladder.rotation.set(0, shape.dir > 0 ? 0 : Math.PI, 0); l.ladder.scale.set(long, 1, 1);
    }
    return true;
  }
}
function starShape(): THREE.BufferGeometry {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.062 : 0.145; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(0, r); }
  return merge([paint(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), GOLD), paint(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), 0xc27a00, at(0, 0, -0.022, 0, 0, 0, 1.3, 1.3, 1))]);
}
const C2 = new THREE.Color(), HSL = { h: 0, s: 0, l: 0 };
