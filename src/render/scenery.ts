import * as THREE from 'three';
import { Cell, type Level } from '../sim/level';
import { SUB, TPS, type SimState } from '../sim/types';
import { surfaceAt, windOn } from '../sim/sim';
import { gateSize } from './framing';
import { at, ball, blob, box, cyl, matte, merge, mesh, metal, paint, pill, shade, toy, tube } from './geo';
import { THEMES, type Theme } from './themes';
import { deskPanel } from './areas/desk';
import { buildBackdrop, type Backdrop } from './backdrops';
import { Pool } from './water';

const DEPTH = 1.9, FRONT = 0.85, ZC = FRONT - DEPTH / 2, INK = 0x1d1a26, YELLOW = 0xffcf1f;
/** Everything that shows the wind blows behind the hatch, the gate and the bags. */
const WIND = -1.12;

/** A flat label drawn once to a texture. */
export function sign(text: string, w: number, h: number, bg: string, fg: string, size = 0.62): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = Math.round(w * 200); c.height = Math.round(h * 200);
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let px = c.height * size; g.font = `800 ${px}px "Rubik Variable", Arial, sans-serif`;
  const m = g.measureText(text).width; if (m > c.width * 0.9) { px *= (c.width * 0.9) / m; g.font = `800 ${px}px "Rubik Variable", Arial, sans-serif`; }
  g.fillText(text, c.width / 2, c.height / 2 + px * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
/** A fat arrowhead pointing right, about a third of a unit tall. The one shape that means "this way" everywhere. */
export const chevron = (k = 1, t = 0.09) => merge([1, -1].map((s) => paint(box(0.24 * k, t * k, 0.04, 0.02, 1), 0xffffff, at(0, s * 0.072 * k, 0, 0, 0, -s * 0.72))));

interface Belt { x0: number; x1: number; y: number; v: number; slats: number; signs: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Color(), FWD = new THREE.Vector3(0, 0, 1);
const place = (x: number, y: number, z: number, rz = 0, sx = 1, sy = sx, sz = sx) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(FWD, rz), W.set(sx, sy, sz));
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Everything in a level that is not a bag: floors, belts, gate, water, blocks, doors, dogs, wind. */
export class Scenery extends THREE.Group {
  readonly theme: Theme;
  readonly backdrop: Backdrop;
  /** Water, drawn after everything else so that it can mirror it. */
  readonly overlay = new THREE.Scene();
  private still: THREE.BufferGeometry[] = []; private dull: THREE.BufferGeometry[] = [];
  private belts: Belt[] = []; private slat: THREE.InstancedMesh | null = null; private signs: THREE.InstancedMesh | null = null; private lastTick = -1;
  private pools: { pool: Pool; marks: THREE.InstancedMesh | null; i: number }[] = [];
  private blocks: THREE.Mesh[] = [];
  private doorMeshes: { node: THREE.Mesh; lamp: THREE.Mesh; y: number; h: number; k: number }[] = [];
  private dogNodes: ReturnType<typeof buildDog>[] = [];
  private winds: { streaks: THREE.InstancedMesh; arrows: THREE.InstancedMesh; zone: THREE.LineSegments; sock: THREE.Mesh; i: number; k: number }[] = [];
  private hatchFlap: THREE.Object3D; private gateGlow: THREE.Mesh; private gateBeacon: THREE.Mesh; private hatchLamp: THREE.Mesh;
  private veil: THREE.Mesh;
  hatchKick = 0; gateKick = 0;
  calm = false;

  constructor(readonly L: Level, gateName: string) {
    super();
    const T = (this.theme = THEMES[L.def.area]);
    this.backdrop = buildBackdrop(L, T); this.add(this.backdrop);
    if (this.backdrop.userData.sheet) this.overlay.add(this.backdrop.userData.sheet);
    this.floors(T);
    const h = this.hatch(T); this.hatchFlap = h.flap; this.hatchLamp = h.lamp;
    const g = L.def.area === 'hold' ? this.seat() : this.gate(gateName); this.gateGlow = g.glow; this.gateBeacon = g.beacon;
    L.def.water?.forEach((_, i) => this.water(i));
    L.def.blocks?.forEach((b) => this.blocks.push(this.addTo(buildBlock(b.kind))));
    L.def.doors?.forEach((d) => this.door(d.x + 0.5, d.y, d.h));
    L.def.dogs?.forEach((d) => { const n = buildDog(); this.add(n.root); n.basket.position.set(d.x, d.y, -0.1); this.add(n.basket); this.dogNodes.push(n); });
    L.def.winds?.forEach((_, i) => this.wind(i));
    this.moving();
    if (this.still.length) this.add(mesh(merge(this.still), toy));
    if (this.dull.length) this.add(mesh(merge(this.dull), matte, false));
    this.still = []; this.dull = [];
    // High contrast lays a pale veil between the background and the level.
    const drape = merge([paint(new THREE.PlaneGeometry(400, 200), 0xffffff), paint(new THREE.PlaneGeometry(400, 24), 0xffffff, at(0, this.backdrop.floorY + 0.03 - L.h / 2, 12, -Math.PI / 2))]);
    this.veil = new THREE.Mesh(drape, new THREE.MeshBasicMaterial({ color: T.backdrop === 'roof' ? 0xffd9c8 : T.wallTop, transparent: true, opacity: 0.74, depthWrite: false }));
    this.veil.position.set(L.w / 2, L.h / 2, -1.35); this.veil.visible = false; this.add(this.veil);
  }
  setContrast(on: boolean) { this.veil.visible = on; }
  private addTo<T extends THREE.Object3D>(o: T): T { this.add(o); return o; }

  private floors(T: Theme) {
    const { L, still: gs, dull } = this;
    const cell = (c: number, r: number) => (c < 0 || c >= L.w || r < 0 || r >= L.h ? Cell.Empty : (L.cells[r * L.w + c] as Cell));
    const hard = (c: number, r: number) => { const k = cell(c, r); return k !== Cell.Empty && k !== Cell.Vent; }, clear = (c: number, r: number) => !hard(c, r);
    for (let r = 0; r < L.h; r++) {
      // Tops: one run per stretch of the same belt speed.
      for (let c = 0; c < L.w; c++) {
        if (!hard(c, r) || !clear(c, r + 1)) continue;
        const v = L.belt[r * L.w + c]; let e = c;
        while (e + 1 < L.w && hard(e + 1, r) && clear(e + 1, r + 1) && L.belt[r * L.w + e + 1] === v) e++;
        this.deck(c, e + 1, r + 1, v, T, c > 0 && clear(c - 1, r), e + 1 < L.w && clear(e + 1, r));
        c = e;
      }
      // Bodies: rounded slabs with a lip and a coloured beam where the top is open.
      for (let c = 0; c < L.w; c++) {
        if (!hard(c, r)) continue;
        const top = clear(c, r + 1); let e = c;
        while (e + 1 < L.w && hard(e + 1, r) && clear(e + 1, r + 1) === top) e++;
        const w = e + 1 - c, x = c + w / 2;
        if (top) {
          let under = false; for (let i = c; i <= e; i++) under ||= hard(i, r - 1);
          gs.push(paint(box(w - 0.01, 0.34, DEPTH, 0.06), T.edge, at(x, r + 0.8, ZC)), paint(box(w - 0.02, 0.24, DEPTH - 0.08, 0.04, 2), T.beam, at(x, r + 0.53, ZC)));
          if (under) gs.push(paint(box(w - 0.04, 0.46, DEPTH - 0.16, 0.02, 1), T.fill, at(x, r + 0.23, ZC)));
          else gs.push(paint(box(w - 0.12, 0.16, DEPTH - 0.36, 0.03, 1), T.fillTrim, at(x, r + 0.37, ZC)));
        } else gs.push(paint(box(w - 0.04, 1.02, DEPTH - 0.16, 0.02, 1), T.fill, at(x, r + 0.5, ZC)));
        c = e;
      }
    }
    // Raised panels keep big solid masses from looking flat.
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (!hard(c, r) || clear(c, r + 1) || (c + (r >> 1)) % 2 || !hard(c + 1, r) || clear(c + 1, r + 1) || r % 2) continue;
      const tall = hard(c, r + 1) && !clear(c, r + 2) && hard(c + 1, r + 1) && !clear(c + 1, r + 2) ? 2 : 1;
      if (T.backdrop === 'terminal') { gs.push(...deskPanel((c >> 1) + r * 2 + L.def.id.charCodeAt(L.def.id.length - 1), c + 1, r + tall / 2, FRONT - 0.075, tall === 2, T)); continue; }
      gs.push(paint(box(1.78, tall - 0.22, 0.06, 0.05, 2), T.fillTrim, at(c + 1, r + tall / 2, FRONT - 0.075)), paint(box(1.66, tall - 0.34, 0.06, 0.05, 2), T.fill, at(c + 1, r + tall / 2, FRONT - 0.055)));
    }
    // Whatever stands on the bottom row reaches down to the floor of the hall.
    for (let c = 0; c < L.w; c++) {
      if (!hard(c, 0)) continue; let e = c; while (e + 1 < L.w && hard(e + 1, 0)) e++;
      const w = e + 1 - c, x = c + w / 2, h = -this.backdrop.floorY; gs.push(paint(box(w - 0.04, h + 0.1, DEPTH - 0.16, 0.02, 1), T.fill, at(x, 0.05 - h / 2, ZC)), paint(box(w + 0.02, 0.42, DEPTH - 0.06, 0.05, 1), T.fillTrim, at(x, 0.21 - h, ZC)));
      c = e;
    }
    this.pillars(T, hard, cell);
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (cell(c, r) === Cell.Vent) this.vent(c, r, hard(c - 1, r) && hard(c + 1, r) && clear(c, r + 1));
      if (cell(c, r) === Cell.Kerb) for (const s of [-1, 1]) if (cell(c + s, r) === Cell.Empty && cell(c, r + 1) === Cell.Empty) {
        // A striped stop along the edge, with matching stripes down the lip so it shows from the front.
        for (let i = 0; i < 6; i++) gs.push(paint(box(0.18, 0.26, DEPTH / 6 + 0.005, 0.03, 1), i % 2 ? INK : YELLOW, at(c + 0.5 + s * 0.41, r + 1.11, FRONT - (i + 0.5) * (DEPTH / 6))));
        for (let i = 0; i < 4; i++) gs.push(paint(box(0.2, 0.36, 0.05, 0.02, 1), i % 2 ? YELLOW : INK, at(c + 0.5 + s * (0.4 - i * 0.2), r + 0.8, FRONT + 0.012)));
        gs.push(paint(ball(0.1, 12), 0xff7a1f, at(c + 0.5 + s * 0.41, r + 1.27, FRONT - 0.16)));
      }
    }
    // Bags turn round at the ends of the map, so there is something there to turn round at.
    for (const [c, s] of [[0, -1], [L.w - 1, 1]] as const) for (let r = 0; r < L.h; r++) if (hard(c, r) && clear(c, r + 1)) {
      const x = c + 0.5 + s * 0.72; let h = 1; while (h < 2 && r + 1 + h < L.h && clear(c, r + 1 + h)) h++;
      gs.push(paint(box(0.42, 1.05 + h * 0.35, DEPTH - 0.1, 0.12), T.pillar, at(x, r + 0.95 + h * 0.17, ZC)), paint(box(0.16, 0.7, DEPTH - 0.4, 0.07, 2), INK, at(x - s * 0.24, r + 1.55, ZC)));
      dull.push(paint(box(0.24, 0.3, 0.03, 0.02, 1), 0xf7efd9, at(x, r + 1.6, FRONT - 0.045)));
    }
  }
  /** Pillars hold up anything with nothing under it. */
  private pillars(T: Theme, hard: (c: number, r: number) => boolean, cell: (c: number, r: number) => Cell) {
    const { L, still: gs } = this, dark = T.fillTrim;
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      const open = (x: number) => x < L.w && hard(x, r) && cell(x, r - 1) === Cell.Empty;
      if (!open(c)) continue;
      let e = c; while (open(e + 1)) e++;
      const w = e + 1 - c, n = w < 2 ? 1 : Math.max(2, Math.round(w / 5) + 1);
      for (let i = 0; i < n; i++) {
        let x = n === 1 ? c + 0.5 : c + 0.7 + ((w - 1.4) * i) / (n - 1);
        // Never in front of the hatch or the gate: step aside, or leave this one out.
        const inWay = (q: number) => [L.def.hatch, L.def.gate].some((d) => Math.abs(d.x - q) < 1.4 && d.y < r + 0.5 && d.y > r - 9 && !this.between(Math.floor(q), d.y, r));
        if (inWay(x)) { const free = [1.5, -1.5, 2.2, -2.2, 2.9, -2.9].map((d) => x + d).find((q) => q > c + 0.4 && q < e + 0.6 && !inWay(q)); if (free === undefined) continue; x = free; }
        let b = r - 1; while (b >= 0 && cell(Math.floor(x), b) === Cell.Empty) b--;
        const y0 = b < 0 ? this.backdrop.floorY : b + 1, h = r + 0.4 - y0, z = b < 0 ? -0.3 : -0.78, my = y0 + h / 2;
        if (h < 0.3) continue;
        switch (T.pillars) {
          case 'square': gs.push(shade(paint(box(0.68, h, 0.68, 0.06, 2), T.pillar, at(x, my, z)), (_, y) => 0.82 + 0.18 * Math.min(1, Math.abs(y - r - 0.4) / 1.2))); break;
          case 'round': gs.push(paint(cyl(0.27, h, 0.27, 20), T.pillar, at(x, my, z)), paint(cyl(0.42, 0.16, 0.32, 20), T.edge, at(x, y0 + 0.08, z)), paint(cyl(0.3, 0.2, 0.46, 20), T.edge, at(x, r + 0.22, z))); break;
          case 'plinth': gs.push(paint(box(0.86, h, 0.7, 0.05, 2), T.pillar, at(x, my, z)), paint(box(0.98, 0.14, 0.8, 0.04, 1), T.edge, at(x, r + 0.24, z)), paint(box(0.98, 0.2, 0.8, 0.04, 1), T.edge, at(x, y0 + 0.1, z))); break;
          case 'truss': {
            for (const s of [-1, 1]) gs.push(paint(box(0.13, h, 0.13, 0.03, 1), T.pillar, at(x + s * 0.34, my, z)));
            const bays = Math.max(1, Math.round(h / 0.9)), bh = h / bays;
            for (let j = 0; j < bays; j++) gs.push(paint(box(0.09, Math.hypot(0.68, bh), 0.07, 0.02, 1), T.pillar, at(x, y0 + (j + 0.5) * bh, z, 0, 0, (j % 2 ? 1 : -1) * Math.atan2(0.68, bh))), paint(box(0.68, 0.08, 0.09, 0.02, 1), dark, at(x, y0 + (j + 1) * bh - 0.04, z)));
          }
        }
      }
      c = e;
    }
  }
  /** Is there floor in this column between two heights? */
  private between(c: number, y0: number, y1: number) { for (let r = Math.ceil(y0); r < y1; r++) if (this.L.cells[r * this.L.w + c]) return true; return false; }
  /** A way through for Little ones only: a small arch in a wall, or an open grating in a floor. */
  private vent(c: number, r: number, floor: boolean) {
    const gs = this.still, x = c + 0.5, STEEL = 0x8e96a8, LIGHT = 0xc6ccd8;
    if (floor) {
      gs.push(paint(box(1, 0.4, 0.1, 0.03, 1), STEEL, at(x, r + 0.78, -1)), paint(box(1.02, 0.12, 0.1, 0.03, 1), YELLOW, at(x, r + 0.9, FRONT - 0.02)));
      for (let i = 0; i < 5; i++) gs.push(paint(box(0.07, 0.1, DEPTH - 0.1, 0.03, 1), LIGHT, at(c + 0.1 + i * 0.2, r + 0.92, ZC)));
    } else {
      // Dark hole, bright rim, grille above, all set just behind where bags walk.
      gs.push(paint(box(0.98, 1, 0.12, 0.02, 1), 0x15121c, at(x, r + 0.5, -1)), paint(box(1, 0.3, DEPTH - 0.2, 0.05, 2), STEEL, at(x, r + 0.85, ZC)));
      for (const s of [-1, 1]) gs.push(paint(box(0.12, 0.74, DEPTH - 0.3, 0.04, 1), YELLOW, at(x + s * 0.44, r + 0.36, ZC - 0.12)));
      for (let i = 0; i < 4; i++) gs.push(paint(box(0.14, 0.16, 0.03, 0.02, 1), INK, at(c + 0.2 + i * 0.2, r + 0.85, FRONT - 0.1)));
    }
    // A tiny pink bag with ears says who fits.
    const y = floor ? r + 0.45 : r + 1.0, z = floor ? 0.5 : FRONT - 0.05, p = 0xf0629f;
    gs.push(paint(box(0.34, 0.32, 0.07, 0.05, 2), p, at(x, y, z)), ...[-1, 1].flatMap((s) => [paint(ball(0.065, 10), p, at(x + s * 0.1, y + 0.2, z, 0, 0, 0, 0.8, 1.2, 0.5)), paint(ball(0.055, 10), 0xffffff, at(x + s * 0.06, y + 0.06, z + 0.03)), paint(ball(0.028, 8), INK, at(x + s * 0.06 + 0.01, y + 0.06, z + 0.075))]));
  }
  /** A walkway top. Moving ones get travelling slats, end rollers, and arrows running along the lip at the belt's own speed. */
  private deck(x0: number, x1: number, y: number, v: number, T: Theme, openL: boolean, openR: boolean) {
    const w = x1 - x0, gs = this.dull;
    gs.push(paint(box(w, 0.07, DEPTH - 0.02, 0.03, 1), v ? 0x26212a : T.tread, at(x0 + w / 2, y - 0.03, ZC)));
    if (!v) {
      const n = Math.max(1, Math.round(w / 0.5)); for (let i = 0; i < n; i++) gs.push(paint(box(0.035, 0.02, DEPTH - 0.1, 0.008, 1), T.slat, at(x0 + ((i + 0.5) / n) * w, y + 0.004, ZC)));
      return;
    }
    const fast = Math.abs(v) > 20;
    this.still.push(paint(box(w - 0.02, 0.32, 0.06, 0.03, 1), 0x26212a, at(x0 + w / 2, y - 0.2, FRONT + 0.005)));
    for (const [open, x] of [[openL, x0], [openR, x1]] as const) if (open) this.still.push(paint(cyl(0.17, DEPTH - 0.06, 0.17, 18), 0xd9dde6, at(x, y - 0.2, ZC, Math.PI / 2)), paint(cyl(0.07, DEPTH + 0.02, 0.07, 10), 0x5a6072, at(x, y - 0.2, ZC, Math.PI / 2)));
    this.belts.push({ x0, x1, y, v, slats: Math.max(1, Math.round(w / (fast ? 0.62 : 0.42))), signs: Math.max(1, Math.round(w / 0.95)) });
  }
  private moving() {
    const { belts } = this; if (!belts.length) return;
    const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const i = new THREE.InstancedMesh(g, m, n); i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.frustumCulled = false; this.add(i); return i; };
    this.slat = make(paint(box(0.06, 0.03, DEPTH - 0.1, 0.01, 1), 0x9a93a0), matte, belts.reduce((n, b) => n + b.slats, 0)); this.slat.receiveShadow = true;
    this.signs = make(chevron(1.15), new THREE.MeshBasicMaterial({ vertexColors: true }), belts.reduce((n, b) => n + b.signs * (Math.abs(b.v) > 20 ? 2 : 1), 0));
    let j = 0; for (const b of belts) for (let i = 0; i < b.signs * (Math.abs(b.v) > 20 ? 2 : 1); i++) this.signs.setColorAt(j++, C.setHex(Math.abs(b.v) > 20 ? 0xff7a3a : YELLOW));
  }
  private runBelts(tick: number) {
    if (!this.slat || !this.signs || tick === this.lastTick) return;
    this.lastTick = tick; let s = 0, a = 0;
    for (const b of this.belts) {
      const w = b.x1 - b.x0, shift = (tick * b.v) / SUB, fast = Math.abs(b.v) > 20, rz = b.v > 0 ? 0 : Math.PI;
      for (let i = 0; i < b.slats; i++) this.slat.setMatrixAt(s++, place(b.x0 + wrap(((i + 0.5) / b.slats) * w + shift, w), b.y + 0.006, ZC));
      for (let i = 0; i < b.signs; i++) for (let k = 0; k < (fast ? 2 : 1); k++) {
        const p = wrap(((i + 0.5) / b.signs) * w + shift + (k - 0.5) * (fast ? 0.24 : 0), w), e = Math.min(1, Math.min(p, w - p) * 5);
        this.signs.setMatrixAt(a++, place(b.x0 + p, b.y - 0.2, FRONT + 0.045, rz, Math.max(0.01, e)));
      }
    }
    this.slat.instanceMatrix.needsUpdate = this.signs.instanceMatrix.needsUpdate = true;
  }

  private hatch(T: Theme) {
    const { x, y, dir } = this.L.def.hatch, flap = new THREE.Group(), z = -0.72, hold = T.backdrop === 'hold';
    this.still.push(paint(box(1.75, 1.8, 0.5, 0.14), hold ? 0x5e6b80 : 0x7d8799, at(x, y + 0.88, z)), paint(box(1.4, 1.46, 0.1, 0.05), 0x15121c, at(x, y + 0.75, z + 0.23)), paint(box(1.95, 0.32, 0.66, 0.12), T.beam, at(x, y + 1.82, z)));
    for (const s of [-1, 1]) this.still.push(paint(box(0.14, 1.5, 0.12, 0.04, 2), 0xa8b0c0, at(x + s * 0.74, y + 0.76, z + 0.26)));
    // Hung from the ceiling when there is no floor right under it.
    if (!this.L.cells[(Math.round(y) - 1) * this.L.w + Math.floor(x)]) for (const s of [-1, 1]) this.still.push(paint(box(0.12, 14, 0.12, 0.02, 1), 0xa8b0c0, at(x + s * 0.7, y + 8.8, z - 0.1)));
    // Which way they come out.
    this.still.push(chevron(1.1).applyMatrix4(at(x + dir * 0.1, y + 1.83, z + 0.345, 0, 0, dir > 0 ? 0 : Math.PI)), chevron(1.1).applyMatrix4(at(x - dir * 0.12, y + 1.83, z + 0.345, 0, 0, dir > 0 ? 0 : Math.PI)));
    for (let i = 0; i < 6; i++) { const s = mesh(paint(box(0.215, 1.44, 0.05, 0.02, 1), i % 2 ? 0x3c3746 : 0x4b4557, at(0, -0.72, 0)), toy, false); s.position.set(-0.56 + i * 0.224, 1.47, 0.3); flap.add(s); }
    flap.position.set(x, y, z); this.add(flap);
    const lamp = mesh(paint(ball(0.1, 14), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffb03a }), false); lamp.position.set(x + dir * 0.78, y + 2.06, z); this.add(lamp);
    return { flap, lamp };
  }
  private glow(x: number, y: number, z: number, w: number, h: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: blob(), color: 0xffb54a, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y, z); m.renderOrder = 1; return this.addTo(m);
  }
  private beacon(x: number, y: number, z: number) { const b = mesh(ball(0.13, 16), new THREE.MeshStandardMaterial({ color: 0x5fe07e, emissive: 0x3fbf63, emissiveIntensity: 0.8 }), false); b.position.set(x, y, z); return this.addTo(b); }
  /** The gate shrinks a little if there is a low ceiling over it. */
  private fit(): (g: THREE.BufferGeometry[]) => void {
    const { x, y } = this.L.def.gate; this.gateSize = gateSize(this.L);
    const m = at(x, y, 0).multiply(at(0, 0, 0, 0, 0, 0, this.gateSize, this.gateSize, 1)).multiply(at(-x, -y, 0));
    return (g) => g.forEach((q) => this.still.push(q.applyMatrix4(m)));
  }
  private gateSize = 1;
  private gate(name: string) {
    const { x, y } = this.L.def.gate, z = -0.78, gs: THREE.BufferGeometry[] = [], fit = this.fit(), k = this.gateSize;
    gs.push(paint(box(2.0, 3.1, 0.5, 0.12), 0x0e6467, at(x, y + 1.54, z)), paint(box(1.62, 2.3, 0.1, 0.06), 0x0a4448, at(x, y + 1.12, z + 0.22)), paint(box(1.42, 2.16, 0.12, 0.05), 0x0a2530, at(x, y + 1.06, z + 0.235)), paint(box(1.8, 0.58, 0.2, 0.06), 0x17141f, at(x, y + 2.68, z + 0.24)));
    // A mat in front, so the goal shows on the floor as well.
    this.dull.push(paint(box(1.5, 0.03, 0.9, 0.015, 1), YELLOW, at(x, y + 0.012, 0)), paint(box(1.34, 0.034, 0.74, 0.015, 1), 0x0e6467, at(x, y + 0.013, 0)));
    const s = sign(name, 1.64, 0.46, '#17141f', '#ffd84a'); s.position.set(x, y + 2.68 * k, z + 0.35); s.scale.setScalar(k); this.add(s); fit(gs);
    return { glow: this.glow(x, y + 1.05 * k, z + 0.31, 1.9 * k, 2.7 * k), beacon: this.beacon(x, y + 3.18 * k, z + 0.1) };
  }
  /** In the hold the way home is a padded seat with cargo straps. */
  private seat() {
    const { x, y } = this.L.def.gate, z = -0.78, gs: THREE.BufferGeometry[] = [], fit = this.fit(), k = this.gateSize, PAD = 0x0f7376, STRAP = 0xf0a02a;
    gs.push(paint(box(2.1, 2.5, 0.34, 0.16), 0x5e6b80, at(x, y + 1.24, z - 0.05)));
    for (let i = 0; i < 3; i++) gs.push(paint(box(1.7, 0.6, 0.26, 0.13, 4), PAD, at(x, y + 0.72 + i * 0.6, z + 0.12)));
    gs.push(paint(box(1.8, 0.26, 0.6, 0.12, 4), PAD, at(x, y + 0.24, z + 0.3)));
    for (const s of [-1, 1]) gs.push(paint(box(0.17, 2.36, 0.05, 0.02, 1), STRAP, at(x + s * 0.5, y + 1.22, z + 0.275, 0, 0, s * 0.12)), paint(box(0.3, 0.2, 0.1, 0.04, 2), 0xd5d8e0, at(x + s * 0.56, y + 0.62, z + 0.3)), paint(cyl(0.11, 0.12, 0.11, 14), 0xd5d8e0, at(x + s * 0.36, y + 2.5, z + 0.05)));
    gs.push(paint(box(1.3, 0.17, 0.06, 0.02, 1), STRAP, at(x, y + 1.02, z + 0.29)), paint(box(0.36, 0.28, 0.1, 0.05, 2), 0xe5342b, at(x, y + 1.02, z + 0.32)));
    // The same arrow that marks every way forward.
    for (const i of [0, 1]) gs.push(chevron(1.3).applyMatrix4(at(x, y + 3.0 - i * 0.22, z + 0.2, 0, 0, -Math.PI / 2)));
    fit(gs);
    return { glow: this.glow(x, y + 1.2 * k, z + 0.34, 2.2 * k, 2.9 * k), beacon: this.beacon(x, y + 3.32 * k, z + 0.1) };
  }

  /** A metal shutter, with a picture of the thing that opens it. */
  private door(x: number, y: number, h: number) {
    const bars: THREE.BufferGeometry[] = [], n = Math.round(h / 0.2);
    for (let i = 0; i < n; i++) bars.push(paint(box(0.36, (h / n) * 0.86, 1.36, 0.05, 2), i % 2 ? 0xaab1c0 : 0xc3c8d4, at(0, ((i + 0.5) * h) / n, 0)));
    bars.push(paint(box(0.44, 0.13, 1.42, 0.03, 2), 0xe5342b, at(0, 0.065, 0)));
    const node = this.addTo(mesh(merge(bars), metal)); node.position.set(x, y, 0);
    this.still.push(paint(box(0.9, 0.62, 1.56, 0.1), 0x5e6b80, at(x, y + h + 0.26, 0)), ...[-0.84].map((z) => paint(box(0.62, h, 0.14, 0.03, 1), 0x5e6b80, at(x, y + h / 2, z))));
    const mx = x, my = y + h + 0.27, mz = 0.81;
    this.still.push(paint(tube([[-0.13, 0.15, 0], [-0.13, 0, 0], [-0.08, -0.11, 0], [0.08, -0.11, 0], [0.13, 0, 0], [0.13, 0.15, 0]], 0.055, 18, 8), 0xff4a3a, at(mx, my - 0.04, mz)), ...[-1, 1].map((s) => paint(cyl(0.06, 0.09, 0.06, 10), 0xffffff, at(mx + s * 0.13, my + 0.13, mz))));
    const lamp = mesh(paint(ball(0.07, 12), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xff4b3a }), false); lamp.position.set(x + 0.33, my, mz); this.add(lamp);
    this.doorMeshes.push({ node, lamp, y, h, k: 0 });
  }

  private water(i: number) {
    const w = this.L.def.water![i], flood = this.theme.backdrop === 'flood', bottom = Math.max(this.backdrop.floorY, w.bottom ?? this.backdrop.floorY), pool = new Pool(w.x, w.w, bottom, flood ? -3.25 : -1.4, FRONT - 0.04, 0x66c0f4, 0x1c74cf);
    this.overlay.add(pool);
    let marks: THREE.InstancedMesh | null = null;
    if (w.current) {
      const n = Math.max(2, Math.round(w.w / 1.3)); marks = new THREE.InstancedMesh(chevron(1.5), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 }), n * 2);
      marks.frustumCulled = false; marks.renderOrder = 4; this.overlay.add(marks);
    }
    this.pools.push({ pool, marks, i });
  }

  /** A gust region: a dashed frame and faint arrows while calm, brighter ones as a warning, then rushing streaks. */
  private wind(i: number) {
    const w = this.L.def.winds![i], n = Math.min(60, Math.max(8, Math.round(w.w * w.h * 0.3))), white = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false });
    const streaks = new THREE.InstancedMesh(paint(tube([[-0.7, 0, 0], [-0.25, 0.06, 0], [0.25, -0.06, 0], [0.7, 0.02, 0]], 0.026, 12, 5), 0xffffff), white(0.85), n); streaks.frustumCulled = false; streaks.renderOrder = 6; this.add(streaks);
    const cols = Math.max(1, Math.round(w.w / 2.6)), rows = Math.max(1, Math.round(w.h / 1.9)), arrows = new THREE.InstancedMesh(chevron(2, 0.075), white(0.3), cols * rows * 2); arrows.frustumCulled = false; arrows.renderOrder = 5; this.add(arrows);
    const dash: number[] = [], z = WIND, run = (x0: number, y0: number, x1: number, y1: number) => { const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(len / 0.5)); for (let j = 0; j < k; j++) for (const t of [(j + 0.2) / k, (j + 0.8) / k]) dash.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z); };
    run(w.x, w.y, w.x + w.w, w.y); run(w.x, w.y + w.h, w.x + w.w, w.y + w.h); run(w.x, w.y, w.x, w.y + w.h); run(w.x + w.w, w.y, w.x + w.w, w.y + w.h);
    const zone = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dash, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })); this.add(zone);
    // Windsock on the nearest floor under the region, or hanging in the middle if there is none.
    const s = Math.sign(w.v), { L } = this; let gx = w.x + w.w / 2, gy = w.y + w.h / 2;
    for (let c = Math.max(0, Math.floor(w.x)), best = Infinity; c < Math.min(L.w, w.x + w.w); c++) for (let r = L.h - 1; r >= 0; r--) if (L.cells[r * L.w + c]) { const d = Math.abs(c + 0.5 - w.x - w.w / 2) - r * 0.1; if (r + 1 < w.y + w.h && d < best) { best = d; gx = c + 0.5; gy = r + 1; } break; }
    const sock = mesh(merge([0, 1, 2, 3].map((j) => paint(cyl(0.2 - j * 0.03, 0.26, 0.17 - j * 0.03, 14), j % 2 ? 0xf7f3ea : 0xe5342b, at(s * (0.18 + j * 0.25), 0, 0, 0, 0, -s * Math.PI / 2))))); sock.position.set(gx, gy + 2.1, -0.95); this.add(sock);
    this.still.push(paint(cyl(0.05, 2.1, 0.04, 8), 0xe9edf3, at(gx, gy + 1.08, -0.95)), paint(cyl(0.2, 0.08, 0.16, 14), 0x5a6072, at(gx, gy + 0.04, -0.95)), paint(ball(0.07, 10), 0xffcf1f, at(gx, gy + 2.18, -0.95)));
    this.winds.push({ streaks, arrows, zone, sock, i, k: 0 });
  }

  /** Follows the state. `now` is display time; `flow` is 0 while paused. */
  update(S: SimState, dt: number, now: number, flow: number) {
    const { L } = this, t = S.tick / TPS, soft = this.calm ? 0 : 1;
    this.runBelts(S.tick);
    for (const { pool, marks, i } of this.pools) {
      const w = L.def.water![i], y = surfaceAt(L, i, S.tick) / SUB, v = w.current ?? 0; pool.set(y);
      if (marks) { const n = marks.count / 2; for (let j = 0; j < marks.count; j++) { const p = wrap(((j + 0.5) / n) * w.w + (j >= n ? 0.65 : 0) + t * v, w.w), e = Math.min(1, Math.min(p, w.w - p) * 3); marks.setMatrixAt(j, place(w.x + p, y - (j >= n ? 0.95 : 0.42), FRONT, v > 0 ? 0 : Math.PI, Math.max(0.01, e * (j >= n ? 0.75 : 1)))); } marks.instanceMatrix.needsUpdate = true; }
    }
    for (let i = 0; i < S.blocks.length; i++) { const b = S.blocks[i], m = this.blocks[i]; m.position.set(b.x / SUB, b.y / SUB, 0); for (const c of m.children) c.rotation.z = -b.x / SUB / 0.13; }
    this.doorMeshes.forEach((d, i) => { d.k += ((S.doors[i] ? 1 : 0) - d.k) * (1 - Math.exp(-dt * 12)); d.node.scale.y = 1 - d.k * 0.92; d.node.position.y = d.y + d.h * d.k * 0.92; (d.lamp.material as THREE.MeshBasicMaterial).color.setHex(S.doors[i] ? 0x5fe07e : 0xff4b3a); });
    S.dogs.forEach((d, i) => this.dogNodes[i].update(d.x / SUB, d.y / SUB, d.dir, d.phase, now, S.tick, flow));
    for (const w of this.winds) this.blow(w, S.tick, dt, now, t, soft);
    this.hatchKick *= Math.exp(-dt * 4); this.gateKick *= Math.exp(-dt * 3);
    this.hatchFlap.children.forEach((c, j) => (c.rotation.x = Math.sin(now * 14 + j) * 0.1 * this.hatchKick - this.hatchKick * 1.1));
    let waiting = false; for (const b of S.bags) waiting ||= b.phase === 'queue' || b.phase === 'chute';
    (this.hatchLamp.material as THREE.MeshBasicMaterial).color.setHex(waiting && (this.calm || Math.sin(t * 6) > -0.2) ? 0xffb03a : 0x6b6474);
    (this.gateGlow.material as THREE.MeshBasicMaterial).opacity = 0.42 + soft * Math.sin(now * 2) * 0.06 + this.gateKick * 0.6;
    this.gateBeacon.scale.setScalar(1 + soft * (this.gateKick * 0.9 + Math.sin(now * 3) * 0.05));
    this.backdrop.update?.(S, now, dt, this.calm);
  }
  private blow(g: Scenery['winds'][number], tick: number, dt: number, now: number, t: number, soft: number) {
    const w = this.L.def.winds![g.i], on = windOn(this.L, g.i, tick), soon = !on && windOn(this.L, g.i, tick + TPS), s = Math.sign(w.v), ease = 1 - Math.exp(-dt * 8);
    const sm = g.streaks.material as THREE.MeshBasicMaterial, am = g.arrows.material as THREE.MeshBasicMaterial, zm = g.zone.material as THREE.LineBasicMaterial;
    sm.opacity += ((on ? 0.9 : 0) - sm.opacity) * ease; g.streaks.visible = sm.opacity > 0.02;
    am.opacity += ((on ? 0.6 : soon ? 0.65 + soft * Math.sin(t * 16) * 0.3 : 0.2) - am.opacity) * ease * (soon ? 2 : 1); zm.opacity += ((on || soon ? 0.9 : 0.42) - zm.opacity) * ease;
    // Arrows swell in the second before it blows.
    g.k += ((on ? 1.12 : soon ? 1.25 : 0.85) - g.k) * ease;
    const cols = Math.max(1, Math.round(w.w / 2.6)), rows = Math.max(1, Math.round(w.h / 1.9));
    for (let r = 0, j = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const d of [-0.21, 0.21]) g.arrows.setMatrixAt(j++, place(w.x + ((c + 0.5) / cols) * w.w + (d + (on && soft ? Math.sin(now * 9 + c) * 0.05 : 0)) * g.k, w.y + ((r + 0.5) / rows) * w.h, WIND, s > 0 ? 0 : Math.PI, g.k));
    g.arrows.instanceMatrix.needsUpdate = true;
    if (g.streaks.visible) {
      for (let j = 0; j < g.streaks.count; j++) {
        const fx = wrap(j * 0.5698 + (t * w.v * 1.7) / w.w, 1), fy = (j * 0.7549 + 0.1) % 1, edge = Math.min(1, Math.min(fx, 1 - fx) * 8);
        g.streaks.setMatrixAt(j, place(w.x + 0.6 + fx * (w.w - 1.2), w.y + 0.3 + fy * (w.h - 0.6), WIND - ((j * 0.77) % 1) * 0.3, 0, Math.max(0.01, edge), 1, 1));
      }
      g.streaks.instanceMatrix.needsUpdate = true;
    }
    const droop = on ? soft * Math.sin(now * 9) * 0.08 : (soon ? -0.6 : -1.3) * s;
    g.sock.rotation.z += (droop - g.sock.rotation.z) * (1 - Math.exp(-dt * 7));
  }
  free() {
    const drop = (o: THREE.Object3D) => { if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return; o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); const m = o.material as THREE.MeshBasicMaterial; if (m !== (toy as unknown) && m !== (matte as unknown) && m !== (metal as unknown)) { if (m.map && m.map !== blob()) m.map.dispose(); m.dispose(); } };
    this.traverse(drop); this.overlay.traverse(drop);
  }
}

export function buildBlock(kind: 'trolley' | 'crate'): THREE.Mesh {
  if (kind === 'crate') return mesh(merge([paint(box(0.98, 0.98, 1.1, 0.05), 0xc97b2c, at(0, 0.49, 0)), paint(box(0.2, 1, 1.115, 0.01, 1), 0xecd6ac, at(0, 0.49, 0)), paint(box(0.3, 0.02, 1.12, 0.01, 1), 0xb0661f, at(0, 0.985, 0))]));
  const S = 0xc3c8d4, m = mesh(merge([
    paint(box(0.98, 0.09, 1.0, 0.03), S, at(0, 0.945, 0)), paint(box(0.94, 0.08, 0.95, 0.03), S, at(0, 0.24, 0)),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => paint(cyl(0.035, 0.72, 0.035, 10), S, at(x * 0.43, 0.6, z * 0.43)))),
    paint(box(0.7, 0.44, 0.7, 0.06), 0xe5342b, at(-0.02, 0.5, 0)), paint(box(0.1, 0.46, 0.72, 0.01, 1), 0xf7efd9, at(-0.02, 0.5, 0)),
  ]), toy);
  for (const x of [-1, 1]) { const w = mesh(merge([-1, 1].flatMap((z) => [paint(cyl(0.13, 0.09, 0.13, 18), 0x26222c, at(0, 0, z * 0.4, Math.PI / 2)), paint(box(0.16, 0.035, 0.1, 0.005, 1), 0xc3c8d4, at(0, 0, z * 0.4))]))); w.position.set(x * 0.34, 0.13, 0); m.add(w); }
  return m;
}

/** The guard dog. Round, sleepy, and very gentle. */
export function buildDog() {
  const root = new THREE.Group(), B = 0x9a6236, D = 0x5f3a20, L = 0xf3dfc0;
  const body = mesh(merge([paint(pill(0.3, 0.55, 20), B, at(0, 0.5, 0, 0, 0, Math.PI / 2)), paint(ball(0.24, 18), L, at(0.28, 0.43, 0.1, 0, 0, 0, 0.9, 0.9, 0.9)), paint(new THREE.TorusGeometry(0.22, 0.05, 10, 24), 0xe5342b, at(0.42, 0.62, 0, 0, Math.PI / 2, 0.5)), paint(cyl(0.07, 0.02, 0.07, 14), 0xffd21f, at(0.53, 0.45, 0.12, Math.PI / 2))]));
  const head = new THREE.Group(), skull = mesh(merge([paint(ball(0.29, 22), B, at(0, 0, 0, 0, 0, 0, 1.05, 0.95, 0.95)), paint(ball(0.17, 18), L, at(0.24, -0.08, 0, 0, 0, 0, 1.25, 0.85, 1.05)), paint(ball(0.07, 12), 0x1d1a26, at(0.43, -0.01, 0)),
    ...[-1, 1].map((s) => paint(ball(0.15, 14), D, at(-0.1, 0.04, s * 0.26, s * 0.2, 0, 0.25, 0.75, 1.35, 0.35)))]));
  const eyes = mesh(merge([-1, 1].flatMap((s) => [paint(ball(0.07, 12), 0xffffff, at(0.17, 0.12, s * 0.13)), paint(ball(0.04, 10), 0x0c0a12, at(0.22, 0.12, s * 0.14))])));
  const shut = mesh(merge([-1, 1].map((s) => paint(tube([[0.2, 0.1, s * 0.2], [0.23, 0.075, s * 0.16], [0.24, 0.1, s * 0.11]], 0.014, 8, 5), 0x1d1a26))));
  head.add(skull, eyes, shut); head.position.set(0.52, 0.86, 0);
  const tail = mesh(paint(pill(0.06, 0.3, 10), B, at(0, 0.2, 0))); tail.position.set(-0.5, 0.6, 0);
  const legs = [-1, 1].flatMap((x) => [-1, 1].map((z) => { const l = mesh(merge([paint(pill(0.075, 0.26, 10), B, at(0, -0.17, 0)), paint(ball(0.1, 12), L, at(0.03, -0.34, 0, 0, 0, 0, 1.2, 0.7, 1))])); l.position.set(x * 0.28, 0.4, z * 0.17); root.add(l); return l; }));
  root.add(body, head, tail);
  const basket = mesh(merge([paint(new THREE.TorusGeometry(0.66, 0.13, 10, 32), 0xc98f4a, at(0, 0.12, 0, Math.PI / 2, 0, 0, 1, 0.75, 1)), paint(cyl(0.62, 0.08, 0.62, 28), 0x6a3cc9, at(0, 0.06, 0, 0, 0, 0, 1, 1, 0.72))]));
  return {
    root, basket,
    update(x: number, y: number, dir: number, phase: string, now: number, tick: number, flow: number) {
      const asleep = phase === 'sleep', run = !asleep, c = tick * (phase === 'run' ? 0.42 : 0.3);
      root.position.set(x, y + (asleep ? -0.14 + Math.sin(now * 1.5) * 0.015 : Math.abs(Math.sin(c)) * 0.06), 0.1);
      root.rotation.y = dir < 0 ? Math.PI - 0.35 : -0.35;
      eyes.visible = run; shut.visible = asleep;
      head.position.y = asleep ? 0.62 : 0.88; head.rotation.z = asleep ? -0.35 : Math.sin(c) * 0.06;
      tail.rotation.z = asleep ? 1.5 : 0.7 + Math.sin(now * 18) * 0.4 * Math.abs(flow || 0.2);
      legs.forEach((l, i) => { l.rotation.z = asleep ? (i < 2 ? -1.35 : 1.35) : Math.sin(c + (i % 3 === 0 ? 0 : Math.PI)) * 0.75; l.position.y = asleep ? 0.26 : 0.4; });
    },
  };
}
