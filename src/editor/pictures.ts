import type { BagColour, BagKind, LevelDef } from '../sim/types';
import { BAG_HEX } from '../render/palette';
import { THEMES } from '../render/themes';
import { boxOf, sizeOf, things, type ThingKind } from './model';

export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const P = (d: string, more = '') => `<path d="${d}" ${more}/>`, L = (d: string, w = 2.4, c = 'currentColor') => P(d, `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`);
const TREAD = P('M2 8h20v4H2z', 'fill="#17141f"') + P('M2 12h20v6H2z', 'fill="#eea030"');
const chev = (d: 1 | -1, xs: number[], c: string) => xs.map((x) => L(d > 0 ? `M${x} 3l3 3-3 3` : `M${x + 3} 3l-3 3 3 3`, 2, c)).join('') ;
const belt = (d: 1 | -1, fast: boolean) => P('M2 12h20v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z', 'fill="#17141f"') + P('M2 12h20v2.5H2z', 'fill="#8d8791"') + chev(d, fast ? [5, 10.5, 16] : [10.5], fast ? '#ff6a50' : '#fff');
/** Our own drawings. Only ever these fixed strings go in as markup. */
const ICONS = {
  move: P('M5 2l14 9-6 1.4 3.4 6.6-3 1.6-3.4-6.7L5 18z'),
  floor: TREAD, vent: P('M2 7h20v11H2z', 'fill="#8e96a8"') + L('M5 10.5h14M5 14.5h14', 2, '#2a2733'),
  kerb: TREAD + P('M2 3h4v5H2zM18 3h4v5h-4z', 'fill="#ffcf1f"') + L('M2 6.5l4-2M18 6.5l4-2', 1.6, '#17141f'),
  beltR: belt(1, false), beltL: belt(-1, false), fastR: belt(1, true), fastL: belt(-1, true),
  erase: P('M14 3l7 7-9 9H7l-4-4z', 'fill="#f0629f"') + P('M8.5 8.5l7 7L12 19H7l-4-4z', 'fill="#fff"') + L('M12 21h9', 2),
  box: L('M4 4h3M10.5 4h3M17 4h3v3M20 10.5v3M20 17v3h-3M13.5 20h-3M7 20H4v-3M4 13.5v-3M4 7V4', 2.2),
  hatch: P('M4 3h16v18H4z', 'fill="#7d8496"') + P('M6.5 7h11v14h-11z', 'fill="#17141f"') + L('M9 14h6M12.5 11l3 3-3 3', 2, '#ffd21f'),
  gate: P('M4 2h16v20H4z', 'fill="#17908f"') + P('M7 9h10v13H7z', 'fill="#0b2f38"') + P('M6 4h12v3H6z', 'fill="#ffd21f"'),
  water: P('M2 10q2.5-3 5 0t5 0 5 0 5 0v11H2z', 'fill="#2f9fe8"') + L('M2 10q2.5-3 5 0t5 0 5 0 5 0', 2, '#cfeeff'),
  trolley: L('M3 4h3v13h14', 2.2) + P('M8 7h11v8H8z', 'fill="#c9d0de"') + '<circle cx="8" cy="20" r="2"/><circle cx="18" cy="20" r="2"/>',
  crate: P('M3 4h18v17H3z', 'fill="#c98d4e"') + L('M3 4h18v17H3zM3 21L21 4', 2, '#7a4d21'),
  door: P('M6 2h12v20H6z', 'fill="#c3c8d4"') + L('M7 6h10M7 10h10M7 14h10', 1.6, '#6b7285') + P('M6 19h12v3H6z', 'fill="#e5342b"'),
  dog: P('M3 9l3-4 2 3h5l5 2 3-3v5l-2 2v6h-3v-4H9v4H6v-6l-3-1z', 'fill="#d99a55"') + '<circle cx="6.5" cy="9.5" r="1" fill="#17141f"/>',
  wind: L('M2 8h11a3 3 0 1 0-3-3M2 12.5h16a3 3 0 1 1-3 3M2 17h7a2.5 2.5 0 1 1-2.5 2.5', 2.2),
  undo: L('M8 4L3 9l5 5M3 9h11a6 6 0 0 1 0 12h-4'), redo: L('M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h4'),
  grid: L('M3 9h18M3 15h18M9 3v18M15 3v18', 2), fit: L('M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6'),
  walk: L('M3 19h.1M7.5 19h.1M12 18h.1M15 14.5h.1', 3) + L('M15 9l3-5 3 5', 2.2), play: P('M6 3l15 9-15 9z'),
  out: L('M12 15V3M7.5 7L12 2.5 16.5 7M4 13v8h16v-8'), into: L('M12 3v12M7.5 11l4.5 4.5L16.5 11M4 13v8h16v-8'),
  back: L('M15 4l-8 8 8 8', 3), bin: L('M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7', 2), pen: L('M4 20l1-5L16 4l4 4L9 19z', 2.2), copy: L('M8 8h12v13H8zM16 8V3H4v13h4', 2.2),
  plus: L('M12 4v16M4 12h16', 3), minus: L('M4 12h16', 3), up: L('M5 15l7-7 7 7', 3), down: L('M5 9l7 7 7-7', 3), left: L('M15 5l-7 7 7 7', 3), right: L('M9 5l7 7-7 7', 3), cross: L('M5 5l14 14M19 5L5 19', 3),
  tick: L('M4 13l5 5L20 6', 3), warn: P('M12 2l11 20H1z', 'fill="#ffd21f"') + L('M12 9v6M12 18.5v.1', 2.4, '#17141f'), stop: '<circle cx="12" cy="12" r="11" fill="#e8472f"/>' + L('M12 6v7M12 17.5v.1', 2.8, '#fff'),
  bag: P('M3 8h18v12H3z') + L('M9 8V4h6v4', 2.2), shelf: L('M3 3v18M21 3v18M3 11h18M3 20h18', 2.4) + P('M7 5h4v5H7zM13 14h4v5h-4z'), gear: L('M4 7h9M19 7h1M4 17h1M11 17h9', 2.6) + '<circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
  tag: P('M3 7l6-4h12v18H9l-6-4z', 'fill="#ffd21f"') + '<circle cx="7.5" cy="12" r="1.6" fill="#17141f"/>' + L('M11.5 12.5l2.5 2.5 4.5-6', 2.2, '#17141f'),
} as const;
export type IconName = keyof typeof ICONS;
export function icon(name: IconName): HTMLElement {
  const e = document.createElement('span'); e.className = 'ico'; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
  return e;
}
/** A small suitcase in the right colour and proportions. */
export function bagPicture(kind: BagKind, colour: BagColour): HTMLElement {
  const [w, h] = { regular: [19, 17], little: [12, 11], briefcase: [27, 13], trunk: [27, 23] }[kind], x = 16 - w / 2, y = 28 - h, c = hex(BAG_HEX[colour]);
  const e = document.createElement('span'); e.className = 'ed-bag'; e.setAttribute('aria-hidden', 'true');
  const eye = (cx: number) => `<circle cx="${cx}" cy="${y + h * 0.28}" r="${h * 0.17}" fill="#fff"/><circle cx="${cx + 0.6}" cy="${y + h * 0.3}" r="${h * 0.08}" fill="#17141f"/>`;
  e.innerHTML = `<svg viewBox="0 0 32 32"><path d="M${16 - w * 0.2} 28v3M${16 + w * 0.2} 28v3" stroke="#17141f" stroke-width="2.4"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${c}" stroke="#17141f" stroke-width="1"/><path d="M${x} ${y + h * 0.52}h${w}" stroke="#17141f" stroke-width="1.4"/>${eye(16 - w * 0.17)}${eye(16 + w * 0.17)}${kind === 'little' ? `<path d="M${x + 1.5} ${y}l1-4 3 4zM${x + w - 1.5} ${y}l-1-4-3 4z" fill="${c}" stroke="#17141f"/>` : ''}</svg>`;
  return e;
}
export const THING_NAMES: Record<ThingKind, string> = { hatch: 'Hatch', gate: 'Boarding gate', water: 'Water', block: 'Trolley', door: 'Metal door', dog: 'Dog', wind: 'Wind' };

/** Flat colour of a tile, for tiles the 3D view has not caught up with and for small maps. */
export function drawTile(g: CanvasRenderingContext2D, ch: string, x: number, y: number, s: number, theme: LevelDef['area'], covered = false) {
  const t = THEMES[theme], belt = '<>()'.includes(ch);
  g.fillStyle = ch === 'v' ? '#8e96a8' : belt ? '#17141f' : hex(t.beam); g.fillRect(x, y, s, s);
  g.fillStyle = ch === 'k' ? '#ffcf1f' : belt ? '#a59fab' : ch === 'v' ? '#2a2733' : hex(t.tread); if (!covered || belt || ch === 'k') g.fillRect(x, y, s, s * 0.22);
  if (!belt) return;
  const d = ch === '>' || ch === ')' ? 1 : -1, n = ch === '(' || ch === ')' ? 2 : 1;
  g.fillStyle = n === 2 ? '#ff6a50' : '#fff';
  for (let i = 0; i < n; i++) { const cx = x + s * (n === 2 ? 0.36 + i * 0.28 : 0.5), cy = y + s * 0.62, r = s * 0.17; g.beginPath(); g.moveTo(cx - d * r * 0.7, cy - r); g.lineTo(cx + d * r * 0.8, cy); g.lineTo(cx - d * r * 0.7, cy + r); g.fill(); }
}
/** A little map of a level. */
export function thumbnail(def: Pick<LevelDef, 'map' | 'area'> & Partial<LevelDef>, w = 260, h = 146): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, d = def as LevelDef, { w: W, h: H } = sizeOf(d), s = Math.min(w / (W + 1), h / (H + 1)), ox = (w - W * s) / 2, oy = (h + H * s) / 2, t = THEMES[d.area];
  c.width = w; c.height = h; c.className = 'ed-thumb'; c.setAttribute('aria-hidden', 'true');
  g.fillStyle = hex(t.wall); g.fillRect(0, 0, w, h);
  const rect = (x: number, y: number, rw: number, rh: number, fill: string) => { g.fillStyle = fill; g.fillRect(ox + x * s, oy - (y + rh) * s, rw * s, rh * s); };
  for (const r of things(d)) {
    const b = boxOf(d, r);
    rect(b.x, b.y, b.w, b.h, { hatch: '#5b6172', gate: '#0f7f80', water: '#2f9fe8', block: d.blocks?.[r.i]?.kind === 'crate' ? '#c98d4e' : '#aab2c4', door: '#e5342b', dog: '#b9713a', wind: 'rgb(255 255 255 / .55)' }[r.kind]);
    if (r.kind === 'gate') rect(b.x + 0.2, b.y + 2.2, b.w - 0.4, 0.6, '#ffd21f');
  }
  d.map.forEach((row, i) => [...row].forEach((ch, x) => { if (ch !== '.') drawTile(g, ch, ox + x * s, oy - (H - i) * s, s + 0.5, d.area, (d.map[i - 1]?.[x] ?? '.') !== '.'); }));
  return c;
}
