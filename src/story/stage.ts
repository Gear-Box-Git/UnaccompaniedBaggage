import * as THREE from 'three';
import { ball, box, matte, metal, paint, toy } from '../render/geo';
import type { BagKind, SimEventType } from '../sim/types';
import { Cast } from './cast';
import { freeTags } from './tags';
import { c01, lin, mix, rnd, smooth, type Ease } from './time';

/** Where the camera stands, what it looks at, and how wide it sees. */
export type Cam = [x: number, y: number, z: number, lookX: number, lookY: number, lookZ: number, fov?: number];
export interface Shot {
  /** When it cuts in. */
  at: number; from: Cam; to?: Cam;
  /** The move runs over these seconds of the scene; the whole shot if left out. */
  move?: [number, number]; ease?: Ease;
  /** Reduced motion holds this instead of moving (the end of the move if left out). */
  calm?: Cam;
  /** Travels with something: added to the camera and what it looks at. */
  track?: (t: number) => [number, number, number];
  shake?: (t: number) => number;
}
export type Cue = [t: number, what: { music: string } | { sound: SimEventType; bag?: BagKind; value?: number }];
export interface Scene {
  length: number; shots: Shot[]; cues: Cue[];
  /** Puts everything where it belongs at t. */
  frame(t: number): void;
  /** Closing circle: where on screen (0 to 1) it shuts. */
  iris?: { in?: [number, number]; out?: [number, number]; soft?: boolean };
}
export type Script = (s: Stage) => Scene;

type BitKind = 'puff' | 'drop' | 'tag' | 'spark';
interface Burst { kind: BitKind; t: number; x: number; y: number; z: number; n: number; colour: number; power: number; every?: number; until?: number }
const TAGS = [0xffd21f, 0xe5342b, 0x1b86d8, 0x17ab8e, 0xf0629f, 0xf7f3ea], MANY = 260;

/** Dust, drops and confetti as a pure function of time. */
class Bits extends THREE.Group {
  list: Burst[] = []; amount = 1;
  private meshes: Record<BitKind, THREE.InstancedMesh>;
  constructor() {
    super();
    const make = (g: THREE.BufferGeometry, m: THREE.Material) => { const i = new THREE.InstancedMesh(paint(g, 0xffffff), m, MANY); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3), 3); i.frustumCulled = false; this.add(i); return i; };
    this.meshes = {
      puff: make(ball(1, 10), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.7, depthWrite: false })),
      drop: make(ball(1, 8), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, envMapIntensity: 1.5 })),
      tag: make(box(1, 1.5, 0.12, 0.05, 1), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })),
      spark: make(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ vertexColors: true })),
    };
  }
  update(t: number) {
    const n: Record<BitKind, number> = { puff: 0, drop: 0, tag: 0, spark: 0 }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const one = (b: Burst, t0: number, seed: number) => {
      const life = b.kind === 'puff' ? 0.8 : b.kind === 'spark' ? 0.45 : b.kind === 'drop' ? 1.1 : 2.1;
      if (t < t0 || t > t0 + life) return;
      for (let i = 0; i < Math.ceil(b.n * this.amount); i++) {
        const j = seed + i * 5.3, max = life * (0.6 + rnd(j) * 0.4), a = t - t0, k = 1 - a / max;
        if (k <= 0 || n[b.kind] >= MANY) continue;
        const side = rnd(j + 1) * 2 - 1, up = rnd(j + 2), deep = rnd(j + 3) * 2 - 1, p = b.power;
        let x = b.x, y = b.y, z = b.z, size = 0.05, col = b.colour, spin = 0;
        if (b.kind === 'puff') { const d = 1 - Math.exp(-3.4 * a); x += side * d * 0.6 * p; y += (0.05 + up * 0.35) * d * p; z += deep * d * 0.3 * p; size = (0.07 + rnd(j + 4) * 0.08) * (1.5 - k * 0.6) * Math.sqrt(p); }
        else if (b.kind === 'drop') { x += side * 1.6 * a * p; y += (2.2 + up * 3) * a * p - 5 * a * a; z += deep * 0.7 * a * p; size = 0.035 + rnd(j + 4) * 0.045; if (i % 3 === 0) col = 0xffffff; }
        else if (b.kind === 'tag') { const d = (1 - Math.exp(-1.6 * a)) / 1.6; x += side * 3 * d * p + Math.sin(a * 5 + j) * 0.08; y += (2.4 + up * 3) * d * p - 1.5 * a * a * 0.8; z += deep * 0.8 * d; size = 0.07 + rnd(j + 4) * 0.04; if (!col) col = TAGS[i % 6]; spin = 4 + up * 8; }
        else { const an = (i / b.n) * Math.PI * 2; x += Math.cos(an) * (0.3 + 1.6 * a) * p; y += Math.sin(an) * (0.3 + 1.6 * a) * p; size = 0.07; spin = 5; }
        const r = spin * a, mesh = this.meshes[b.kind], id = n[b.kind]++;
        mesh.setMatrixAt(id, m.compose(v.set(x, y, z), q.setFromEuler(e.set(r, r * 0.7, r * 0.4)), s.setScalar(size * Math.min(1, k * 3)))); mesh.setColorAt(id, c.setHex(col));
      }
    };
    this.list.forEach((b, i) => { if (!b.every) one(b, b.t, i * 97); else for (let j = Math.max(0, Math.floor((t - b.t - 2.2) / b.every)), t0; (t0 = b.t + j * b.every) <= Math.min(t, b.until!); j++) one(b, t0, i * 97 + j * 13); });
    for (const k of Object.keys(n) as BitKind[]) { const i = this.meshes[k]; i.count = n[k]; i.visible = n[k] > 0; i.instanceMatrix.needsUpdate = true; i.instanceColor!.needsUpdate = true; }
  }
}

export interface Light { bg: number; sun: number; power: number; from: [number, number, number]; sky: number; ground: number; fill: number; env: number }

/** One wordless scene's worth of set, light, company and camera. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.3, 160);
  readonly cast = new Cast(); readonly bits = new Bits();
  readonly sun = new THREE.DirectionalLight(); readonly hemi = new THREE.HemisphereLight();
  private motes: { m: THREE.InstancedMesh; box: [number, number, number, number, number, number] }[] = [];
  private lightFrom = new THREE.Vector3(5, 9, 9);
  /** Half the size of the area that gets shadows. */
  shade = 8;
  constructor(readonly calm: boolean, environment: THREE.Texture | null, quality: 'low' | 'medium' | 'high' = 'high') {
    const s = this.sun; s.castShadow = quality !== 'low'; s.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.025; s.shadow.radius = 5;
    s.shadow.camera.near = 1; s.shadow.camera.far = 60;
    this.scene.environment = environment; this.bits.amount = calm ? 0.4 : 1;
    this.scene.add(s, s.target, this.hemi, this.cast, this.bits);
  }
  add<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); this.scene.add(o); return o; }
  light(l: Light) {
    this.scene.background = new THREE.Color(l.bg); this.sun.color.setHex(l.sun); this.sun.intensity = l.power; this.lightFrom.set(...l.from);
    this.hemi.color.setHex(l.sky); this.hemi.groundColor.setHex(l.ground); this.hemi.intensity = l.fill; this.scene.environmentIntensity = l.env;
  }
  burst(kind: BitKind, t: number, x: number, y: number, z = 0.3, n = 8, colour = 0xf3ece0, power = 1, every?: number, until?: number) { this.bits.list.push({ kind, t, x, y, z, n, colour, power, every, until }); }
  /** Specks hanging in the air. */
  dustInAir(n: number, area: [number, number, number, number, number, number], colour = 0xcfd8ff, opacity = 0.35, size = 0.016) {
    const m = new THREE.InstancedMesh(paint(ball(size, 6), 0xffffff), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }), n); m.frustumCulled = false; this.scene.add(m); this.motes.push({ m, box: area });
  }
  /** Sets the camera and all loose bits for t. Call after the scene has placed its cast. */
  shoot(sc: Scene, t: number) {
    let i = 0; while (i + 1 < sc.shots.length && t >= sc.shots[i + 1].at) i++;
    const s = sc.shots[i], [a, b] = s.move ?? [s.at, sc.shots[i + 1]?.at ?? sc.length], k = (s.ease ?? smooth)(c01((t - a) / (b - a)));
    const to = s.to ?? s.from, v = this.calm ? s.calm ?? to : s.from.map((f, j) => mix(f!, to[j] ?? f!, k)) as unknown as Cam, tr = s.track?.(t) ?? [0, 0, 0], sh = this.calm ? 0 : s.shake?.(t) ?? 0;
    const cam = this.camera;
    cam.position.set(v[0] + tr[0] + Math.sin(t * 61) * sh, v[1] + tr[1] + Math.cos(t * 47) * sh, v[2] + tr[2]); cam.lookAt(v[3] + tr[0], v[4] + tr[1], v[5] + tr[2]);
    // Narrow windows see less at the sides, so step the lens back to keep the staging in frame.
    const fov = v[6] ?? 26, wide = Math.tan((fov * Math.PI) / 360) * Math.max(1, 16 / 9 / cam.aspect); cam.fov = (Math.atan(wide) * 360) / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const aim = this.sun.target.position.set(v[3] + tr[0], v[4] + tr[1], 0), c = this.sun.shadow.camera, r = this.shade;
    this.sun.position.copy(aim).addScaledVector(this.lightFrom.clone().normalize(), 28);
    if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
    this.cast.update(t); this.bits.update(t);
    const m = new THREE.Matrix4();
    for (const d of this.motes) { const [x0, y0, z0, w, h, dp] = d.box; for (let j = 0; j < d.m.count; j++) d.m.setMatrixAt(j, m.makeTranslation(x0 + ((rnd(j) + t * 0.006 * (rnd(j + 3) + 0.3)) % 1) * w, y0 + (((rnd(j + 1) - t * 0.012 * (0.4 + rnd(j + 5))) % 1 + 1) % 1) * h + Math.sin(t * 0.6 + j) * 0.06, z0 + rnd(j + 2) * dp)); d.m.instanceMatrix.needsUpdate = true; }
  }
  /** Gives everything back to the graphics card. */
  free() {
    const keep = new Set<THREE.Material>([toy, metal, matte]), gone = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!keep.has(m)) gone.add(m); }
    });
    for (const m of gone) { for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== this.scene.environment) v.dispose(); m.dispose(); }
    this.sun.shadow.map?.dispose(); this.sun.dispose(); this.scene.environment = null; this.scene.clear(); freeTags();
  }
}
/** Slow drift for shots that should feel held but alive. */
export const drift = (c: Cam, dx: number, dy = 0, dz = 0): { from: Cam; to: Cam; ease: Ease } => ({ from: c, to: [c[0] + dx, c[1] + dy, c[2] + dz, c[3], c[4], c[5], c[6]], ease: lin });
