import * as THREE from 'three';
import { Cell, type Level } from '../sim/level';
import { SUB, type SimState } from '../sim/types';
import { surfaceAt, windOn } from '../sim/sim';
import { at, ball, box, cyl, matte, merge, mesh, metal, paint, pill, toy, tube } from './geo';
import { THEMES, type Theme } from './themes';
import { buildBackdrop, type Backdrop } from './backdrops';

const DEPTH = 1.9, FRONT = 0.85, ZC = FRONT - DEPTH / 2;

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

/** Everything in a level that is not a bag: floors, belts, gate, water, blocks, doors, dogs, wind. */
export class Scenery extends THREE.Group {
  readonly theme: Theme;
  readonly backdrop: Backdrop;
  private belts: { mesh: THREE.InstancedMesh; x0: number; x1: number; y: number; v: number; n: number }[] = [];
  private waters: { top: THREE.Mesh; body: THREE.Mesh; foam: THREE.Mesh; x: number; w: number; bottom: number; speed: number }[] = [];
  private blocks: THREE.Mesh[] = [];
  private doorMeshes: { node: THREE.Mesh; y: number; h: number; k: number }[] = [];
  private dogNodes: ReturnType<typeof buildDog>[] = [];
  private winds: { streaks: THREE.InstancedMesh; sock: THREE.Group; i: number }[] = [];
  private hatchFlap: THREE.Object3D; private gateGlow: THREE.Mesh; private gateBeacon: THREE.Mesh;
  hatchKick = 0; gateKick = 0;

  constructor(readonly L: Level, gateName: string) {
    super();
    const T = (this.theme = THEMES[L.def.area]);
    this.backdrop = buildBackdrop(L, T); this.add(this.backdrop);
    this.add(this.floors(T));
    const kick = this.hatch(T); this.hatchFlap = kick;
    const g = this.gate(gateName); this.gateGlow = g.glow; this.gateBeacon = g.beacon;
    L.def.water?.forEach((_, i) => this.water(i));
    L.def.blocks?.forEach((b) => this.blocks.push(this.addTo(buildBlock(b.kind))));
    L.def.doors?.forEach((d) => {
      const bars: THREE.BufferGeometry[] = [];
      for (let y = 0.06; y < d.h; y += 0.2) bars.push(paint(box(0.34, 0.17, 1.3, 0.04, 2), 0xc3c8d4, at(0, y + 0.06, 0)));
      bars.push(paint(box(0.4, 0.12, 1.36, 0.03, 2), 0xe5342b, at(0, 0.06, 0)));
      const node = this.addTo(mesh(merge(bars), metal)); node.position.set(d.x + 0.5, d.y, 0);
      this.addTo(mesh(merge([paint(box(0.62, 0.42, 1.5, 0.08), 0x7d8496, at(d.x + 0.5, d.y + d.h + 0.18, 0)), ...[-1, 1].map((s) => paint(box(0.5, d.h, 0.12, 0.03, 2), 0x7d8496, at(d.x + 0.5, d.y + d.h / 2, s * 0.72 - (s > 0 ? 0 : 0))))].slice(0, 2)), toy));
      this.doorMeshes.push({ node, y: d.y, h: d.h, k: 0 });
    });
    L.def.dogs?.forEach((d) => { const n = buildDog(); this.add(n.root); n.basket.position.set(d.x, d.y, -0.1); this.add(n.basket); this.dogNodes.push(n); });
    L.def.winds?.forEach((_, i) => this.wind(i));
  }
  private addTo<T extends THREE.Object3D>(o: T): T { this.add(o); return o; }

  private floors(T: Theme) {
    const { L } = this, gs: THREE.BufferGeometry[] = [], shiny: THREE.BufferGeometry[] = [];
    const cell = (c: number, r: number) => (c < 0 || c >= L.w || r < 0 || r >= L.h ? Cell.Empty : (L.cells[r * L.w + c] as Cell));
    const deck = (c: number, r: number) => { const k = cell(c, r); return k !== Cell.Empty && k !== Cell.Vent && cell(c, r + 1) === Cell.Empty; };
    for (let r = 0; r < L.h; r++) {
      // Tops: one run per stretch of the same belt speed.
      for (let c = 0; c < L.w; c++) {
        if (!deck(c, r)) continue;
        const v = L.belt[r * L.w + c]; let e = c;
        while (deck(e + 1, r) && L.belt[r * L.w + e + 1] === v) e++;
        this.belt(c, e + 1, r + 1, v, T);
        c = e;
      }
      // Bodies: rounded slabs with a metal lip and a coloured beam where the top is open.
      for (let c = 0; c < L.w; c++) {
        const k = cell(c, r);
        if (k === Cell.Empty || k === Cell.Vent) continue;
        const top = cell(c, r + 1) === Cell.Empty || cell(c, r + 1) === Cell.Vent; let e = c;
        while (e + 1 < L.w && cell(e + 1, r) !== Cell.Empty && cell(e + 1, r) !== Cell.Vent && (cell(e + 1, r + 1) === Cell.Empty || cell(e + 1, r + 1) === Cell.Vent) === top) e++;
        const w = e + 1 - c, x = c + w / 2;
        if (top) {
          shiny.push(paint(box(w - 0.01, 0.33, DEPTH, 0.05), T.edge, at(x, r + 0.8, ZC)));
          gs.push(paint(box(w - 0.02, 0.24, DEPTH - 0.06, 0.04), T.beam, at(x, r + 0.53, ZC)));
          if (cell(c, r - 1) !== Cell.Empty || cell(e, r - 1) !== Cell.Empty) gs.push(paint(box(w - 0.04, 0.46, DEPTH - 0.14, 0.02, 1), T.fill, at(x, r + 0.23, ZC)));
          else gs.push(paint(box(w - 0.1, 0.2, DEPTH - 0.3, 0.03, 1), T.fillTrim, at(x, r + 0.36, ZC)));
        } else gs.push(paint(box(w - 0.04, 1.02, DEPTH - 0.14, 0.02, 1), T.fill, at(x, r + 0.5, ZC)));
        // Panel seams keep big walls from looking flat.
        if (!top) for (let s = c; s <= e; s += 2) gs.push(paint(box(0.05, 1, 0.03, 0.01, 1), T.fillTrim, at(s + 1, r + 0.5, FRONT - 0.06)));
        c = e;
      }
    }
    // Pillars hold up anything with nothing under it.
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      const solid = cell(c, r) !== Cell.Empty && cell(c, r) !== Cell.Vent, open = (x: number) => cell(x, r) !== Cell.Empty && cell(x, r) !== Cell.Vent && cell(x, r - 1) === Cell.Empty;
      if (!solid || !open(c)) continue;
      let e = c; while (open(e + 1) && e + 1 < L.w) e++;
      const w = e + 1 - c, n = w < 2 ? 1 : Math.max(2, Math.round(w / 5) + 1);
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? c + 0.5 : c + 0.55 + ((w - 1.1) * i) / (n - 1);
        let b = r - 1; while (b >= 0 && cell(Math.floor(x), b) === Cell.Empty) b--;
        const y0 = b < 0 ? this.backdrop.floorY : b + 1, h = r + 0.4 - y0;
        if (h > 0.3) gs.push(paint(box(0.62, h, 0.62, 0.06, 2), T.pillar, at(x, y0 + h / 2, -0.78)));
      }
      c = e;
    }
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (cell(c, r) === Cell.Vent) {
        for (let i = 0; i < 4; i++) shiny.push(paint(box(0.96, 0.09, 0.1, 0.03, 1), 0xb9c0ce, at(c + 0.5, r + 0.74 + i * 0.08 - 0.06, 0.62, 0.5)));
        gs.push(paint(box(1, 0.36, DEPTH - 0.2, 0.02, 1), 0x8e96a8, at(c + 0.5, r + 0.84, ZC)), paint(box(1.0, 1, 0.1, 0.02, 1), 0x2a2733, at(c + 0.5, r + 0.5, -0.9)));
      }
      if (cell(c, r) === Cell.Kerb) for (const s of [-1, 1]) if (cell(c + s, r) === Cell.Empty && cell(c, r + 1) === Cell.Empty) {
        for (let i = 0; i < 6; i++) gs.push(paint(box(0.16, 0.2, DEPTH / 6 + 0.005, 0.02, 1), i % 2 ? 0x1d1a26 : 0xffcf1f, at(c + 0.5 + s * 0.42, r + 1.08, FRONT - (i + 0.5) * (DEPTH / 6))));
      }
    }
    const g = new THREE.Group();
    if (gs.length) g.add(mesh(merge(gs), toy));
    if (shiny.length) g.add(mesh(merge(shiny), toy));
    return g;
  }
  /** A walkway top: dark tread with slats that travel when it is a moving belt. */
  private belt(x0: number, x1: number, y: number, v: number, T: Theme) {
    const w = x1 - x0, bed = mesh(paint(box(w, 0.07, DEPTH - 0.02, 0.03, 2), T.tread, at(x0 + w / 2, y - 0.03, ZC)), matte, false);
    this.add(bed);
    const n = Math.max(1, Math.round(w / 0.42)), slat = new THREE.InstancedMesh(paint(box(v ? 0.05 : 0.03, 0.02, DEPTH - 0.1, 0.008, 1), v ? 0x8d8791 : T.slat), matte, n);
    slat.receiveShadow = true; this.add(slat);
    const b = { mesh: slat, x0, x1, y, v, n }; this.belts.push(b); this.slats(b, 0);
    if (v) {
      // Arrows on the front lip say which way it runs, and double arrows mean fast.
      const fast = Math.abs(v) > 20, gs: THREE.BufferGeometry[] = [], step = 1.4;
      for (let x = x0 + 0.7; x < x1; x += step) for (let i = 0; i < (fast ? 2 : 1); i++) {
        const tri = new THREE.CylinderGeometry(0.13, 0.13, 0.03, 3);
        gs.push(paint(tri, fast ? 0xe5342b : 0x1d1a26, at(x + (i - 0.5) * (fast ? 0.2 : 0) , y - 0.2, FRONT + 0.012, Math.PI / 2, v > 0 ? Math.PI / 2 : -Math.PI / 2, 0)));
      }
      if (gs.length) this.add(mesh(merge(gs), toy, false));
    }
  }
  private slats(b: Scenery['belts'][number], shift: number) {
    const w = b.x1 - b.x0, m = new THREE.Matrix4();
    for (let i = 0; i < b.n; i++) { const p = (((((i + 0.5) / b.n) * w + shift) % w) + w) % w; b.mesh.setMatrixAt(i, m.makeTranslation(b.x0 + p, b.y + 0.004, ZC)); }
    b.mesh.instanceMatrix.needsUpdate = true;
  }

  private hatch(T: Theme) {
    const { x, y, dir } = this.L.def.hatch, g = new THREE.Group(), f = new THREE.Group();
    g.add(mesh(merge([
      paint(box(1.7, 1.75, 0.5, 0.12), 0x7d8496, at(0, 0.86, 0)), paint(box(1.36, 1.44, 0.1, 0.05), 0x17141f, at(0, 0.74, 0.23)),
      paint(box(1.9, 0.3, 0.62, 0.1), T.beam, at(0, 1.78, 0)),
    ])));
    for (let i = 0; i < 6; i++) { const s = mesh(paint(box(0.21, 1.42, 0.05, 0.02, 1), i % 2 ? 0x3c3746 : 0x4b4557, at(0, -0.71, 0))); s.position.set(-0.56 + i * 0.224, 1.45, 0.3); f.add(s); }
    g.add(f); g.position.set(x, y, -0.72); void dir;
    this.add(g);
    return f;
  }
  private gate(name: string) {
    const { x, y } = this.L.def.gate, g = new THREE.Group();
    g.add(mesh(merge([
      paint(box(1.95, 3.05, 0.5, 0.1), 0x0f5f62, at(0, 1.52, 0)), paint(box(1.45, 2.2, 0.12, 0.05), 0x0b2f38, at(0, 1.08, 0.22)),
      paint(box(1.75, 0.55, 0.2, 0.05), 0x1d1a26, at(0, 2.62, 0.24)),
    ])));
    const s = sign(name, 1.6, 0.44, '#1d1a26', '#ffd21f'); s.position.set(0, 2.62, 0.352); g.add(s);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.1), new THREE.MeshBasicMaterial({ color: 0xffd987, transparent: true, opacity: 0.12 })); glow.position.set(0, 1.08, 0.29); g.add(glow);
    const beacon = mesh(ball(0.12, 16), new THREE.MeshStandardMaterial({ color: 0x6fe08a, emissive: 0x3fbf63, emissiveIntensity: 0.9 }), false); beacon.position.set(0, 3.1, 0.1); g.add(beacon);
    g.position.set(x, y, -0.78); this.add(g);
    return { glow, beacon };
  }

  private water(i: number) {
    const w = this.L.def.water![i], bottom = w.bottom ?? -2.5;
    const mat = new THREE.MeshStandardMaterial({ color: 0x2f9fe8, transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4, depthWrite: false });
    const body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); body.position.z = FRONT + 0.02; this.add(body);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w.w, DEPTH + 0.8, Math.max(8, Math.round(w.w * 4)), 4), new THREE.MeshStandardMaterial({ color: 0x57bdf5, transparent: true, opacity: 0.78, roughness: 0.05, metalness: 0.15, envMapIntensity: 1.6 }));
    top.rotation.x = -Math.PI / 2; top.position.z = ZC; top.receiveShadow = true; this.add(top);
    const speed = w.current ?? 0, gs: THREE.BufferGeometry[] = [], step = speed ? 1.5 : 2.6;
    for (let x = step / 2; x < w.w; x += step) {
      gs.push(paint(pill(0.03, speed ? 0.5 : 0.3, 6), 0xffffff, at(x, -0.22 - ((x * 7) % 3) * 0.13, 0, 0, 0, Math.PI / 2)));
      if (speed) for (const s of [-1, 1]) gs.push(paint(pill(0.03, 0.16, 6), 0xffffff, at(x + Math.sign(speed) * 0.2, -0.22 - ((x * 7) % 3) * 0.13 + s * 0.055, 0, 0, 0, Math.PI / 2 - s * Math.sign(speed) * 0.7)));
    }
    const foam = new THREE.Mesh(gs.length ? merge(gs) : new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 })); foam.position.set(w.x, 0, FRONT + 0.05); this.add(foam);
    this.waters.push({ top, body, foam, x: w.x, w: w.w, bottom, speed });
  }

  private wind(i: number) {
    const w = this.L.def.winds![i], n = Math.max(6, Math.round(w.w * w.h * 0.3)), s = Math.sign(w.v);
    const streaks = new THREE.InstancedMesh(paint(tube([[-0.6, 0, 0], [-0.2, 0.05, 0], [0.2, -0.05, 0], [0.6, 0.02, 0]], 0.022, 14, 5), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }), n);
    streaks.frustumCulled = false; this.add(streaks);
    const sock = new THREE.Group(), bag = mesh(merge([0, 1, 2, 3].map((j) => paint(cyl(0.2 - j * 0.03, 0.26, 0.17 - j * 0.03, 14), j % 2 ? 0xf7f3ea : 0xe5342b, at(s * (0.18 + j * 0.25), 0, 0, 0, 0, -s * Math.PI / 2)))));
    bag.name = 'sock'; sock.add(bag, mesh(paint(cyl(0.035, 1.5, 0.035, 8), 0x7d8496, at(0, -0.72, 0)))); bag.position.y = 0;
    let gx = w.x + w.w / 2, gy = w.y + 1.4; sock.position.set(gx, gy, -0.95); void gx; void gy; this.add(sock);
    this.winds.push({ streaks, sock, i });
  }

  /** Follows the state. `now` is display time; `flow` is 0 while paused. */
  update(S: SimState, dt: number, now: number, flow: number) {
    const { L } = this, t = S.tick / 60, m = new THREE.Matrix4();
    for (const b of this.belts) if (b.v) this.slats(b, (S.tick * b.v) / SUB);
    this.waters.forEach((w, i) => {
      const y = surfaceAt(L, i, S.tick) / SUB;
      w.top.position.set(w.x + w.w / 2, y, ZC);
      const p = (w.top.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(p.getX(j) * 1.7 + now * 1.6) * 0.022 + Math.sin(p.getX(j) * 3.1 - now * 2.1 + p.getY(j)) * 0.014);
      p.needsUpdate = true;
      const h = Math.max(0.01, y - w.bottom); w.body.scale.set(w.w, h, 1); w.body.position.set(w.x + w.w / 2, y - h / 2, FRONT + 0.02);
      w.foam.position.y = y; w.foam.position.x = w.x + (w.speed ? (((t * w.speed) % 1.5) + 1.5) % 1.5 - 0.75 : Math.sin(now * 0.8) * 0.15);
    });
    S.blocks.forEach((b, i) => { this.blocks[i].position.set(b.x / SUB, b.y / SUB, 0); this.blocks[i].children.forEach((w) => (w.rotation.z = -b.x / SUB / 0.13)); });
    this.doorMeshes.forEach((d, i) => { d.k += ((S.doors[i] ? 1 : 0) - d.k) * (1 - Math.exp(-dt * 12)); d.node.scale.y = 1 - d.k * 0.9; d.node.position.y = d.y + d.h * d.k * 0.9; });
    S.dogs.forEach((d, i) => this.dogNodes[i].update(d.x / SUB, d.y / SUB, d.dir, d.phase, now, S.tick, flow));
    this.winds.forEach(({ streaks, sock, i }) => {
      const w = L.def.winds![i], on = windOn(L, i, S.tick), soon = !on && windOn(L, i, S.tick + 60);
      const mat = streaks.material as THREE.MeshBasicMaterial; mat.opacity += ((on ? 0.8 : soon ? 0.25 : 0) - mat.opacity) * (1 - Math.exp(-dt * 8)); streaks.visible = mat.opacity > 0.02;
      for (let j = 0; j < streaks.count; j++) {
        const fx = ((((j * 0.618 + (t * w.v * 1.6) / w.w) % 1) + 1) % 1), fy = (j * 0.383 + 0.1) % 1;
        const edge = Math.min(1, Math.min(fx, 1 - fx) * 8);
        m.makeScale(edge, 1, 1).setPosition(w.x + 0.5 + fx * (w.w - 1), w.y + 0.3 + fy * (w.h - 0.6), -0.35 + ((j * 0.77) % 1) * 1.1); streaks.setMatrixAt(j, m);
      }
      streaks.instanceMatrix.needsUpdate = true;
      const c = sock.getObjectByName('sock')!, droop = on ? Math.sin(now * 9) * 0.08 : soon ? -0.7 * Math.sign(w.v) : -1.25 * Math.sign(w.v);
      c.rotation.z += (droop - c.rotation.z) * (1 - Math.exp(-dt * 7));
    });
    this.hatchKick *= Math.exp(-dt * 4); this.gateKick *= Math.exp(-dt * 3);
    this.hatchFlap.children.forEach((c, j) => (c.rotation.x = Math.sin(now * 14 + j) * 0.1 * this.hatchKick - this.hatchKick * 1.1));
    (this.gateGlow.material as THREE.MeshBasicMaterial).opacity = 0.14 + this.gateKick * 0.75;
    this.gateBeacon.scale.setScalar(1 + this.gateKick * 0.9 + Math.sin(now * 3) * 0.04);
    this.backdrop.update?.(S, now, dt);
  }
  free() { this.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}

export function buildBlock(kind: 'trolley' | 'crate'): THREE.Mesh {
  if (kind === 'crate') return mesh(merge([paint(box(0.98, 0.98, 1.1, 0.05), 0xc97b2c, at(0, 0.49, 0)), paint(box(0.2, 1, 1.115, 0.01, 1), 0xecd6ac, at(0, 0.49, 0)), paint(box(0.3, 0.02, 1.12, 0.01, 1), 0xb0661f, at(0, 0.985, 0))]));
  const S = 0xc3c8d4, m = mesh(merge([
    paint(box(0.98, 0.09, 1.0, 0.03), S, at(0, 0.945, 0)), paint(box(0.94, 0.08, 0.95, 0.03), S, at(0, 0.24, 0)),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => paint(cyl(0.035, 0.72, 0.035, 10), S, at(x * 0.43, 0.6, z * 0.43)))),
    paint(box(0.7, 0.44, 0.7, 0.06), 0xe5342b, at(-0.02, 0.5, 0)), paint(box(0.1, 0.46, 0.72, 0.01, 1), 0xf7efd9, at(-0.02, 0.5, 0)),
  ]), toy);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const w = mesh(merge([paint(cyl(0.13, 0.09, 0.13, 18), 0x26222c, at(0, 0, 0, Math.PI / 2)), paint(box(0.16, 0.03, 0.1, 0.005, 1), 0xc3c8d4)])); w.position.set(x * 0.34, 0.13, z * 0.4); m.add(w); }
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
