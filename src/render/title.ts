import * as THREE from 'three';
import { SUB, type Bag, type BagColour, type BagKind, type ItemKind, type SimState } from '../sim/types';
import { Crowd } from './crowd';
import { at, ball, box, cyl, matte, merge, mesh, paint, ramp, seeded, toy } from './geo';
import { planeGeometry } from './plane';
import type { GameView } from './view';

/** One marcher: which row, where in it, who he is, what he carries, and whether it is out. */
interface March { row: number; at: number; kind: BagKind; colour: BagColour; items: ItemKind[]; out: 0 | 1 | 2 }
/** Depth of each row and how fast it walks. Slow and fast kinds have rows of their own, so nobody walks through anybody. */
const ROWS = [{ z: 2.3, v: 20 }, { z: 0.6, v: 20 }, { z: -1.3, v: 20 }, { z: -3.2, v: 32 }, { z: -5.3, v: 12 }];
const COLOURS: BagColour[] = ['teal', 'orange', 'blue', 'pink', 'cream', 'red', 'yellow', 'purple'];

/** The title picture: a crowd in depth marching over a sunny runway past our plane. Updating it also draws it. */
export class TitleScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(27, 16 / 9, 1, 220);
  private crowd = new Crowd(); private state: SimState; private march: March[] = []; private clouds: THREE.InstancedMesh; private tick = 600;
  private M = new THREE.Matrix4();

  constructor(private readonly view: GameView) {
    const s = this.scene, rnd = seeded('title');
    s.background = new THREE.Color(0x8fd4f9);
    const sun = new THREE.DirectionalLight(0xfff1da, 2.75), hemi = new THREE.HemisphereLight(0xdcefff, 0x8a94ab, 1.15); s.environmentIntensity = 0.5;
    sun.position.set(-13, 19, 13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3.5;
    const c = sun.shadow.camera; c.left = -21; c.right = 21; c.top = 15; c.bottom = -15; c.near = 1; c.far = 70; sun.target.position.set(0, 0, -4); s.add(sun, sun.target, hemi);
    // Sky, runway, far hills and terminal.
    s.add(new THREE.Mesh(ramp(new THREE.PlaneGeometry(400, 120), 0xb5e5fc, 0x55b6f0, -4, 44, at(0, 58, -110)), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    const ground = ramp(new THREE.PlaneGeometry(400, 130, 1, 1).rotateX(-Math.PI / 2), 0x59627c, 0x59627c, 0, 1, at(0, 0, -48)), still: THREE.BufferGeometry[] = [ground], shiny: THREE.BufferGeometry[] = [];
    for (let x = -60; x < 60; x += 9) still.push(paint(box(5.2, 0.02, 0.42, 0.005, 1), 0xf4cf3a, at(x + 2, 0.012, 4.7)), paint(box(4, 0.02, 0.5, 0.005, 1), 0xe9edf5, at(x, 0.012, -24)));
    still.push(paint(box(300, 0.02, 0.22, 0.005, 1), 0xe9edf5, at(0, 0.012, -8.4)), paint(box(400, 0.03, 26, 0.005, 1), 0x7fc48c, at(0, 0.004, -62)));
    for (let x = -95; x < 95; x += 7 + rnd() * 9) still.push(paint(ball(6 + rnd() * 6, 14), rnd() < 0.5 ? 0x8fd0b4 : 0xa4dac4, at(x, -2.5, -96, 0, 0, 0, 1.9, 0.8, 0.4)));
    for (let i = 0, x = -44; i < 6; i++) { const w = 8 + rnd() * 7, h = 2.2 + rnd() * 2.6; still.push(paint(box(w, h, 5, 0.3, 2), 0xe8eef6, at(x, h / 2, -72)), paint(box(w * 0.86, h * 0.34, 5.1, 0.1, 1), 0x9ed3ee, at(x, h * 0.58, -72))); x += w + 1 + rnd() * 5; }
    still.push(paint(cyl(1, 9, 1.5, 14), 0xe8eef6, at(-30, 4.5, -70)), paint(cyl(2.7, 2.2, 1.9, 18), 0x5f9fc4, at(-30, 9.8, -70)), paint(cyl(2.4, 0.7, 2.9, 18), 0xe5432f, at(-30, 11.2, -70)));
    // The plane, and blue lights along the taxiway.
    shiny.push(planeGeometry({ body: 0xf6f8fb, trim: 0xe03a2c, glass: 0x173a56, wing: 0xe3e9f1, tyre: 0x23212b, metal: 0x8b94a6, badge: true }).applyMatrix4(at(3.2, 0, -13.5, 0, 0, 0, 1.18)));
    for (let x = -34; x < 40; x += 6.8) shiny.push(paint(cyl(0.1, 0.24, 0.14, 10), 0x2f3546, at(x, 0.12, -8.4)), paint(ball(0.12, 10), 0x8fe6ff, at(x, 0.28, -8.4)));
    s.add(mesh(merge(still), matte, false), mesh(merge(shiny), toy));
    // Fat clouds.
    const puff = merge(([[-1.5, 0, 1.0], [-0.4, 0.45, 1.35], [0.9, 0.25, 1.15], [1.9, -0.05, 0.8]] as const).map(([x, y, r]) => paint(ball(r, 22), 0xffffff, at(x, y, 0, 0, 0, 0, 1, 0.8, 0.7))));
    this.clouds = new THREE.InstancedMesh(puff, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0xbfe2f5, emissiveIntensity: 0.35 }), 8); this.clouds.frustumCulled = false; s.add(this.clouds);

    // The crowd: a few with things out, as on the cover, the rest with something poking out or nothing at all.
    const cast: Partial<Record<string, Partial<March>>> = {
      '0:1': { items: ['cactus'], out: 1, colour: 'blue' }, '0:4': { items: ['umbrella'], out: 1, colour: 'yellow' }, '0:9': { items: ['balloons'], out: 1, colour: 'purple' }, '0:6': { kind: 'little', colour: 'pink' },
      '1:2': { items: ['clock'], out: 2 }, '1:5': { items: ['duck'], out: 1, colour: 'red' }, '1:9': { items: ['fan'], out: 2 }, '1:7': { kind: 'little', colour: 'yellow' }, '2:3': { items: ['magnet'] }, '2:8': { items: ['spring'], out: 2 }, '2:1': { items: ['ladder'] },
    }, packs: ItemKind[] = ['ladder', 'umbrella', 'spring', 'cactus', 'duck', 'magnet', 'clock'];
    ROWS.forEach((r, row) => { const n = row === 4 ? 7 : row === 3 ? 9 : 13; for (let i = 0; i < n; i++) { const kind: BagKind = row === 4 ? 'trunk' : row === 3 ? 'briefcase' : 'regular'; void r; this.march.push({ row, at: (i + 0.5 + (rnd() - 0.5) * 0.35 + row * 0.31) / n, kind, colour: COLOURS[(i * 3 + row * 5 + (i >> 3)) % 8], items: rnd() < 0.24 ? [packs[(i + row) % 7]] : [], out: 0, ...cast[`${row}:${i}`] }); } });
    this.state = { tick: 0, bags: this.march.map((m, id): Bag => ({ id, kind: m.kind, colour: m.colour, phase: 'walk', x: 0, y: 0, vy: 0, dir: 1, items: m.items, open: m.out === 1, openDir: 1, openFor: 100, peak: 0, frozen: 0, ladder: null, thrown: null, host: -1, climb: 0, on: -1, timer: 0, slide: 0, lost: null, doneAt: 0 })), blocks: [], doors: [], dogs: [], shelf: {} as SimState['shelf'], over: null };
    this.crowd.march = true; this.crowd.floorAt = () => 0; this.crowd.depth = (b) => { const m = this.march[b.id]; return ROWS[m.row].z + (((b.id * 0.618) % 1) - 0.5) * 0.5; };
    s.add(this.crowd);
  }

  update(dt: number, now: number) {
    const { view, state: S, camera: cam, crowd } = this, { calm, contrast } = view.opts;
    // Reduced motion: the crowd still walks, but slowly, and the camera keeps still.
    this.tick += Math.min(dt, 0.1) * 60 * (calm ? 0.45 : 1); S.tick = Math.floor(this.tick);
    crowd.calm = calm; crowd.contrast = contrast; crowd.stickers = view.crowd.stickers;
    const sway = calm ? 0 : Math.sin(now * 0.13), wide = Math.max(1, cam.aspect / 1.78), low = Math.max(1, 1.6 / Math.max(0.4, cam.aspect));
    cam.position.set(sway * 0.9, 3.3 * low + (calm ? 0 : Math.sin(now * 0.21) * 0.12), 17.5 * low); cam.lookAt(sway * 0.35, 3.15, -4);
    S.bags.forEach((b, i) => {
      const m = this.march[i], r = ROWS[m.row], span = (24 + (2.3 - r.z) * 1.7) * wide, p = (m.at * span + (this.tick * r.v) / SUB) % span; b.x = Math.round((p - span / 2) * SUB);
      // Some change their minds every few seconds. Nobody sulks on the title screen.
      if (m.out === 2) b.open = Math.sin(this.tick / 170 + i) > 0.1;
      b.openFor = b.open ? 45 + (S.tick % 540) : 0;
    });
    crowd.update(S, 0, dt, now, 1);
    for (let i = 0; i < 8; i++) { const x = ((i * 23.7 + (calm ? 0 : now * (0.35 + (i % 3) * 0.12))) % 130) - 65, k = 1.5 + ((i * 7) % 5) * 0.42; this.clouds.setMatrixAt(i, this.M.makeScale(k, k, k).setPosition(x, 12.5 + ((i * 11) % 7) * 2, -44 - (i % 3) * 8)); } this.clouds.instanceMatrix.needsUpdate = true;
    view.renderScene(this.scene, cam);
  }
  free() { this.crowd.free(); this.scene.remove(this.crowd); this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.DirectionalLight) o.shadow.map?.dispose(); }); }
}
