import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ladderFrom, traceThrow } from '../sim/sim';
import type { Level } from '../sim/level';
import { SUB, type Bag, type Dir, type ItemKind, type SimEvent, type SimState } from '../sim/types';
import { BAG, T } from '../sim/tuning';
import { Crowd, topOf } from './crowd';
import { Effects } from './fx';
import { at, ball, box, merge, paint } from './geo';
import { ladderGeometry } from './items';
import { Scenery } from './scenery';
import { GOLD } from './palette';

export interface ViewOptions { quality: 'low' | 'medium' | 'high'; calm: boolean; contrast: boolean }

/** Owns the 3D picture. Give it a state each frame; it never changes one. */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 16 / 9, 1, 200);
  readonly crowd = new Crowd();
  readonly fx = new Effects();
  scenery: Scenery | null = null;
  private level: Level | null = null;
  private sun = new THREE.DirectionalLight(); private hemi = new THREE.HemisphereLight();
  private ghosts = new THREE.Group();
  private bankRoll = 0;
  /** Camera: centre and how many units tall the picture is. */
  private cam = { x: 0, y: 0, h: 10 }; private want = { x: 0, y: 0, h: 10 }; private fit = { x: 0, y: 0, h: 10 };
  private shake = 0;
  private size = { w: 0, h: 0 };
  /** Fraction of the picture hidden under the top bar, so the level is framed below it. */
  margin = { top: 0.17, bottom: 0.08 };
  opts: ViewOptions = { quality: 'high', calm: false, contrast: false };

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose();
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.025; this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.crowd, this.fx, this.ghosts);
  }

  setOptions(o: Partial<ViewOptions>) {
    Object.assign(this.opts, o);
    const { quality, calm } = this.opts;
    this.crowd.calm = calm; this.fx.amount = calm ? 0.35 : 1;
    this.renderer.shadowMap.enabled = quality !== 'low';
    const s = quality === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.size.w = 0;
  }

  load(L: Level, gateName = 'Gate 7') {
    this.scenery?.free(); if (this.scenery) this.scene.remove(this.scenery);
    this.level = L; this.crowd.reset(); this.fx.clearAll(); this.bankRoll = 0;
    const s = (this.scenery = new Scenery(L, gateName)), t = s.theme;
    this.scene.add(s);
    this.scene.background = new THREE.Color(t.sky[0]);
    this.sun.color.set(t.sun); this.sun.intensity = t.sunPower;
    this.hemi.color.set(t.ambient); this.hemi.groundColor.set(t.ground); this.hemi.intensity = t.ambientPower;
    this.scene.environmentIntensity = t.env;
    this.frame(true);
  }
  /** Frames the whole level. */
  frame(now = false) {
    const L = this.level; if (!L) return;
    let lo = L.h, hi = 0;
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) if (L.cells[r * L.w + c]) { lo = Math.min(lo, r); hi = Math.max(hi, r + 1); }
    lo = Math.max(-0.4, Math.min(lo - 2.2, L.def.gate.y - 2.5));
    hi = Math.min(L.h + 0.5, Math.max(hi + 1.8, L.def.gate.y + 3.6, L.def.hatch.y + 3.2));
    const aspect = this.camera.aspect, usable = 1 - this.margin.top - this.margin.bottom;
    const h = Math.max((hi - lo) / usable, (L.w + 0.6) / aspect);
    this.fit = { h, x: L.w / 2, y: (lo + hi) / 2 + (h * (this.margin.top - this.margin.bottom)) / 2 };
    this.want = { ...this.fit }; if (now) this.cam = { ...this.fit };
  }
  /** Zooms by a factor about a point on screen, and pans by screen pixels. */
  zoom(f: number, sx: number, sy: number) {
    const before = this.toWorld(sx, sy), h = Math.max(5, Math.min(this.fit.h, this.want.h * f)), k = h / this.want.h;
    this.want = { h, x: before.x + (this.want.x - before.x) * k, y: before.y + (this.want.y - before.y) * k }; this.clamp();
  }
  pan(dx: number, dy: number) { const u = this.want.h / this.size.h; this.want.x -= dx * u; this.want.y += dy * u; this.clamp(); }
  private clamp() {
    const { want: w, fit: f } = this, s = 1 - w.h / f.h, a = this.camera.aspect;
    w.x = Math.max(f.x - (f.h * a * s) / 2, Math.min(f.x + (f.h * a * s) / 2, w.x)); w.y = Math.max(f.y - (f.h * s) / 2, Math.min(f.y + (f.h * s) / 2, w.y));
  }
  get zoomed() { return this.want.h < this.fit.h * 0.98; }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, q = this.opts.quality, r = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.25 : 1);
    if (w === this.size.w && h === this.size.h || !w || !h) return;
    this.size = { w, h }; this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.frame(true);
  }

  private ray = new THREE.Raycaster(); private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  /** Screen pixels (relative to the canvas) to level units. */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    this.ray.setFromCamera(new THREE.Vector2((sx / this.size.w) * 2 - 1, 1 - (sy / this.size.h) * 2), this.camera);
    const p = new THREE.Vector3(); this.ray.ray.intersectPlane(this.plane, p);
    return { x: p.x, y: p.y };
  }
  toScreen(x: number, y: number, z = 0): { x: number; y: number } {
    const p = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h };
  }
  /** Pixels per unit, for sizing things drawn over the picture. */
  get scale() { return this.size.h / this.cam.h; }

  /** The bag under a point, choosing generously and preferring ones that can be used. */
  pick(S: SimState, sx: number, sy: number, reach = 34, prefer?: (b: Bag) => boolean): Bag | null {
    let best: Bag | null = null, bd = Infinity;
    for (const b of S.bags) {
      const w = this.crowd.where(b.id); if (!w || b.phase === 'home' || b.phase === 'lost' || b.phase === 'carried') continue;
      const c = this.toScreen(w.x, w.y + topOf(b.kind) * 0.55), dx = Math.max(0, Math.abs(sx - c.x) - BAG[b.kind].half / SUB * this.scale * 0.7), dy = Math.max(0, Math.abs(sy - c.y) - topOf(b.kind) * this.scale * 0.55);
      const near = Math.hypot(sx - c.x, sy - c.y), out = Math.hypot(dx, dy);
      if (out > reach) continue;
      const d = near + out * 2 - (prefer?.(b) ? 60 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /* ---- previews ---- */
  private ghostMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.85, depthTest: false });
  private zoneMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  private badMat = new THREE.MeshBasicMaterial({ color: 0xff4b3a, transparent: true, opacity: 0.9, depthTest: false });
  private ghostKey = '';
  clearPreview() { if (this.ghostKey) { this.ghosts.clear(); this.ghostKey = ''; } }
  /** Shows what would happen if this bag (holding these items) were flicked that way right now. */
  preview(S: SimState, b: Bag, dir: Dir, items: ItemKind[] = b.items) {
    const L = this.level!, key = `${b.id}|${dir}|${items}|${b.x}|${b.y}|${b.phase}|${S.tick >> 3}`;
    if (key === this.ghostKey) return;
    this.ghosts.clear(); this.ghostKey = key;
    const x = b.x / SUB, y = b.y / SUB, add = (g: THREE.BufferGeometry, m: THREE.Material, px = 0, py = 0, pz = 0.6, rz = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); o.rotation.set(0, ry, rz); o.renderOrder = 20; this.ghosts.add(o); return o; };
    const dot = (px: number, py: number, m = this.ghostMat, r = 0.07) => add(DOT, m, px, py).scale.setScalar(r);
    const zone = (x0: number, y0: number, x1: number, y1: number) => {
      const c = L.def; x0 = Math.max(0, x0); x1 = Math.min(c.map[0].length, x1);
      add(new THREE.PlaneGeometry(x1 - x0, y1 - y0), this.zoneMat, (x0 + x1) / 2, (y0 + y1) / 2);
      const e = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, d]) => new THREE.Vector3(a, d, 0.62))), new THREE.LineBasicMaterial({ color: GOLD, depthTest: false })); e.renderOrder = 21; this.ghosts.add(e);
    };
    const arrow = (px: number, py: number, d: number, m = this.ghostMat) => add(ARROW, m, px, py, 0.62, d > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (const item of items) switch (item) {
      case 'ladder': {
        const s = b.phase === 'walk' ? ladderFrom(L, S, b.x, b.y, dir) : null;
        if (!s) break;
        if (s.mode === 'bridge') add(ladderGeometry((s.x1 - s.x0) / SUB, true), this.ghostMat, s.x0 / SUB, y + 0.06, 0.3);
        else if (s.mode === 'climb') add(ladderGeometry((s.yt - s.yb) / SUB + 0.2, false), this.ghostMat, s.xf / SUB, s.yb / SUB, 0.3, Math.PI / 2);
        else { add(ladderGeometry(4, true), this.badMat, x + dir * 0.5, y + 0.08, 0.3, 0, dir > 0 ? 0 : Math.PI); add(CROSS, this.badMat, x + dir * 2.5, y + 0.9); }
        break;
      }
      case 'spring': {
        const t = traceThrow(L, S, b, dir), n = t.path.length;
        t.path.forEach(([px, py], i) => { if (i % 2 === 0 || i === n - 1) dot(px / SUB, py / SUB + 0.45, t.end === 'lost' ? this.badMat : this.ghostMat, 0.075); });
        const [ex, ey] = t.path[n - 1];
        if (t.end === 'lost') add(CROSS, this.badMat, ex / SUB, Math.max(0, ey / SUB) + 0.5); else add(RING, this.ghostMat, ex / SUB, ey / SUB + 0.06, 0.3).rotation.x = -Math.PI / 2.3;
        break;
      }
      case 'fan': { const r = T.fanRange / SUB; zone(dir > 0 ? x : x - r, y, dir > 0 ? x + r : x, y + 3.5); for (let i = 1; i < 4; i++) arrow(x + dir * i * 1.5, y + 1.75, dir); break; }
      case 'magnet': { const r = T.magnetRange / SUB; zone(dir > 0 ? x : x - r, y, dir > 0 ? x + r : x, y + 1.5); for (let i = 1; i < 4; i++) arrow(x + dir * i * 1.5, y + 0.75, -dir); break; }
      case 'clock': { const r = T.clockRadius / SUB, o = add(new THREE.RingGeometry(r - 0.06, r, 64), this.ghostMat, x, y + 0.5); void o; add(new THREE.CircleGeometry(r, 48), this.zoneMat, x, y + 0.5);
        for (const d of S.dogs) if (Math.hypot(d.x - b.x, d.y - b.y) <= T.dogHears) add(BANG, this.badMat, d.x / SUB, d.y / SUB + 1.5); break; }
      case 'cactus': arrow(x - 1, y + 0.6, -1); arrow(x + 1, y + 0.6, 1); break;
      case 'balloons': for (let i = 0; i < 4; i++) { const a = add(ARROW, this.ghostMat, x, y + 3 + i * 0.7); a.scale.setScalar(1 - i * 0.15); } break;
      case 'umbrella': { let gy = Math.floor(y) ; while (gy > 0 && !L.cells[(gy - 1) * L.w + Math.floor(x)]) gy--; if (b.phase === 'air') for (let i = 0; i < 4; i++) add(ARROW, this.ghostMat, x, Math.max(gy, y - 0.6 - i * 0.7), 0.62, Math.PI); else arrow(x + dir * 0.9, y + 1.4, dir); break; }
      case 'duck': arrow(x + dir * 1.2, y + 0.5, dir); arrow(x + dir * 1.9, y + 0.5, dir); break;
    }
  }

  /** Turns simulation events into dust, splashes, confetti and wobble. */
  react(events: SimEvent[], bag: (id: number) => Bag) {
    for (const e of events) {
      const x = e.x / SUB, y = e.y / SUB;
      switch (e.type) {
        case 'land': if (e.value! > 200) { this.crowd.land(e.bag, e.value! / SUB); this.fx.dust(x, y, 4 + Math.min(6, e.value! / 500)); } break;
        case 'throw': if (!e.value) { this.crowd.land(e.bag, -1.5); this.fx.burst(x, y + 1.2, GOLD, 8); this.boingNear(e); } break;
        case 'turn': this.fx.dust(x, y, 2); break;
        case 'bonk': this.fx.burst(x, y + 1, 0xffffff, 6); break;
        case 'splash': this.fx.splash(x, y + 0.3); break;
        case 'float': this.fx.splash(x, y - 0.3, 10); break;
        case 'thump': this.fx.dust(x, y, 10); this.shake = 0.12; break;
        case 'home': this.fx.confetti(x, y + 0.8); if (this.scenery) this.scenery.gateKick = 1; break;
        case 'spawn': if (this.scenery) this.scenery.hatchKick = 1; break;
        case 'pop': this.fx.burst(x, y + 2, 0xff6fae, 14); break;
        case 'ring': this.fx.burst(x, y + 1.6, GOLD, 12); break;
        case 'pack': this.crowd.land(e.bag, 0.6); this.fx.burst(x, y + 1.2, 0xffffff, 7); break;
        case 'open': case 'close': this.fx.dust(x, y + 0.7, 2, 0xffffff); break;
        case 'blockland': this.fx.dust(x, y, 8); this.shake = 0.08; break;
        case 'dogwake': this.fx.burst(x, y + 1.3, 0xff4b3a, 8); break;
      }
      void bag;
    }
  }
  /** Set by the caller so the right spring bounces. */
  springOwners: () => Bag[] = () => [];
  private boingNear(e: SimEvent) { for (const o of this.springOwners()) if (Math.abs(o.x - e.x) < 200 && Math.abs(o.y - e.y) < 1000) this.crowd.boing(o.id); }

  render(S: SimState, dt: number, now: number, flow: number, bank = 0) {
    this.resize();
    const k = 1 - Math.exp(-dt * 9), c = this.cam, w = this.want;
    c.x += (w.x - c.x) * k; c.y += (w.y - c.y) * k; c.h += (w.h - c.h) * k;
    this.crowd.update(S, 0, dt, now, flow);
    this.scenery?.update(S, dt, now, flow);
    this.fx.update(flow === 0 ? 0 : dt);
    this.shake *= Math.exp(-dt * 9);
    const sh = this.opts.calm ? 0 : this.shake, cam = this.camera, dist = c.h / 2 / Math.tan((cam.fov * Math.PI) / 360);
    this.bankRoll += ((this.opts.calm ? 0.35 : 1) * bank * 0.13 - this.bankRoll) * (1 - Math.exp(-dt * 6));
    cam.position.set(c.x + Math.sin(now * 61) * sh, c.y + dist * 0.115 + Math.cos(now * 47) * sh, dist);
    cam.up.set(Math.sin(this.bankRoll), Math.cos(this.bankRoll), 0);
    cam.lookAt(c.x, c.y - 0.1, 0); cam.updateMatrixWorld();
    cam.near = Math.max(1, dist - 12); cam.far = dist + 90; cam.updateProjectionMatrix();
    const s = this.sun, L = this.level!, half = Math.max(L.w / 2, 8) + 4, vert = L.h / 2 + 5;
    s.position.set(L.w / 2 + 7, L.h / 2 + 15, 17); s.target.position.set(L.w / 2, L.h / 2 - 1, 0);
    const sc = s.shadow.camera; if (sc.right !== half || sc.top !== vert) { sc.left = -half; sc.right = half; sc.top = vert + 2; sc.bottom = -vert - 2; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix(); sc.top = vert; }
    this.renderer.render(this.scene, cam);
  }
}
const DOT = ball(1, 10), RING = new THREE.TorusGeometry(0.5, 0.06, 8, 32);
const ARROW = merge([paint(new THREE.ConeGeometry(0.2, 0.32, 3), 0xffffff), paint(box(0.1, 0.24, 0.02, 0.01, 1), 0xffffff, at(0, -0.24, 0))]);
const CROSS = merge([paint(box(0.75, 0.15, 0.05, 0.03, 1), 0xffffff, at(0, 0, 0, 0, 0, 0.78)), paint(box(0.75, 0.15, 0.05, 0.03, 1), 0xffffff, at(0, 0, 0, 0, 0, -0.78))]);
const BANG = merge([paint(box(0.14, 0.42, 0.06, 0.04, 1), 0xffffff, at(0, 0.12, 0)), paint(ball(0.09, 10), 0xffffff, at(0, -0.24, 0))]);
