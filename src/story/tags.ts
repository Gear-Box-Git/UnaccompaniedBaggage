import * as THREE from 'three';

/** Where everybody belongs, drawn the way a child would. Blue's house comes back at the end. */
export const TAG = { house: 0, palm: 1, mountain: 2, lighthouse: 3, wheel: 4, snow: 5, boat: 6, dog: 7 } as const;
const W = 256, H = 320;
let shared: { map: THREE.CanvasTexture; mat: THREE.MeshStandardMaterial } | null = null;

export function drawPicture(g: CanvasRenderingContext2D, i: number, s: number) {
  const line = (c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w * s; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let j = 0; j < p.length; j += 2) (j ? g.lineTo(p[j] * s, p[j + 1] * s) : g.moveTo(p[j] * s, p[j + 1] * s)); g.stroke(); };
  const poly = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let j = 0; j < p.length; j += 2) (j ? g.lineTo(p[j] * s, p[j + 1] * s) : g.moveTo(p[j] * s, p[j + 1] * s)); g.closePath(); g.fill(); g.strokeStyle = c; g.lineWidth = 0.05 * s; g.lineJoin = 'round'; g.stroke(); };
  const dot = (c: string, x: number, y: number, r: number, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * s, y * s, r * s, ry * s, 0, 0, 7); g.fill(); };
  switch (i) {
    case TAG.house: dot('#f5b21d', 0.84, 0.16, 0.1); poly('#fbf3e2', 0.24, 0.5, 0.76, 0.5, 0.76, 0.86, 0.24, 0.86); line('#1d1a26', 0.035, 0.24, 0.5, 0.24, 0.87, 0.76, 0.87, 0.76, 0.5); poly('#e5342b', 0.13, 0.49, 0.5, 0.18, 0.87, 0.49); poly('#1b86d8', 0.43, 0.63, 0.57, 0.63, 0.57, 0.86, 0.43, 0.86); poly('#f0629f', 0.5, 0.44, 0.43, 0.36, 0.465, 0.325, 0.5, 0.35, 0.535, 0.325, 0.57, 0.36); line('#2c9a3d', 0.06, 0.06, 0.9, 0.94, 0.9); break;
    case TAG.palm: dot('#f5b21d', 0.78, 0.24, 0.13); dot('#f3d9a0', 0.46, 0.92, 0.36, 0.12); line('#8a4a1e', 0.07, 0.44, 0.86, 0.48, 0.62, 0.44, 0.4); for (const [x, y] of [[0.14, 0.5], [0.2, 0.26], [0.46, 0.14], [0.68, 0.3], [0.72, 0.52]]) line('#17ab7e', 0.075, 0.44, 0.4, (0.44 + x) / 2, Math.min(y, 0.4) - 0.03, x, y); break;
    case TAG.mountain: dot('#f5b21d', 0.78, 0.2, 0.11); dot('#fbf3e2', 0.735, 0.17, 0.095); poly('#6a3cc9', 0.08, 0.86, 0.4, 0.26, 0.72, 0.86); poly('#8d6ae0', 0.5, 0.86, 0.73, 0.5, 0.95, 0.86); poly('#ffffff', 0.4, 0.26, 0.29, 0.47, 0.37, 0.43, 0.42, 0.5, 0.47, 0.43, 0.51, 0.47); break;
    case TAG.lighthouse: poly('#f7f3ea', 0.38, 0.8, 0.43, 0.34, 0.59, 0.34, 0.64, 0.8); poly('#e5342b', 0.405, 0.6, 0.415, 0.47, 0.605, 0.47, 0.615, 0.6); poly('#e5342b', 0.39, 0.33, 0.51, 0.16, 0.63, 0.33); poly('#f5b21d', 0.66, 0.27, 0.95, 0.16, 0.95, 0.4); line('#1b86d8', 0.06, 0.08, 0.86, 0.22, 0.82, 0.36, 0.87, 0.5, 0.82, 0.64, 0.87, 0.78, 0.82, 0.92, 0.87); break;
    case TAG.wheel: g.strokeStyle = '#1b86d8'; g.lineWidth = 0.045 * s; g.beginPath(); g.arc(0.5 * s, 0.44 * s, 0.3 * s, 0, 7); g.stroke(); line('#1d1a26', 0.04, 0.3, 0.9, 0.5, 0.44, 0.7, 0.9); for (let a = 0; a < 6; a++) { const x = 0.5 + Math.cos(a * 1.047) * 0.3, y = 0.44 + Math.sin(a * 1.047) * 0.3; line('#1b86d8', 0.025, 0.5, 0.44, x, y); dot(['#e5342b', '#f5b21d', '#17ab8e', '#f0629f', '#6a3cc9', '#f2801d'][a], x, y, 0.07); } break;
    case TAG.snow: for (let a = 0; a < 6; a++) { const x = Math.cos(a * 1.047), y = Math.sin(a * 1.047), n = 0.36; line('#1b86d8', 0.055, 0.5, 0.52, 0.5 + x * n, 0.52 + y * n); for (const q of [-1, 1]) { const b = a * 1.047 + q * 0.7; line('#1b86d8', 0.045, 0.5 + x * 0.22, 0.52 + y * 0.22, 0.5 + x * 0.22 + Math.cos(b) * 0.12, 0.52 + y * 0.22 + Math.sin(b) * 0.12); } } break;
    case TAG.boat: poly('#e5342b', 0.14, 0.66, 0.86, 0.66, 0.72, 0.84, 0.28, 0.84); line('#1d1a26', 0.04, 0.5, 0.64, 0.5, 0.14); poly('#f5b21d', 0.54, 0.18, 0.82, 0.58, 0.54, 0.58); poly('#17ab8e', 0.46, 0.26, 0.24, 0.58, 0.46, 0.58); line('#1b86d8', 0.06, 0.06, 0.92, 0.2, 0.88, 0.35, 0.93, 0.5, 0.88, 0.65, 0.93, 0.8, 0.88, 0.94, 0.93); break;
    case TAG.dog: dot('#9a6236', 0.5, 0.52, 0.28, 0.27); dot('#5f3a20', 0.22, 0.48, 0.1, 0.2); dot('#5f3a20', 0.78, 0.48, 0.1, 0.2); dot('#f3dfc0', 0.5, 0.65, 0.15, 0.12); dot('#1d1a26', 0.5, 0.58, 0.055, 0.04); dot('#1d1a26', 0.4, 0.45, 0.035); dot('#1d1a26', 0.6, 0.45, 0.035); break;
  }
}
function atlas() {
  if (shared) return shared;
  const c = document.createElement('canvas'); c.width = W * 4; c.height = H * 2; const g = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    g.save(); g.translate((i % 4) * W, Math.floor(i / 4) * H);
    g.fillStyle = '#f7efd9'; g.beginPath(); g.moveTo(70, 8); g.lineTo(186, 8); g.lineTo(246, 66); g.lineTo(246, 300); g.quadraticCurveTo(246, 312, 234, 312); g.lineTo(22, 312); g.quadraticCurveTo(10, 312, 10, 300); g.lineTo(10, 66); g.closePath(); g.fill();
    g.lineWidth = 7; g.strokeStyle = '#d8c69c'; g.stroke();
    g.fillStyle = '#c9462f'; g.beginPath(); g.arc(128, 38, 19, 0, 7); g.fill(); g.fillStyle = '#2a2230'; g.beginPath(); g.arc(128, 38, 10, 0, 7); g.fill();
    g.translate(26, 78); drawPicture(g, i, 204); g.restore();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return (shared = { map, mat: new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide }) });
}
/** A luggage tag one unit tall, hanging from its hole at the origin. */
export function tagMesh(i: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(W / H * 1.1, 1.1), uv = g.attributes.uv;
  for (let j = 0; j < uv.count; j++) uv.setXY(j, ((i % 4) + uv.getX(j)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(j)) / 2);
  g.translate(0, -0.42, 0);
  const m = new THREE.Mesh(g, atlas().mat); m.castShadow = m.receiveShadow = true; return m;
}
/** The same picture on paper, for a sign. */
export function pictureMesh(i: number, size: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = '#fffdf5'; g.fillRect(0, 0, 512, 512); drawPicture(g, i, 512);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map, roughness: 0.85 }));
}
export function freeTags() { shared?.map.dispose(); shared?.mat.dispose(); shared = null; }
