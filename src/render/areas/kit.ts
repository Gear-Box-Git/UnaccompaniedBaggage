import * as THREE from 'three';
import type { Level } from '../../sim/level';
import type { SimState } from '../../sim/types';
import { at, ball, blend, box, cyl, matte, merge, mesh, paint, ramp, seeded, toy } from '../geo';
import type { Theme } from '../themes';

export interface Backdrop extends THREE.Group { floorY: number; update?(S: SimState, now: number, dt: number, calm: boolean): void }
type G = THREE.BufferGeometry;
export const flat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const PAD = 22;
export const wrap = (v: number, n: number) => ((v % n) + n) % n;
const X = new THREE.Matrix4();

/** Tools for painting what is behind a level: everything ends up in a few merged meshes. */
export class Kit {
  readonly g = new THREE.Group() as Backdrop;
  readonly rnd: () => number;
  /** Far wall, floor of the hall, and the height most bags walk at. */
  back = -3.3; floorY = -1.6; deck: number;
  /** Dull things that only catch shadows, glossy ones that also cast them, and things that glow. */
  dull: G[] = []; gloss: G[] = []; glow: G[] = [];
  /** Stretches of floor with room behind them for furniture. */
  readonly perches: { x0: number; x1: number; y: number; room: number }[] = [];
  readonly voids: { x0: number; x1: number }[] = [];
  readonly W: number; readonly H: number;
  constructor(readonly L: Level, readonly T: Theme) {
    this.rnd = seeded(L.def.id); this.W = L.w; this.H = L.h; this.g.floorY = this.floorY;
    const solid = (c: number, r: number) => r >= 0 && r < L.h && c >= 0 && c < L.w && L.cells[r * L.w + c] !== 0, count = new Map<number, number>();
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (!solid(c, r) || solid(c, r + 1)) continue;
      const roomAt = (x: number) => { let k = 1; while (k < 7 && !solid(x, r + k + 1)) k++; return k; };
      let e = c, room = roomAt(c); while (solid(e + 1, r) && !solid(e + 1, r + 1) && Math.min(room, 3) <= roomAt(e + 1)) { e++; room = Math.min(room, roomAt(e)); }
      count.set(r + 1, (count.get(r + 1) ?? 0) + e + 1 - c);
      if (room >= 2) this.perches.push({ x0: c, x1: e + 1, y: r + 1, room }); c = e;
    }
    this.deck = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
    const wet = (x: number) => L.def.water?.some((w) => x >= w.x && x < w.x + w.w);
    for (let c = 0, run = -1; c <= L.w; c++) { let open = c < L.w && !wet(c + 0.5); for (let r = 0; r < L.h && open; r++) open = !solid(c, r); if (open && run < 0) run = c; if (!open && run >= 0) { this.voids.push({ x0: run, x1: c }); run = -1; } }
  }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.rnd() * a.length) % a.length]; }
  between(a: number, b: number) { return a + (b - a) * this.rnd(); }
  /** Washes a colour towards the wall so that it stays behind the players. */
  pale(c: number, k = 0.55) { return blend(c, blend(this.T.wall, this.T.wallTop, 0.6), k); }
  put(to: G[], parts: G[], x: number, y: number, z: number, s = 1, ry = 0, rz = 0) { X.copy(at(x, y, z, 0, ry, rz, s)); for (const p of parts) to.push(p.applyMatrix4(X)); }
  /** Finished backdrop: at most three draw calls plus whatever moves. */
  done(update?: Backdrop['update']): Backdrop {
    if (this.dull.length) this.g.add(mesh(merge(this.dull), matte, false));
    if (this.gloss.length) this.g.add(mesh(merge(this.gloss), toy));
    if (this.glow.length) this.g.add(new THREE.Mesh(merge(this.glow), flat));
    this.dull = []; this.gloss = []; this.glow = []; this.g.update = update; return this.g;
  }

  floor(z1 = 16) {
    const { T, W, back } = this; this.dull.push(paint(new THREE.PlaneGeometry(W + PAD * 2, z1 - back, 1, 1), T.floor, at(W / 2, this.floorY, (z1 + back) / 2, -Math.PI / 2)));
    this.dull.push(paint(box(W + PAD * 2, 0.42, 0.14, 0.04, 1), T.skirting, at(W / 2, this.floorY + 0.2, back + 0.07)));
  }
  /** A wall with real window openings, frames around them, and evening sky some way behind. */
  wall(rows: { y: number; h: number }[], w: number, gap: number, off: number, o: { bars?: number; transom?: number; clouds?: boolean } = {}) {
    const { T, W, back } = this, x0 = -PAD, x1 = W + PAD, y0 = this.floorY, y1 = this.H + 14, step = w + gap, g = this.dull;
    const piece = (xa: number, xb: number, ya: number, yb: number) => { if (xb > xa && yb > ya) g.push(ramp(new THREE.PlaneGeometry(xb - xa, yb - ya), T.wall, T.wallTop, y0, y0 + 13, at((xa + xb) / 2, (ya + yb) / 2, back))); };
    let y = y0;
    for (const r of rows) {
      if (r.y > y1) break;
      piece(x0, x1, y, r.y); y = r.y + r.h;
      let x = x0;
      for (let a = x0 + wrap(off, step) + 0.2; a + w < x1; a += step) {
        piece(x, a, r.y, y); x = a + w;
        const f = (fx: number, fy: number, fw: number, fh: number, d = 0.26) => this.gloss.push(paint(box(fw, fh, d, 0.035, 1), T.frame, at(a + fx, r.y + fy, back + 0.05)));
        f(w / 2, 0, w + 0.3, 0.16, 0.44); f(w / 2, r.h, w + 0.14, 0.14); f(0, r.h / 2, 0.14, r.h); f(w, r.h / 2, 0.14, r.h);
        for (let i = 1; i < (o.bars ?? 2); i++) f((w * i) / (o.bars ?? 2), r.h / 2, 0.09, r.h, 0.18);
        if (o.transom) f(w / 2, r.h * o.transom, w, 0.09, 0.18);
      }
      piece(x, x1, r.y, y);
    }
    piece(x0, x1, y, y1);
    if (rows.length) this.sky(rows[0].y - 4, Math.min(y1, rows[rows.length - 1].y + rows[rows.length - 1].h + 4), back - 2.4, o.clouds ?? true);
  }
  /** The glow outside, with soft clouds. */
  sky(y0: number, y1: number, z: number, clouds: boolean) {
    const { T, W } = this, c = blend(T.glassTop, 0xffffff, 0.22);
    this.glow.push(ramp(new THREE.PlaneGeometry(W + PAD * 2 + 16, y1 - y0), T.glass, T.glassTop, y0 + 3, y1 - 3, at(W / 2, (y0 + y1) / 2, z)));
    if (clouds) for (let x = -PAD; x < W + PAD; x += this.between(4, 8)) this.puff(x, this.between(y0 + 5, y1 - 3), z + 0.3, this.between(0.7, 1.3), c);
  }
  puff(x: number, y: number, z: number, s: number, c: number, to = this.glow) { for (const [dx, dy, r] of [[-1.1, 0, 0.62], [-0.35, 0.28, 0.85], [0.5, 0.16, 0.74], [1.2, -0.04, 0.5]]) to.push(paint(ball(r * s, 14), c, at(x + dx * s, y + dy * s, z, 0, 0, 0, 1, 0.72, 0.12))); }

  /** Lost Property bins under every drop: whoever falls lands softly in here. */
  bins(red = 0xd92f22) {
    const cols = [0x86d3c6, 0xf08aa0, 0xf6dfae], b = this.gloss;
    for (const { x0, x1 } of this.voids) {
      const n = Math.max(1, Math.round((x1 - x0) / 1.4));
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) * (x1 - x0)) / n, bw = Math.min(1.25, (x1 - x0) / n - 0.12);
        b.push(paint(box(bw, 0.95, 1.1, 0.06, 2), red, at(x, this.floorY + 0.48, 0)));
        for (let j = 0; j < 9; j++) b.push(paint(ball(0.2 + ((j * 7) % 3) * 0.035, 12), cols[(j + i) % 3], at(x + (((j * 0.37 + i * 0.2) % 1) - 0.5) * (bw - 0.3), this.floorY + 1 + ((j * 5) % 4) * 0.05, ((j * 0.61) % 1) * 0.7 - 0.3)));
      }
    }
  }
  /** Calls back for spots along the floors with `w` units free, away from the hatch and gate. */
  along(w: number, chance: number, f: (x: number, y: number, room: number) => void, need = 2) {
    const { hatch, gate } = this.L.def;
    for (const p of this.perches) {
      if (p.room < need) continue;
      for (let x = p.x0 + w / 2 + 0.2 + this.rnd(); x < p.x1 - w / 2 - 0.1; x += w + 0.3 + this.rnd() * 0.8) {
        const hit = [hatch, gate].some((d) => Math.abs(d.x - x) < w / 2 + 1.1 && d.y > p.y - 1 && d.y < p.y + 3);
        if (!hit && this.rnd() < chance) f(x, p.y, p.room);
      }
    }
  }

  /* ---- furniture used in more than one place, standing on y=0 ---- */
  plant(h = 1): G[] {
    const c = this.pale(0x3a9a5a, 0.5), d = this.pale(0x2b7f4a, 0.52), gs = [paint(cyl(0.2, 0.42, 0.27, 16), this.pale(0xd9622b, 0.5), at(0, 0.21, 0))];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 0.34 + (i % 3) * 0.12; gs.push(paint(ball(l, 10), i % 2 ? c : d, at(Math.sin(a) * 0.24, 0.62 + (i % 4) * 0.17 * h, Math.cos(a) * 0.16, 0, 0, -Math.sin(a) * 0.75, 0.28, 1.05, 0.2))); }
    return gs;
  }
  /** Rope or belt barrier with n posts, a unit apart. */
  barrier(n: number, colour: number): G[] {
    const gs: G[] = [], post = this.pale(0x6b7488, 0.4), band = this.pale(colour, 0.4);
    for (let i = 0; i < n; i++) { const x = i - (n - 1) / 2; gs.push(paint(cyl(0.045, 0.95, 0.045, 10), post, at(x, 0.48, 0)), paint(cyl(0.18, 0.06, 0.15, 14), post, at(x, 0.03, 0)), paint(ball(0.075, 10), post, at(x, 0.97, 0))); if (i) gs.push(paint(box(1, 0.13, 0.03, 0.01, 1), band, at(x - 0.5, 0.83, 0))); }
    return gs;
  }
  /** A hanging panel with a little picture on it. */
  panel(pic: 'bag' | 'plane' | 'arrow' | 'cup' | 'gift', w: number, bg: number, fg: number, hang: number): G[] {
    const h = 0.72, z = 0.07, gs = [paint(box(w, h, 0.12, 0.08, 2), bg, at(0, 0, 0)), ...[-1, 1].map((s) => paint(cyl(0.022, hang, 0.022, 6), bg, at(s * w * 0.36, h / 2 + hang / 2, 0)))], x = -w / 2 + 0.5;
    const add = (...p: G[]) => gs.push(...p);
    if (pic === 'bag') add(paint(box(0.44, 0.3, 0.03, 0.06, 2), fg, at(x, -0.04, z)), paint(new THREE.TorusGeometry(0.1, 0.03, 6, 14, Math.PI), fg, at(x, 0.11, z)));
    if (pic === 'plane') add(paint(box(0.5, 0.1, 0.03, 0.04, 2), fg, at(x, 0, z, 0, 0, 0.3)), paint(box(0.1, 0.44, 0.03, 0.03, 1), fg, at(x, 0, z, 0, 0, 0.75)), paint(box(0.07, 0.2, 0.03, 0.02, 1), fg, at(x - 0.21, -0.07, z, 0, 0, 0.75)));
    if (pic === 'arrow') add(paint(box(0.34, 0.09, 0.03, 0.03, 1), fg, at(x, 0, z)), ...[1, -1].map((s) => paint(box(0.24, 0.09, 0.03, 0.03, 1), fg, at(x + 0.12, s * 0.07, z, 0, 0, -s * 0.78))));
    if (pic === 'cup') add(paint(cyl(0.16, 0.24, 0.12, 14), fg, at(x, -0.03, z, 0, 0, 0, 1, 1, 0.2)), paint(new THREE.TorusGeometry(0.08, 0.025, 6, 14), fg, at(x + 0.18, -0.01, z)));
    if (pic === 'gift') add(paint(box(0.4, 0.3, 0.03, 0.03, 1), fg, at(x, -0.05, z)), ...[-1, 1].map((s) => paint(new THREE.TorusGeometry(0.075, 0.026, 6, 14), fg, at(x + s * 0.08, 0.16, z))));
    // Pretend lettering: rounded bars, so nothing needs translating.
    let bx = x + 0.45; for (let i = 0; bx < w / 2 - 0.35 && i < 5; i++) { const l = Math.min(w / 2 - 0.2 - bx, 0.28 + ((i * 7 + Math.round(w * 10)) % 5) * 0.12); add(paint(box(l, 0.13, 0.03, 0.06, 2), fg, at(bx + l / 2, i % 2 ? 0 : 0, z))); bx += l + 0.12; }
    return gs;
  }
}
/** An instanced mesh for things that drift about in the background. */
export function movers(g: G, n: number, m: THREE.Material, cast = false): THREE.InstancedMesh { const i = new THREE.InstancedMesh(g, m, n); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.frustumCulled = false; i.castShadow = cast; return i; }
