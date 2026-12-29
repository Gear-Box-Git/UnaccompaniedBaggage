import * as THREE from 'three';
import { THEMES, type Theme } from './themes';

const made = new Map<string, THREE.Texture>();
/**
 * What shiny things reflect: a big soft light above and in front, a slim one to the side, a warm
 * floor and walls in the colours of the place. One small texture per area, made when first needed.
 */
export function studio(r: THREE.WebGLRenderer, T: Theme = THEMES.belts): THREE.Texture {
  const key = T.backdrop, old = made.get(key); if (old) return old;
  const s = new THREE.Scene(), dome = new THREE.SphereGeometry(10, 24, 16), p = dome.attributes.position, c = new Float32Array(p.count * 3), C = new THREE.Color(), lo = new THREE.Color(T.ground).multiplyScalar(0.55), mid = new THREE.Color(T.wall).lerp(new THREE.Color(0xe8ecf4), 0.5).multiplyScalar(0.6), hi = new THREE.Color(T.wallTop).lerp(new THREE.Color(0xf2f5ff), 0.6).multiplyScalar(0.95);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; if (y < 0) C.lerpColors(mid, lo, Math.min(1, -y * 2.2)); else C.lerpColors(mid, hi, Math.min(1, y * 1.6)); c.set([C.r, C.g, C.b], i * 3); }
  dome.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const lamp = (w: number, h: number, k: number, x: number, y: number, z: number, tint = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  lamp(7, 4.5, 9, 2, 7.5, 4.5, T.sun); lamp(1.6, 6, 5, -8, 2.5, 3.5); lamp(5, 1.4, 3, 7.5, 1.5, 4, T.glass);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.02).texture; g.dispose();
  s.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  made.set(key, t); return t;
}
