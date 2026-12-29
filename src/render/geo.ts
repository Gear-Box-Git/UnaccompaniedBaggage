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
