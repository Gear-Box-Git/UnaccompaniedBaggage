import * as THREE from 'three';
import { at, ball, box, paint } from './geo';

type Kind = 'puff' | 'drop' | 'tag' | 'spark';
interface P { kind: Kind; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; colour: number; spin: number }
const MAX = 420, TAGS = [0xffd21f, 0xe5342b, 0x1b86d8, 0x17ab8e, 0xf0629f, 0xf7f3ea];

const KINDS: Kind[] = ['puff', 'drop', 'tag', 'spark'], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();

/** Small throwaway effects: dust, splashes, confetti tags, stars. */
export class Effects extends THREE.Group {
  private ps: P[] = [];
  private meshes: Record<Kind, THREE.InstancedMesh>;
  /** 0 to 1; reduced motion turns it down. */
  amount = 1;
  constructor() {
    super();
    const make = (g: THREE.BufferGeometry, m: THREE.Material) => { const i = new THREE.InstancedMesh(g, m, MAX); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); i.frustumCulled = false; i.count = 0; this.add(i); return i; };
    const lit = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    this.meshes = {
      puff: make(paint(ball(1, 10), 0xffffff), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.75, depthWrite: false })),
      drop: make(paint(ball(1, 8), 0xffffff), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, envMapIntensity: 1.5 })),
      tag: make(paint(box(1, 1.5, 0.12, 0.05, 1), 0xffffff, at(0, 0, 0)), lit()),
      spark: make(paint(new THREE.OctahedronGeometry(1), 0xffffff), new THREE.MeshBasicMaterial({ vertexColors: true })),
    };
  }
  private put(p: Omit<P, 'max'>) { if (this.ps.length < MAX) this.ps.push({ ...p, max: p.life }); }
  dust(x: number, y: number, n = 6, colour = 0xf3ece0) {
    for (let i = 0; i < n * this.amount; i++) { const s = i % 2 ? 1 : -1; this.put({ kind: 'puff', x: x + s * 0.2, y: y + 0.08, z: 0.35 + Math.random() * 0.3, vx: s * (0.5 + Math.random() * 1.1), vy: 0.3 + Math.random() * 0.6, vz: 0.2, life: 0.35 + Math.random() * 0.25, size: 0.07 + Math.random() * 0.08, colour, spin: 0 }); }
  }
  splash(x: number, y: number, n = 22) {
    for (let i = 0; i < n * this.amount; i++) this.put({ kind: 'drop', x: x + (Math.random() - 0.5) * 0.5, y, z: (Math.random() - 0.3) * 0.7, vx: (Math.random() - 0.5) * 3, vy: 2.5 + Math.random() * 3.2, vz: (Math.random() - 0.5), life: 0.7 + Math.random() * 0.4, size: 0.035 + Math.random() * 0.05, colour: i % 3 ? 0x7fd0fa : 0xffffff, spin: 0 });
  }
  confetti(x: number, y: number, n = 14) {
    for (let i = 0; i < n * this.amount; i++) this.put({ kind: 'tag', x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 0.4, z: 0.4 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 3.4, vy: 2.4 + Math.random() * 3, vz: Math.random() * 0.8, life: 1.1 + Math.random() * 0.8, size: 0.07 + Math.random() * 0.04, colour: TAGS[i % TAGS.length], spin: 4 + Math.random() * 9 });
  }
  burst(x: number, y: number, colour = 0xffffff, n = 10) {
    for (let i = 0; i < n * this.amount; i++) { const a = (i / n) * Math.PI * 2; this.put({ kind: 'spark', x, y, z: 0.6, vx: Math.cos(a) * 2.8, vy: Math.sin(a) * 2.8, vz: 0, life: 0.35, size: 0.075, colour, spin: 6 }); }
  }
  clearAll() { this.ps = []; }
  update(dt: number) {
    let kept = 0; for (const k of KINDS) this.meshes[k].count = 0;
    for (const p of this.ps) {
      if ((p.life -= dt) <= 0) continue;
      this.ps[kept++] = p;
      const heavy = p.kind === 'drop' ? 10 : p.kind === 'tag' ? 4.5 : 0, drag = p.kind === 'tag' ? 1.6 : p.kind === 'puff' ? 3 : 0;
      p.vy -= heavy * dt; p.vx *= Math.exp(-drag * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.life / p.max, size = p.size * (p.kind === 'puff' ? 1.6 - k * 0.6 : 1) * Math.min(1, k * 3), a = p.spin * (p.max - p.life);
      const mesh = this.meshes[p.kind], i = mesh.count++;
      mesh.setMatrixAt(i, m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(a, a * 0.7, a * 0.4)), s.setScalar(size))); mesh.setColorAt(i, c.setHex(p.colour));
    }
    this.ps.length = kept;
    for (const k of KINDS) { const i = this.meshes[k]; i.visible = i.count > 0; if (i.count) { i.instanceMatrix.needsUpdate = true; i.instanceColor!.needsUpdate = true; } }
  }
}
