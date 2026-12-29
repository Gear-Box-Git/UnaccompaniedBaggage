import * as THREE from 'three';
import { SUB, type Bag, type BagColour, type BagKind, type ItemKind } from '../sim/types';
import { flatten, hinge, lashShape, lidAt, lidShape, LOOK, parts, SHUT, under, type Part } from '../render/crowd';
import { at, ball, box, cyl, merge, paint, pill, toy } from '../render/geo';
import { buildItem } from '../render/items';
import { BAG_HEX, INK } from '../render/palette';
import { tagMesh } from './tags';
import { rnd } from './time';

/** How a bag is standing and what his face is doing. Scenes set this afresh for every frame. */
export interface Pose {
  x: number; y: number; z: number; s: number;
  /** Which way he walks and leans his face: -1 left, 0 at us, 1 right. */
  turn: number;
  /** Turns all of him: 3.14 shows his back. */
  ry: number; rx: number; rz: number; sq: number;
  /** 0 is luggage, 1 is standing up. */
  legs: number;
  /** How much his legs are walking. Steps come from x unless `cyc` is given. */
  walk: number; cyc: number | null; high: number;
  /** Feet off the ground, and how hard they kick. */
  air: number; kick: number; tap: number;
  /** Lid thrown open sideways as in the game (towards -od), hinged like a mouth, or lifted like a hat. */
  open: number; od: number; gape: number; lift: number; tip: number;
  lx: number; ly: number; wide: number; left: number; right: number; brow: number; smile: number; blush: number;
  dust: number; tag: number; shown: boolean; blink: boolean;
}
const REST: Pose = { x: 0, y: 0, z: 0, s: 1, turn: 1, ry: 0, rx: 0, rz: 0, sq: 0, legs: 1, walk: 0, cyc: null, high: 1, air: 0, kick: 0, tap: 0, open: 0, od: 1, gape: 0, lift: 0, tip: 0, lx: 0, ly: 0, wide: 1, left: 0, right: 0, brow: 0, smile: 0, blush: 0, dust: 0, tag: 0, shown: true, blink: true };
const STRIDE: Record<BagKind, number> = { regular: 0.86, little: 0.5, briefcase: 0.86, trunk: 1 };

export class Puppet implements Pose {
  x = 0; y = 0; z = 0; s = 1; turn = 1; ry = 0; rx = 0; rz = 0; sq = 0; legs = 1; walk = 0; cyc: number | null = null; high = 1; air = 0; kick = 0; tap = 0;
  open = 0; od = 1; gape = 0; lift = 0; tip = 0; lx = 0; ly = 0; wide = 1; left = 0; right = 0; brow = 0; smile = 0; blush = 0; dust = 0; tag = 0; shown = true; blink = true;
  /** Where his base and lid ended up, for putting things in and on them. */
  readonly body = new THREE.Matrix4(); readonly lid = new THREE.Matrix4();
  tagNode: THREE.Object3D | null = null;
  constructor(readonly id: number, readonly kind: BagKind, readonly colour: BagColour, readonly shoes: number) {}
  get look() { return LOOK[this.kind]; }
  get tall() { const k = this.look; return this.legs * k.leg + k.base + k.lid; }
  /** Starts from a plain standing pose, then applies these. */
  set(p: Partial<Pose>): this { Object.assign(this, REST, p); return this; }
  add(p: Partial<Pose>): this { Object.assign(this, p); return this; }
  lids(v: number): this { this.left = this.right = v; return this; }
  /** Points his eyes at a place. */
  see(x: number, y: number, k = 1): this {
    const dx = x - this.x, dy = y - (this.y + this.tall * 0.8), d = Math.hypot(dx, dy, 0.8);
    this.lx = (dx / d) * k; this.ly = (dy / d) * k; return this;
  }
}

const MAX = 24, M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), ROOT = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3(), EU = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const set = (m: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => m.compose(V.set(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), W.set(sx, sy, sz));

/** The company of bags. Same shapes and materials as in the game, but every joint is free to act. */
export class Cast extends THREE.Group {
  readonly all: Puppet[] = [];
  private bags = {} as Record<BagKind, Record<Part, THREE.InstancedMesh>>;
  private eye: THREE.InstancedMesh; private pupil: THREE.InstancedMesh; private eyelid: THREE.InstancedMesh; private lash: THREE.InstancedMesh; private leg: THREE.InstancedMesh; private shoe: THREE.InstancedMesh; private blushes: THREE.InstancedMesh; private dusts: THREE.InstancedMesh;
  private holds: { p: Puppet; node: THREE.Object3D; s: number; x: number; y: number; rz: number; onLid: boolean }[] = [];
  private spare: { m: THREE.Matrix4; e: number; lx: number; ly: number; shut: number; tint: number }[] = [];

  constructor() {
    super();
    this.eye = this.inst(paint(ball(1, 20), 0xffffff, at(0, 0, 0, 0, 0, 0, 1, 1.08, 0.72)), false, MAX * 2);
    this.pupil = this.inst(merge([paint(ball(0.48, 14), 0x0c0a12, at(0, 0, 0, 0, 0, 0, 1, 1.15, 0.5)), paint(ball(0.13, 8), 0xffffff, at(-0.14, 0.24, 0.2))]), false, MAX * 2);
    this.eyelid = this.inst(lidShape(), true, MAX * 4); this.lash = this.inst(lashShape(), false, MAX * 2);
    this.lash.castShadow = false;
    this.leg = this.inst(paint(pill(0.036, 0.94, 8), INK), false, MAX * 4);
    this.shoe = this.inst(merge([paint(ball(0.115, 16), 0xffffff, at(0.035, 0.06, 0, 0, 0, 0, 1.35, 0.62, 0.92)), paint(cyl(0.05, 0.06, 0.045, 10), 0xffffff, at(-0.02, 0.11, 0))]), true, MAX * 2);
    this.blushes = this.inst(paint(ball(0.07, 12), 0xff6f83, at(0, 0, 0, 0, 0, 0, 1.3, 0.8, 0.2)), false, MAX * 2);
    this.dusts = this.inst(paint(box(1, 1, 1, 0.3, 2), 0x9a93a8), false, MAX);
  }
  private inst(g: THREE.BufferGeometry, tint: boolean, max: number) {
    const i = new THREE.InstancedMesh(g, toy, max);
    i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.count = 0;
    if (tint) i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.add(i); return i;
  }
  bag(kind: BagKind, colour: BagColour, opts: { tag?: number; dark?: boolean } = {}): Puppet {
    if (!this.bags[kind]) { const p = parts(kind); this.bags[kind] = {} as Record<Part, THREE.InstancedMesh>; for (const n of Object.keys(p) as Part[]) this.bags[kind][n] = this.inst(p[n], n === 'lid' || n === 'base', MAX); }
    const b = new Puppet(this.all.length, kind, colour, opts.dark ? 0x2a2230 : 0xf6f3ee); this.all.push(b);
    if (opts.tag !== undefined) { b.tagNode = tagMesh(opts.tag); this.add(b.tagNode); }
    return b;
  }
  /** Gives him a thing to hold: standing in his base, or poking out of his lid. Call every frame. */
  hold(p: Puppet, node: THREE.Object3D, s: number, x = 0, y = 0, rz = 0, onLid = false) { this.holds.push({ p, node, s, x, y, rz, onLid }); }
  /** Makes an item once, to be held or placed. */
  item(kind: ItemKind, variant = 0) { const n = buildItem(kind, variant); n.visible = false; this.add(n); return n; }
  /** Eyes on something that is not a bag. Call every frame. */
  eyes(m: THREE.Matrix4, e: number, lx: number, ly: number, shut: number, tint: number) { this.spare.push({ m: m.clone(), e, lx, ly, shut, tint }); }

  update(t: number) {
    const n = { regular: 0, little: 0, briefcase: 0, trunk: 0 } as Record<BagKind, number>;
    let eyes = 0, lids = 0, lashes = 0, legs = 0, shoes = 0, blush = 0, dust = 0;
    const eyelid = (m: THREE.Matrix4, x: number, y: number, z: number, e: number, flat: number, rx: number, rz: number, tint: number) => { lidAt(M3, x, y, z, e, flat, rx, rz).premultiply(m); this.eyelid.setMatrixAt(lids, M3); this.eyelid.setColorAt(lids++, C.setHex(tint)); };
    // One eye with its lids. Shut, it is nothing but a dark curve: sagging in sleep, arched when he is happy.
    const eyeAt = (m: THREE.Matrix4, x: number, y: number, z: number, e: number, cx: number, cy: number, shut: number, tint: number, s = 0, brow = 0, smile = 0, happy = false) => {
      if (shut >= SHUT || shut + smile * 0.5 >= 0.74) { set(M3, x, y, z, 0, 0, s * brow + (happy ? Math.PI : 0), e).premultiply(m); this.lash.setMatrixAt(lashes++, M3); return; }
      const flat = flatten(Math.max(shut, smile * 0.6));
      set(M3, x, y, z, 0, 0, 0, e, e, e * flat).premultiply(m); this.eye.setMatrixAt(eyes, M3);
      set(M3, x + cx * e, y + Math.min(cy, under(shut)) * e, z + e * 0.6 * flat, 0, 0, 0, e, e * (1 - shut * 0.3), e * flat).premultiply(m); this.pupil.setMatrixAt(eyes++, M3);
      if (shut > 0.05) eyelid(m, x, y, z + 0.004, e, flat, hinge(shut), s * brow, tint);
      if (smile > 0.03) eyelid(m, x, y, z + 0.003, e, flat, Math.PI + 1.15 - smile * 0.95, s * 0.12, tint);
    };
    const bone = (a: THREE.Vector3, b: THREE.Vector3, s: number) => {
      V.subVectors(b, a); const len = V.length() || 0.001; Q.setFromUnitVectors(UP, V.divideScalar(len));
      M3.compose(P.addVectors(a, b).multiplyScalar(0.5), Q, W.set(s, len, s)); this.leg.setMatrixAt(legs++, M3);
    };
    for (const b of this.all) {
      if (b.tagNode) b.tagNode.visible = b.shown;
      if (!b.shown) continue;
      const k = b.look, i = n[b.kind]++, mesh = this.bags[b.kind], tint = BAG_HEX[b.colour], stride = STRIDE[b.kind], cyc = (b.cyc ?? b.x / stride + b.id * 0.37) * Math.PI * 2;
      const face = b.turn >= 0 ? 1 : -1, w = b.walk, up = Math.max(0, b.legs), legH = k.leg * up * (1 - Math.max(0, b.sq) * 0.8);
      set(ROOT, b.x, b.y + 0.01, b.z, 0, b.ry, 0, b.s);
      set(M, 0, legH + Math.abs(Math.cos(cyc)) * 0.035 * w, 0, b.rx, b.turn * 0.3, b.rz + Math.sin(cyc) * 0.035 * w, 1 + b.sq * 0.5, 1 - b.sq, 1 + b.sq * 0.5).premultiply(ROOT);
      b.body.copy(M); mesh.base.setMatrixAt(i, M); mesh.baseTrim.setMatrixAt(i, M); mesh.base.setColorAt(i, C.setHex(tint));

      const o = b.open, px = -b.od * k.w * 0.52 * o, py = k.base + 0.012 + (k.lid * 0.75 + 0.1) * o + b.lift;
      set(M2, px, py, 0, 0, 0, b.od * 1.42 * o + b.tip);
      if (b.gape) { M3.makeTranslation(0, 0, k.d / 2).premultiply(M.makeRotationX(-b.gape)).premultiply(ROOT.makeTranslation(0, 0, -k.d / 2)); M2.multiply(M3); }
      M2.premultiply(b.body); b.lid.copy(M2);
      mesh.lid.setMatrixAt(i, M2); mesh.lidTrim.setMatrixAt(i, M2); mesh.lid.setColorAt(i, C.setHex(tint));
      if (b.dust > 0.01) { set(M3, 0, k.lid + 0.005, 0, 0, 0, 0, k.w * 0.93, 0.05 * b.dust + 0.001, k.d * 0.92).premultiply(M2); this.dusts.setMatrixAt(dust++, M3); }

      const e = k.eye * b.wide, r = b.od * 1.42 * o, lx = b.lx * 0.4, ly = b.ly * 0.4, cx = Math.cos(r) * lx + Math.sin(r) * ly, cy = -Math.sin(r) * lx + Math.cos(r) * ly;
      const q = t + rnd(b.id) * 4, every = 2.4 + rnd(b.id + 9) * 1.8, bl = b.blink ? Math.max(0, 1 - Math.abs((q % every) - 0.09) / 0.09) : 0;
      for (const s of [-1, 1]) {
        const ex = s * k.eye * 1.02 * Math.max(1, b.wide * 0.97), ey = k.lid * 0.56, ez = k.d / 2 + 0.01, shut = Math.max(s < 0 ? b.left : b.right, bl);
        eyeAt(M2, ex, ey, ez, e, cx, cy, shut, tint, s, b.brow, b.smile, b.smile > 0.3 || b.blush > 0.3);
        if (b.blush > 0.03) { set(M3, s * k.eye * 2.35, ey - k.eye * 0.95, k.d / 2 + 0.012, 0, 0, 0, (k.eye / 0.125) * b.blush).premultiply(M2); this.blushes.setMatrixAt(blush++, M3); }
      }
      if (b.tagNode) { set(M3, -k.w * 0.4, k.base * 0.72, k.d / 2 + 0.05, 0, 0, -0.12 + b.tag + Math.sin(cyc) * 0.16 * w, k.w * 0.34).premultiply(b.body); M3.decompose(b.tagNode.position, b.tagNode.quaternion, b.tagNode.scale); }

      if (up > 0.04) {
        set(ROOT, b.x, b.y + 0.01, b.z, 0, b.ry, 0, b.s);
        for (const s of [-1, 1]) {
          const ph = cyc + (s > 0 ? Math.PI : 0), hip = new THREE.Vector3(s * k.w * 0.19, 0.03, 0).applyMatrix4(b.body);
          const flail = Math.sin(t * 17 + s * 1.6 + b.id), step = Math.sin(ph) * stride * 0.25 * face;
          const foot = new THREE.Vector3(s * k.w * 0.19 * (1 - w) + step * w, Math.max(0, Math.cos(ph)) * 0.09 * w * b.high + (s > 0 ? b.tap * 0.07 : 0), s * 0.05).applyMatrix4(ROOT);
          const drop = new THREE.Vector3(hip.x + s * 0.03 + flail * 0.12 * b.kick * b.s, hip.y - (k.leg * up + 0.03) * b.s + Math.cos(t * 17 + s * 1.6 + b.id) * 0.05 * b.kick, hip.z + 0.03 * s);
          foot.lerp(drop, b.air);
          const knee = hip.clone().add(foot).multiplyScalar(0.5); knee.x += face * 0.045 * b.s * up; knee.y += 0.02;
          const ankle = foot.clone(); ankle.y += 0.07 * up * b.s;
          bone(hip, knee, b.s); bone(knee, ankle, b.s);
          set(M3, foot.x, foot.y, foot.z, 0, b.ry - Math.PI / 2 + b.turn * (Math.PI / 2 + 0.25), 0, k.shoe * b.s * Math.min(1.1, up)); this.shoe.setMatrixAt(shoes, M3); this.shoe.setColorAt(shoes++, C.setHex(b.shoes));
        }
      }
    }
    for (const f of this.spare) for (const s of [-1, 1]) {
      eyeAt(f.m, s * f.e * 1.02, 0, 0, f.e, f.lx * 0.4, f.ly * 0.4, f.shut, f.tint);
    }
    for (const h of this.holds) { const k = h.p.look; set(M3, h.x, h.onLid ? k.lid - 0.05 + h.y : k.base + 0.02 + h.y, h.onLid ? -0.08 : 0, 0, 0, h.rz, h.s).premultiply(h.onLid ? h.p.lid : h.p.body); M3.decompose(h.node.position, h.node.quaternion, h.node.scale); h.node.visible = h.p.shown && h.s > 0.01; }
    this.holds.length = this.spare.length = 0;
    const done = (m: THREE.InstancedMesh, count: number) => { m.count = count; m.visible = count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
    for (const k of Object.keys(this.bags) as BagKind[]) for (const p of Object.values(this.bags[k])) done(p, n[k]);
    done(this.eye, eyes); done(this.pupil, eyes); done(this.eyelid, lids); done(this.lash, lashes); done(this.leg, legs); done(this.shoe, shoes); done(this.blushes, blush); done(this.dusts, dust);
  }
  /** The company as the rules would see it, so footsteps and other sounds work as they do in a level. */
  asBags(): Bag[] {
    return this.all.map((b) => ({ id: b.id, kind: b.kind, colour: b.colour, phase: !b.shown ? 'queue' : b.air > 0.5 ? 'air' : 'walk', x: Math.round(b.x * SUB), y: Math.round(b.y * SUB), vy: 0, dir: b.turn < 0 ? -1 : 1, items: [], open: b.walk < 0.3 || b.open > 0.5, openDir: 1, openFor: 0, peak: 0, frozen: 0, ladder: null, thrown: null, host: -1, climb: 0, on: -1, timer: 0, slide: 0, lost: null, doneAt: 0 }));
  }
}
