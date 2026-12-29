import * as THREE from 'three';
import type { Level } from '../sim/level';
import { SUB, type Bag, type Dir, type ItemKind, type SimEvent, type SimState } from '../sim/types';
import { BAG } from '../sim/tuning';
import { Crowd, topOf } from './crowd';
import { frameLevel, type Cover } from './framing';
import { Effects } from './fx';
import { Preview } from './preview';
import { Scenery } from './scenery';
import { GOLD } from './palette';
import { studio } from './studio';
import { clock, eye, screen, screenOn, viewProjection } from './water';

export interface ViewOptions { quality: 'low' | 'medium' | 'high'; calm: boolean; contrast: boolean }

/** Pixels to a unit when a phone starts close up, and the least it backs off to when the crowd spreads out. */
const CLOSE = 36, FAR = 26;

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
  /** One preview for each player. */
  private ghosts = [new Preview(), new Preview()];
  /** Previews are drawn last, on top of water too. */
  private over = new THREE.Scene();
  private state: SimState | null = null; private first = true;
  private bankRoll = 0;
  /** Camera: centre and how many units tall the picture is. */
  private cam = { x: 0, y: 0, h: 10 }; private want = { x: 0, y: 0, h: 10 }; private fit = { x: 0, y: 0, h: 10 };
  private shake = 0;
  private size = { w: 0, h: 0 };
  /** Fraction of the picture hidden under the top bar, so the level is framed below it. */
  margin = { top: 0.17, bottom: 0.08 };
  /** Exact shapes of the bars over the picture, if known. The level may then use the gaps between them. Null keeps clear of the whole `margin`. */
  covers: Cover[] | null = null;
  /** On a phone the picture starts close up and keeps the crowd in view until the player moves it. */
  private follow = false;
  opts: ViewOptions = { quality: 'high', calm: false, contrast: false };

  constructor(readonly canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.crowd.floorAt = (x, y) => this.floorAt(x, y); this.crowd.roomAt = (x, y) => this.roomAt(x, y);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.crowd, this.fx); this.over.add(...this.ghosts);
    this.setOptions({});
  }

  setOptions(o: Partial<ViewOptions>) {
    Object.assign(this.opts, o);
    const { quality, calm, contrast } = this.opts;
    this.crowd.calm = calm; this.crowd.contrast = contrast; if (this.scenery) { this.scenery.calm = calm; this.scenery.setContrast(contrast); } this.fx.amount = calm ? 0.35 : 1;
    this.renderer.shadowMap.enabled = quality !== 'low';
    const s = quality === 'high' ? 2048 : 1024; this.sun.shadow.radius = quality === 'high' ? 4.6 : 2.2;
    if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.size.w = 0;
  }

  load(L: Level, gateName = 'Gate 7') {
    this.scenery?.free(); if (this.scenery) this.scene.remove(this.scenery);
    this.level = L; this.crowd.reset(); this.fx.clearAll(); this.clearPreview(); this.bankRoll = 0; this.first = true;
    const s = (this.scenery = new Scenery(L, gateName)), t = s.theme;
    this.scene.add(s); this.crowd.sunset = t.backdrop === 'roof';
    s.calm = this.opts.calm; s.setContrast(this.opts.contrast);
    this.scene.background = new THREE.Color(t.wallTop); this.scene.environment = studio(this.renderer, t);
    this.sun.color.set(t.sun); this.sun.intensity = t.sunPower;
    this.hemi.color.set(t.ambient); this.hemi.groundColor.set(t.ground); this.hemi.intensity = t.ambientPower;
    this.scene.environmentIntensity = t.env; this.scene.environmentRotation.y = t.from[0] < 0 ? Math.PI * 0.35 : 0;
    // The sun and its shadow cover the whole level and a margin, and never move.
    const half = Math.max(L.w / 2, 8) + 5, vert = L.h / 2 + 7, sc = this.sun.shadow.camera;
    this.sun.position.set(L.w / 2 + t.from[0], L.h / 2 + t.from[1], t.from[2]); this.sun.target.position.set(L.w / 2, L.h / 2 - 1, 0);
    sc.left = -half; sc.right = half; sc.top = vert; sc.bottom = -vert; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix();
    this.frame(true);
  }
  /** Set by the editor to steer the camera itself: centre and height in units. Null frames the whole level. */
  manual: { x: number; y: number; h: number } | null = null;
  /** Frames everything that matters in the level, as close as the bars allow. Small touch screens then start closer still, at the hatch. */
  frame(now = false, keep = false) {
    const L = this.level; if (!L) return;
    const { follow, zoomed } = this; this.follow = false;
    if (this.manual) { this.fit = { ...this.manual }; this.want = { ...this.manual }; if (now) this.cam = { ...this.manual }; return; }
    const { top, bottom } = this.margin;
    const shot = (covers: Cover[], head: number) => frameLevel(L, this.camera.aspect, covers, bottom, head), { covers } = this, { shelf } = L.def;
    this.fit = shot([{ l: -1, t: -1, r: 2, b: top }, { l: -1, t: 1 - bottom, r: 2, b: 2 }], 2);
    // Between the bars there has to be room for whoever is thrown or floats up as well.
    if (covers) { const near = shot(covers, shelf.spring || shelf.balloons ? 4 : 2); if (near.h < this.fit.h) this.fit = near; }
    // Bars that only changed their width do not take away what the player has zoomed in on.
    if (keep && zoomed) { this.follow = follow; this.clamp(); return; }
    this.want = { ...this.fit };
    if (this.size.h && this.size.h < 520 && this.size.h / this.fit.h < CLOSE - 4 && matchMedia('(pointer: coarse)').matches) {
      this.follow = true; const h = (this.want.h = this.size.h / CLOSE), { x, y } = L.def.hatch; this.want.x = this.across(x); this.want.y = y + 0.7 + (h * (top - bottom)) / 2; this.clamp();
    }
    if (now) this.cam = { ...this.want };
  }
  /** Sideways, a close-up does not look past the ends of the level more than it must. */
  private across(x: number) { const W = this.level!.w, half = Math.min((this.want.h * this.camera.aspect) / 2 - 1, W / 2); return Math.max(half, Math.min(W - half, x)); }
  /** Keeps the crowd in the picture: moves no more than it must, and goes with most of them if they part. */
  private track(S: SimState) {
    const xs: number[] = [], ys: number[] = []; for (const b of S.bags) { const w = this.crowd.where(b.id); if (w && b.phase !== 'home' && b.phase !== 'lost') { xs.push(w.x); ys.push(w.y); } }
    if (!xs.length) return;
    const { want: w, margin: { top, bottom } } = this, need = Math.max((Math.max(...ys) - Math.min(...ys) + 3.2) / (1 - top - bottom), (Math.max(...xs) - Math.min(...xs) + 3) / this.camera.aspect);
    w.h = Math.min(this.fit.h, Math.max(this.size.h / CLOSE, Math.min(this.size.h / FAR, need)));
    const to = (v: number[], c: number, size: number, under: number, over: number) => {
      v.sort((a, b) => a - b); let lo = v[0] - under, hi = v[v.length - 1] + over;
      if (hi - lo > size) { const m = v[v.length >> 1]; lo = m - under; hi = m + over; }
      return Math.max(hi - size / 2, Math.min(lo + size / 2, c));
    }, off = (w.h * (top - bottom)) / 2;
    w.x = this.across(to(xs, w.x, w.h * this.camera.aspect, 1.5, 1.5)); w.y = to(ys, w.y - off, w.h * (1 - top - bottom), 1, 2.2) + off; this.clamp();
  }
  /** Free height above a floor, up to 4 units. */
  private roomAt(x: number, y: number): number { const L = this.level!, c = Math.floor(x); if (c < 0 || c >= L.w) return 4; for (let r = Math.max(0, Math.floor(y + 0.9)); r < Math.min(L.h, y + 4); r++) if (L.cells[r * L.w + c]) return r - y; return 4; }
  /** Top of whatever is below a point: floor, block or ladder. */
  private floorAt(x: number, y: number): number | null {
    const L = this.level!, S = this.state, c = Math.floor(x); let best: number | null = null;
    if (c >= 0 && c < L.w) for (let r = Math.min(L.h - 1, Math.floor(y + 0.06) - 1); r >= 0; r--) if (L.cells[r * L.w + c]) { best = r + 1; break; }
    if (S) { for (const b of S.blocks) { const top = b.y / SUB + 1; if (Math.abs(x - b.x / SUB) <= 0.5 && top <= y + 0.06 && (best === null || top > best)) best = top; } for (const b of S.bags) { const l = b.ladder; if (l && l.mode === 'bridge' && b.open && x * SUB >= l.x0 && x * SUB <= l.x1 && l.y / SUB <= y + 0.06 && (best === null || l.y / SUB > best)) best = l.y / SUB + 0.05; } }
    return best;
  }
  /** Zooms by a factor about a point on screen, and pans by screen pixels. */
  zoom(f: number, sx: number, sy: number) {
    this.follow = false;
    const before = this.toWorld(sx, sy), h = Math.max(5, Math.min(this.fit.h, this.want.h * f)), k = h / this.want.h;
    this.want = { h, x: before.x + (this.want.x - before.x) * k, y: before.y + (this.want.y - before.y) * k }; this.clamp();
  }
  pan(dx: number, dy: number) { this.follow = false; const u = this.want.h / this.size.h; this.want.x -= dx * u; this.want.y += dy * u; this.clamp(); }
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
      const c = this.toScreen(w.x, w.y + topOf(b.kind) * 0.55, w.z), dx = Math.max(0, Math.abs(sx - c.x) - BAG[b.kind].half / SUB * this.scale * 0.7), dy = Math.max(0, Math.abs(sy - c.y) - topOf(b.kind) * this.scale * 0.55);
      const near = Math.hypot(sx - c.x, sy - c.y), out = Math.hypot(dx, dy);
      if (out > reach) continue;
      const d = near + out * 2 - (prefer?.(b) ? 60 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /** Shows what would happen if this bag (holding these items) were flicked that way right now. Each player has a slot. */
  preview(S: SimState, b: Bag, dir: Dir, items: ItemKind[] = b.items, slot = 0) { this.ghosts[slot].show(this.level!, S, b, dir, items); }
  /** Clears one player's preview, or all of them. */
  clearPreview(slot?: number) { this.ghosts.forEach((g, i) => { if (slot === undefined || slot === i) g.hide(); }); }

  /** Turns simulation events into dust, splashes, confetti and wobble. */
  react(events: SimEvent[], bag: (id: number) => Bag) {
    for (const e of events) {
      const x = e.x / SUB, y = e.y / SUB;
      switch (e.type) {
        case 'land': if (e.value! > 200) { this.crowd.land(e.bag, e.value! / SUB); this.fx.dust(x, y, 4 + Math.min(6, e.value! / 500)); } break;
        case 'throw': if (!e.value) { this.crowd.land(e.bag, -1.5); this.fx.burst(x, y + 1.2, GOLD, 8); this.boingNear(e); } break;
        case 'turn': this.fx.dust(x, y, 2); break;
        case 'bonk': this.crowd.dizzy(e.bag); this.crowd.land(e.bag, 1.2); this.fx.burst(x, y + 1, 0xffffff, 6); break;
        case 'splash': this.fx.splash(x, y + 0.3); break;
        case 'float': this.fx.splash(x, y - 0.3, 10); break;
        case 'thump': this.fx.dust(x, y, 10); this.shake = 0.12; break;
        case 'home': this.fx.confetti(x, y + 0.8); if (this.scenery) this.scenery.gateKick = 1; break;
        case 'spawn': if (this.scenery) this.scenery.hatchKick = 1; break;
        case 'pop': this.fx.burst(x, y + 2, 0xff6fae, 14); break;
        case 'ring': this.fx.burst(x, y + 1.6, GOLD, 12); break;
        case 'pack': this.crowd.land(e.bag, 0.6); this.fx.burst(x, y + 1.2, 0xffffff, 7); break;
        case 'open': case 'close': this.fx.dust(x, y + 0.7, 2, 0xffffff); break;
        case 'freeze': this.fx.burst(x, y + 0.6, 0xaee6ff, 7); break;
        case 'blockland': this.fx.dust(x, y, 8); this.shake = 0.08; break;
        case 'dogwake': this.fx.burst(x, y + 1.3, 0xff4b3a, 8); break;
      }
      void bag;
    }
  }
  /** Set by the caller so the right spring bounces. */
  springOwners: () => Bag[] = () => [];
  private boingNear(e: SimEvent) { for (const o of this.springOwners()) if (Math.abs(o.x - e.x) < 200 && Math.abs(o.y - e.y) < 1000) this.crowd.boing(o.id); }

  /** Draws any other scene (title, story) with the shared renderer. Lends it the studio reflections if it has none, and keeps a perspective camera's shape right. */
  renderScene(scene: THREE.Scene, camera: THREE.Camera) {
    this.resize();
    if (!scene.environment) scene.environment = studio(this.renderer);
    if (camera instanceof THREE.PerspectiveCamera && camera.aspect !== this.camera.aspect) { camera.aspect = this.camera.aspect; camera.updateProjectionMatrix(); }
    this.renderer.info.reset(); this.renderer.render(scene, camera);
  }

  render(S: SimState, dt: number, now: number, flow: number, bank = 0) {
    const t0 = performance.now(), { calm, quality } = this.opts, scenery = this.scenery!;
    this.resize();
    if (this.follow) this.track(S);
    const k = 1 - Math.exp(-dt * (this.follow ? 2.5 : 9)), c = this.cam, w = this.want, snap = this.first; this.first = false;
    c.x += (w.x - c.x) * k; c.y += (w.y - c.y) * k; c.h += (w.h - c.h) * k;
    this.state = S; this.crowd.boost = Math.max(1, Math.min(1.35, 84 / this.scale));
    this.crowd.update(S, 0, dt, now, flow);
    scenery.update(S, snap ? 10 : dt, now, flow);
    this.fx.update(flow === 0 ? 0 : dt);
    this.shake *= Math.exp(-dt * 9);
    const sh = calm ? 0 : this.shake, cam = this.camera, dist = c.h / 2 / Math.tan((cam.fov * Math.PI) / 360), roll = (calm ? 0.35 : 1) * bank * 0.13;
    this.bankRoll = snap ? roll : this.bankRoll + (roll - this.bankRoll) * (1 - Math.exp(-dt * 6));
    cam.position.set(c.x + Math.sin(now * 61) * sh, c.y + dist * 0.115 + Math.cos(now * 47) * sh, dist);
    cam.up.set(-Math.sin(this.bankRoll), Math.cos(this.bankRoll), 0);
    cam.lookAt(c.x, c.y - 0.1, 0); cam.updateMatrixWorld();
    cam.near = Math.max(1, dist - 12); cam.far = dist + 90; cam.updateProjectionMatrix();
    const t1 = performance.now(), r = this.renderer, wet = scenery.overlay.children.length > 0;
    r.info.reset(); r.render(this.scene, cam);
    if (wet) {
      // Water mirrors the picture drawn so far.
      const copy = quality !== 'low' ? this.grab() : null;
      screen.value = copy; screenOn.value = copy ? 1 : 0; clock.value = calm ? 0 : now; eye.value.copy(cam.position); viewProjection.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      r.autoClear = false; r.render(scenery.overlay, cam); r.autoClear = true;
    }
    if (this.ghosts.some((g) => g.busy)) { r.autoClear = false; r.render(this.over, cam); r.autoClear = true; }
    const t2 = performance.now(); this.cost.update += (t1 - t0 - this.cost.update) * 0.05; this.cost.submit += (t2 - t1 - this.cost.submit) * 0.05;
  }
  private copy: THREE.FramebufferTexture | null = null;
  private grab() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (!this.copy || this.copy.image.width !== s.x || this.copy.image.height !== s.y) { this.copy?.dispose(); this.copy = new THREE.FramebufferTexture(s.x, s.y); this.copy.minFilter = this.copy.magFilter = THREE.LinearFilter; this.copy.generateMipmaps = false; }
    this.renderer.copyFramebufferToTexture(this.copy); return this.copy;
  }
  private cost = { update: 0, submit: 0 };
  /** Numbers for the last frame: draw calls and triangles with shadows, and smoothed milliseconds of our own work and of handing it to the graphics driver. */
  stats() { const { calls, triangles } = this.renderer.info.render; return { calls, triangles, updateMs: this.cost.update, submitMs: this.cost.submit }; }
}
