import * as THREE from 'three';

/** Cosmetic stickers. Earned with gold tags, nothing to buy. All drawn here. */
export interface Sticker { id: string; name: string; gold: number }
type Draw = (g: CanvasRenderingContext2D) => void;
const poly = (g: CanvasRenderingContext2D, pts: [number, number][]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ry = r, a = 0) => { g.beginPath(); g.ellipse(x, y, r, ry, a, 0, Math.PI * 2); };
const fill = (g: CanvasRenderingContext2D, c: string) => { g.fillStyle = c; g.fill(); };
const line = (g: CanvasRenderingContext2D, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
const INK = '#1d1a26';

/** Each picture is drawn in a box from -50 to 50. */
const ART: (Sticker & { draw: Draw })[] = [
  { id: 'star', name: 'Star', gold: 1, draw: (g) => {
    poly(g, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 19 : 40; return [Math.cos(a) * r, Math.sin(a) * r + 3]; })); fill(g, '#ffcf1f'); line(g, '#ffcf1f', 8);
    disc(g, -8, 2, 3.4, 5); fill(g, INK); disc(g, 8, 2, 3.4, 5); fill(g, INK); g.beginPath(); g.arc(0, 8, 7, 0.3, Math.PI - 0.3); line(g, INK, 3);
  } },
  { id: 'heart', name: 'Heart', gold: 3, draw: (g) => {
    g.beginPath(); g.moveTo(0, 36); g.bezierCurveTo(-62, -4, -34, -46, 0, -18); g.bezierCurveTo(34, -46, 62, -4, 0, 36); fill(g, '#ee3f5c');
    disc(g, -19, -16, 7, 4.5, -0.6); fill(g, '#ffb3c1');
  } },
  { id: 'moustache', name: 'Moustache', gold: 6, draw: (g) => {
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -8); g.bezierCurveTo(s * 12, -24, s * 28, -14, s * 30, -2); g.bezierCurveTo(s * 34, 6, s * 42, 0, s * 43, -8); g.bezierCurveTo(s * 50, 12, s * 30, 24, s * 14, 14); g.bezierCurveTo(s * 6, 9, s * 2, 4, 0, 6); g.closePath(); fill(g, '#4a2a18'); }
  } },
  { id: 'plane', name: 'Paper plane', gold: 9, draw: (g) => {
    poly(g, [[-44, -4], [42, -32], [6, 36], [-8, 12]]); fill(g, '#5fb8f2'); poly(g, [[42, -32], [-8, 12], [-6, 32], [4, 18]]); fill(g, '#2a7fc4'); poly(g, [[42, -32], [6, 36], [-4, 14]]); fill(g, '#8fd2fb');
  } },
  { id: 'shades', name: 'Sunglasses', gold: 12, draw: (g) => {
    g.beginPath(); g.roundRect(-46, -17, 92, 9, 4); fill(g, INK);
    for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s > 0 ? 5 : -43, -16, 38, 32, [5, 5, 16, 16]); fill(g, INK); poly(g, [[s * 24 - 12, -9], [s * 24 - 4, -9], [s * 24 - 12, 8]]); fill(g, '#7b8bd8'); }
  } },
  { id: 'hat', name: 'Party hat', gold: 15, draw: (g) => {
    poly(g, [[0, -34], [28, 34], [-28, 34]]); fill(g, '#7b4fd6'); line(g, '#7b4fd6', 5);
    for (const [x, y, c] of [[-4, -8, '#ffd21f'], [9, 8, '#3ee0c8'], [-10, 14, '#ff7eb0'], [4, 25, '#ffd21f'], [-19, 28, '#3ee0c8']] as const) { disc(g, x, y, 4.6); fill(g, c); }
    disc(g, 0, -36, 9); fill(g, '#ff7eb0');
  } },
  { id: 'crown', name: 'Crown', gold: 18, draw: (g) => {
    poly(g, [[-38, -18], [-19, 4], [0, -30], [19, 4], [38, -18], [31, 30], [-31, 30]]); fill(g, '#ffc21f'); line(g, '#ffc21f', 5);
    g.beginPath(); g.rect(-32, 19, 64, 7); fill(g, '#e08a12');
    for (const [x, y, c] of [[-38, -20, '#ee3f5c'], [0, -32, '#2a9df0'], [38, -20, '#ee3f5c']] as const) { disc(g, x, y, 6); fill(g, c); }
  } },
  { id: 'rainbow', name: 'Rainbow', gold: 21, draw: (g) => {
    ['#ee4b3c', '#ff9a2a', '#ffd21f', '#37b96b', '#3a8fe8'].forEach((c, i) => { g.beginPath(); g.arc(0, 18, 38 - i * 6.5, Math.PI, 0); line(g, c, 7); });
    for (const s of [-1, 1]) { for (const [x, r] of [[-9, 8], [0, 11], [9, 8]]) { disc(g, s * 27 + x, 20, r); fill(g, '#dff0fb'); } }
  } },
  { id: 'doughnut', name: 'Doughnut', gold: 24, draw: (g) => {
    disc(g, 0, 2, 39); fill(g, '#d99a55'); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, r = 34 + Math.sin(a * 7) * 2.6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } fill(g, '#ff86b8');
    disc(g, 0, 1, 12); fill(g, '#fff7ea'); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 19 + (i % 3) * 4; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a * 3); g.beginPath(); g.roundRect(-4.5, -1.7, 9, 3.4, 1.7); fill(g, ['#fff', '#ffd21f', '#3ee0c8', '#7b4fd6'][i % 4]); g.restore(); }
  } },
  { id: 'bolt', name: 'Lightning', gold: 27, draw: (g) => { poly(g, [[10, -44], [-28, 8], [-4, 8], [-12, 44], [28, -12], [4, -12]]); fill(g, '#ffd21f'); line(g, '#ffd21f', 4); poly(g, [[6, -30], [-14, 1], [-7, 1]]); fill(g, '#fff3a8'); } },
  { id: 'fish', name: 'Fish', gold: 30, draw: (g) => {
    poly(g, [[20, 0], [44, -20], [38, 0], [44, 20]]); fill(g, '#f2801d'); line(g, '#f2801d', 4); disc(g, -6, 0, 33, 22); fill(g, '#ff9a3a');
    for (const x of [-4, 13]) { g.beginPath(); g.ellipse(x, 0, 5, 19, 0, 0, Math.PI * 2); fill(g, '#fff'); } disc(g, -24, -5, 5); fill(g, INK); disc(g, -25.5, -7, 1.7); fill(g, '#fff');
  } },
  { id: 'cat', name: 'Cat', gold: 33, draw: (g) => {
    poly(g, [[-33, -36], [-8, -20], [-32, 4]]); fill(g, '#4b4557'); poly(g, [[33, -36], [8, -20], [32, 4]]); fill(g, '#4b4557'); disc(g, 0, 6, 35, 29); fill(g, '#4b4557');
    for (const s of [-1, 1]) { disc(g, s * 14, 2, 8, 9); fill(g, '#ffd21f'); disc(g, s * 14, 2, 2.6, 7); fill(g, INK); for (const y of [12, 19]) { g.beginPath(); g.moveTo(s * 13, y); g.lineTo(s * 33, y - 3 + (y - 12) * 0.7); line(g, '#cfc8dc', 1.8); } }
    poly(g, [[-4, 13], [4, 13], [0, 18]]); fill(g, '#ff86b8');
  } },
  { id: 'globe', name: 'World', gold: 36, draw: (g) => {
    disc(g, 0, 0, 36); fill(g, '#3a9be8'); g.save(); g.clip(); g.fillStyle = '#4fc274'; for (const [x, y, a, b, r] of [[-20, -16, 17, 12, 0.4], [-10, 14, 9, 17, -0.3], [18, -8, 12, 19, 0.2], [26, 18, 9, 7, 0]]) { disc(g, x, y, a, b, r); g.fill(); } disc(g, -30, -30, 34); fill(g, 'rgba(255,255,255,.16)'); g.restore();
    g.beginPath(); g.ellipse(0, 0, 45, 13, -0.45, 0.35, Math.PI * 1.88); line(g, '#ee4b3c', 4);
  } },
  { id: 'tag', name: 'Golden tag', gold: 39, draw: (g) => {
    g.rotate(-0.35); poly(g, [[-24, -20], [0, -38], [24, -20], [24, 38], [-24, 38]]); fill(g, '#ffc21f'); line(g, '#ffc21f', 8); poly(g, [[-20, -17], [0, -32], [4, -29], [-14, 38], [-22, 38]]); fill(g, '#ffe173');
    disc(g, 0, -20, 6); fill(g, '#fff'); disc(g, 0, -20, 6); line(g, '#c07a0c', 3); g.beginPath(); g.moveTo(-12, 10); g.lineTo(-3, 20); g.lineTo(14, -2); line(g, '#8a4b06', 7);
  } },
];
export const STICKERS: Sticker[] = ART.map(({ id, name, gold }) => ({ id, name, gold }));

/** Draws one with its white peel-off edge, centred in a size x size box. */
function stamp(g: CanvasRenderingContext2D, i: number, x: number, y: number, size: number) {
  const n = Math.ceil(size), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = n;
  const p = a.getContext('2d')!, w = b.getContext('2d')!; p.lineCap = p.lineJoin = 'round'; p.translate(n / 2, n / 2); p.scale(n / 114, n / 114); ART[i].draw(p);
  for (let k = 0; k < 20; k++) { const t = (k / 20) * Math.PI * 2; w.drawImage(a, Math.cos(t) * n * 0.045, Math.sin(t) * n * 0.045); }
  w.globalCompositeOperation = 'source-in'; w.fillStyle = '#fff'; w.fillRect(0, 0, n, n);
  g.drawImage(b, x, y); g.drawImage(a, x, y);
}
const icons = new Map<string, string>();
/** A picture of one sticker as a data URL. */
export function stickerIcon(id: string, size = 128): string {
  const key = `${id}${size}`, old = icons.get(key); if (old) return old;
  const c = document.createElement('canvas'), i = ART.findIndex((a) => a.id === id); c.width = c.height = size;
  if (i >= 0) stamp(c.getContext('2d')!, i, 0, 0, size);
  const url = c.toDataURL('image/png'); icons.set(key, url); return url;
}

const GRID = 4, CELL = 128;
let sheet: THREE.Texture | null = null;
/** All stickers on one texture, so any mix of them is a single draw call. */
export function stickerSheet(): THREE.Texture {
  if (sheet) return sheet;
  const c = document.createElement('canvas'); c.width = c.height = GRID * CELL; const g = c.getContext('2d')!;
  ART.forEach((_, i) => stamp(g, i, (i % GRID) * CELL, Math.floor(i / GRID) * CELL, CELL));
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  return sheet;
}
export const SHEET = 1 / GRID;
/** Lower left corner of a sticker on the sheet, or null if there is no such sticker. */
export function stickerCell(id: string): [number, number] | null { const i = ART.findIndex((a) => a.id === id); return i < 0 ? null : [(i % GRID) * SHEET, 1 - (Math.floor(i / GRID) + 1) * SHEET]; }
