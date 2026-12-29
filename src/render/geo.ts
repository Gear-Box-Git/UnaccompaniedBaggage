import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paints a geometry one flat colour and strips what merging does not need. */
export function paint(g: THREE.BufferGeometry, colour: THREE.ColorRepresentation, m?: THREE.Matrix4): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (m) n.applyMatrix4(m);
  n.deleteAttribute('uv'); n.deleteAttribute('uv1');
  const c = new THREE.Color(colour), count = n.attributes.position.count, a = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) a.set([c.r, c.g, c.b], i * 3);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  n.clearGroups();
  return n;
}
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
export const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs, false)!;

export const box = (w: number, h: number, d: number, r = 0.05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r: number, h: number, r2 = r, seg = 18) => new THREE.CylinderGeometry(r2, r, h, seg);
export const ball = (r: number, seg = 20) => new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7)));
export const pill = (r: number, len: number, seg = 10) => new THREE.CapsuleGeometry(r, len, 5, seg);
export function tube(points: [number, number, number][], r: number, steps = 32, seg = 8, closed = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), steps, r, seg, closed);
}

/** Glossy painted-toy material that reads vertex colours. Shared by nearly everything that moves. */
export const toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, envMapIntensity: 0.9 });
export const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.75, envMapIntensity: 1.3 });
export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });

export function mesh(g: THREE.BufferGeometry, m: THREE.Material = toy, cast = true, receive = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast; o.receiveShadow = receive;
  return o;
}

/** Multiplies vertex colours by a factor that depends on position and normal: cheap painted-on shading. */
export function shade(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, ny: number, nz: number) => number): THREE.BufferGeometry {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i), n.getY(i), n.getZ(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return g;
}
/** Paints a geometry with a colour that runs from `lo` at height y0 to `hi` at y1. */
export function ramp(g: THREE.BufferGeometry, lo: number, hi: number, y0: number, y1: number, m?: THREE.Matrix4): THREE.BufferGeometry {
  const n = paint(g, 0xffffff, m), p = n.attributes.position, c = n.attributes.color as THREE.BufferAttribute, a = new THREE.Color(lo), b = new THREE.Color(hi), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { k.lerpColors(a, b, Math.max(0, Math.min(1, (p.getY(i) - y0) / (y1 - y0)))); c.setXYZ(i, k.r, k.g, k.b); }
  return n;
}
/** A colour part of the way from one to another. */
export const blend = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

/** Joins parts for an instanced mesh whose instance colour only dyes the parts listed first. Goes with `dyed`. */
export function dyeable(tinted: THREE.BufferGeometry[], plain: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = merge([...tinted, ...plain]), cut = tinted.reduce((n, t) => n + t.attributes.position.count, 0), c = g.attributes.color, a = new Float32Array(c.count * 4);
  for (let i = 0; i < c.count; i++) { a[i * 4] = c.getX(i); a[i * 4 + 1] = c.getY(i); a[i * 4 + 2] = c.getZ(i); a[i * 4 + 3] = i < cut ? 1 : 0; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 4));
  return g;
}
export const dyed = toy.clone();
dyed.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4( color.rgb, 1.0 );\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, color.a );\n#endif'); };
dyed.customProgramCacheKey = () => 'dyed';

/** Dark shell drawn behind a shape to outline it, a constant width in world units. */
const shell = (color: number, width: number) => {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
vec4 mvPosition = vec4( transformed, 1.0 ); vec3 on = normal;
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition; on = mat3( instanceMatrix ) * on;
#endif
mvPosition = modelViewMatrix * mvPosition; mvPosition.xyz += normalize( normalMatrix * on ) * ${width.toFixed(3)}; gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => `outline${width}`; return m;
};
export const outline = shell(0x14111c, 0.045);
/** A thinner, warmer rim, for a pale bag against a pale sky. */
export const rim = shell(0x6a2f48, 0.03);

let blobTex: THREE.Texture | null = null;
/** A soft round spot, for contact shadows and glows. */
export function blob(): THREE.Texture {
  if (blobTex) return blobTex;
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 31), k = (1 - r * r) ** 2; d.set([255, 255, 255, Math.round(k * 255)], (y * n + x) * 4); }
  blobTex = new THREE.DataTexture(d, n, n); blobTex.magFilter = blobTex.minFilter = THREE.LinearFilter; blobTex.needsUpdate = true;
  return blobTex;
}
/** Same sequence for the same word, so that a level always looks the same. */
export function seeded(word: string): () => number {
  let h = 2166136261; for (const c of word) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
