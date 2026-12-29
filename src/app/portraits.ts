import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { topOf } from '../render/crowd';
import type { BagColour, BagKind } from '../sim/types';
import { Cast, type Pose, type Puppet } from '../story/cast';
import { h } from './dom';
import { bagPic } from './icons';

export type Mood = 'happy' | 'sad' | 'sulky' | 'sleepy';
export interface Sitter { colour: BagColour; kind: BagKind; mood: Mood }
const POSES: Record<Mood, Partial<Pose>> = {
  happy: { smile: 0.9, blush: 1, ly: 0.35, turn: 0.4, wide: 1.06 }, sad: { left: 0.3, right: 0.3, brow: -0.42, ly: -0.75, lx: 0.1, turn: 0.35, sq: 0.06, wide: 1.06 },
  sulky: { left: 0.42, right: 0.42, brow: 0.24, lx: -0.9, ly: -0.25, turn: 0.35, sq: 0.05, tap: 1 }, sleepy: { left: 0.62, right: 0.56, ly: -0.6, turn: 0.35, rz: 0.06, sq: 0.07 },
};
const PX = 180;

/** A camera and lights of our own, made when first needed and then kept: a third dimension takes a moment to set up. */
class Booth {
  private r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(); private cast = new Cast(); private who = new Map<string, Puppet>();
  constructor() {
    this.r.toneMapping = THREE.NeutralToneMapping; const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; this.scene.environmentIntensity = 0.6; pm.dispose();
    const sun = new THREE.DirectionalLight(0xfff4e4, 2.4); sun.position.set(3, 5, 6); this.scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb8b0a8, 1), this.cast);
  }
  take({ colour, kind, mood }: Sitter): string {
    const key = `${colour} ${kind}`; let p = this.who.get(key); if (!p) this.who.set(key, (p = this.cast.bag(kind, colour)));
    for (const q of this.cast.all) q.shown = false;
    p.set({ ...POSES[mood], blink: false }); this.cast.update(0);
    const { w, up } = frame(kind), c = this.cam; this.r.setSize(Math.round(w * PX), Math.round(up * PX), false);
    c.left = -w / 2; c.right = w / 2; c.top = up / 2; c.bottom = -up / 2; c.near = 0.1; c.far = 20; c.position.set(0, up / 2 - 0.1 + 0.9, 8); c.lookAt(0, up / 2 - 0.1, 0); c.updateProjectionMatrix();
    this.r.render(this.scene, c); if (this.r.getContext().isContextLost()) throw new Error('lost'); return this.r.domElement.toDataURL('image/png');
  }
}
/** Size of a portrait in units, so that a trunk stays bigger than a little one. */
const frame = (k: BagKind) => ({ w: { regular: 1.22, little: 0.78, briefcase: 1.34, trunk: 1.86 }[k], up: topOf(k) + (k === 'little' ? 0.3 : 0.42) });
let booth: Booth | null = null, broken = false; const taken = new Map<string, string>();

/** Sets the booth up while nothing else is going on, so that the first results screen does not wait for it. */
export function readyPortraits() {
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
  idle(() => { if (!booth && !broken) portrait({ colour: 'blue', kind: 'regular', mood: 'happy' }); }, { timeout: 8000 });
}
/** A picture of the bag himself, as he looks in the game. Where that cannot be had, a drawing of him. */
export function portrait(s: Sitter): HTMLElement {
  const key = `${s.colour} ${s.kind} ${s.mood}`; let src = taken.get(key);
  if (!src && !broken) try { booth ??= new Booth(); taken.set(key, (src = booth.take(s))); } catch { broken = true; }
  const out = src ? h('span.bagpic.photo', { class: s.mood, 'aria-hidden': 'true' }, h('img', { src, alt: '', draggable: 'false' })) : bagPic(s.colour, s.kind, { mood: s.mood });
  out.style.setProperty('--w', String(frame(s.kind).w / 1.22)); return out;
}
