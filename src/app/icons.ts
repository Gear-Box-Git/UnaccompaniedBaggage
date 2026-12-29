import { BAG_HEX } from '../render/palette';
import type { BagColour, BagKind } from '../sim/types';

export const ICONS = {
  play: '<path d="M7 4.5v15l13-7.5z"/>', pause: '<path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/>', rewind: '<path d="M12 5v14L2.500 12zM21.500 5v14L12 12z"/>', fast: '<path d="M12 5v14l9.500-7zM2.500 5v14L12 12z"/>',
  undo: '<path d="M9 4 3 9.500 9 15v-3.500h5a3.500 3.500 0 0 1 0 7H8V21h6a6 6 0 0 0 0-12H9z"/>', hint: '<path d="M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2zM8.500 18.500h7V20h-7zM10 21h4v1.300h-4z"/>', menu: '<path d="M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z"/>', restart: '<path d="M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5v4l6-5.500L12 0z"/>', plane: '<path d="M2 14l9-3V4.500a1.500 1.500 0 0 1 3 0V11l8 3v2.500l-8-2V19l2.500 1.500V22L12.500 21 9 22v-1.500L11 19v-4.500l-9 2z"/>',
  back: '<path d="M14.500 4 6 12l8.500 8 2.500-2.600L11.200 12 17 6.600z"/>', next: '<path d="M9.500 4 18 12l-8.500 8L7 17.400 12.800 12 7 6.600z"/>', gear: '<path d="M10 2h4l.6 2.700 1.800 1L19 4.900l2 3.400-2 1.900v2l2 1.900-2 3.400-2.600-.8-1.800 1L14 21h-4l-.6-2.700-1.800-1-2.600.8-2-3.400 2-1.900v-2L3 8.300l2-3.400 2.600.8 1.800-1zm2 6a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z"/>',
  sticker: '<path d="M12 2l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.200 5.900 20.600l1.400-6.800L2.200 9.100l6.900-.8z"/>', tag: '<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm5 2.500a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z"/>', two: '<path d="M7.500 4a3.200 3.200 0 1 1 0 6.400A3.200 3.200 0 0 1 7.500 4zM16.500 4a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400zM1.500 19c0-4 2.500-6.800 6-6.800 1.800 0 3.400.8 4.500 2 1.100-1.200 2.700-2 4.500-2 3.500 0 6 2.800 6 6.800z"/>',
  editor: '<path d="M3 17.500V21h3.500L17.300 10.200l-3.500-3.500zM15.200 5.300l3.500 3.500L21 6.500 17.500 3z"/>', heart: '<path d="M12 21C5 15.500 2.500 12 2.500 8.200A4.800 4.800 0 0 1 12 6.600a4.800 4.800 0 0 1 9.500 1.600C21.500 12 19 15.500 12 21z"/>', quit: '<path d="M4 3h9v3H7v12h6v3H4zM15 7l6 5-6 5v-3.500H9v-3h6z"/>', lock: '<path d="M7 10V7.500a5 5 0 0 1 10 0V10h1.500v11h-13V10zm2.500 0h5V7.500a2.500 2.500 0 0 0-5 0z"/>', check: '<path d="M9.500 19 3 12.500 5.500 10l4 4L18.500 5 21 7.500z"/>', eye: '<path d="M12 5c5 0 8.700 3.600 10 7-1.300 3.400-5 7-10 7S3.300 15.400 2 12c1.300-3.400 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>', film: '<path d="M3 4h18v16H3zm2 2v2.500h2V6zm12 0v2.500h2V6zM5 10.700v2.600h2v-2.600zm12 0v2.600h2v-2.600zM5 15.500V18h2v-2.500zm12 0V18h2v-2.500z"/>',
};
export type IconId = keyof typeof ICONS;
const SVG = (d: string) => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill-rule="evenodd">${d}</svg>`; return s; };
export const icon = (k: IconId) => SVG(ICONS[k]);

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const mix = (n: number, k: number) => hex([16, 8, 0].reduce((o, s) => { const c = (n >> s) & 255, v = k > 0 ? c + (255 - c) * k : c * (1 + k); return o | (Math.round(v) << s); }, 0));
/** A flat little portrait of a bag for menus. `letter` replaces his eyes, for the logotype. */
export function bagPic(colour: BagColour, kind: BagKind = 'regular', o: { mood?: 'happy' | 'plain' | 'sad' | 'sulky' | 'sleepy'; letter?: string; walk?: boolean } = {}): HTMLElement {
  const c = BAG_HEX[colour], [w, h] = { regular: [92, 78], little: [62, 58], briefcase: [104, 64], trunk: [116, 96] }[kind], x = 60 - w / 2, y = 104 - h, mid = y + h / 2, sx = w * 0.3, e = kind === 'little' ? 9 : kind === 'trunk' ? 14 : 12, ey = y + h * 0.25;
  const lids = { sad: 22, sulky: -18, sleepy: 1 }[o.mood as string] ?? 0;
  const eyes = o.mood === 'happy' ? [-1, 1].map((s) => `<path d="M${60 + s * e * 1.1 - e * 0.8} ${ey + 3}q${e * 0.8} ${-e} ${e * 1.6} 0" fill="none" stroke="#1d1a26" stroke-width="4.500" stroke-linecap="round"/>`).join('')
    : [-1, 1].map((s) => `<circle cx="${60 + s * e * 1.02}" cy="${ey}" r="${e}" fill="#fff"/><circle cx="${60 + s * e * 1.02 + e * 0.2}" cy="${ey + 1}" r="${e * 0.52}" fill="#1d1a26"/><circle cx="${60 + s * e * 1.02}" cy="${ey - 3}" r="${e * 0.16}" fill="#fff"/>${lids ? `<path d="M${60 + s * e * 1.02 - e - 0.5} ${ey}a${e + 0.5} ${e + 0.5} 0 0 1 ${2 * e + 1} 0z" fill="${mix(c, -0.18)}" transform="rotate(${s * lids} ${60 + s * e * 1.02} ${ey})"/>` : ''}`).join('');
  const shoe = (s: number) => `<g class="leg l${s < 0 ? 0 : 1}"><path d="M${60 + s * w * 0.18} 100v14" stroke="#1d1a26" stroke-width="5.500"/><ellipse cx="${60 + s * w * 0.18 + 5}" cy="117" rx="11" ry="6" fill="${o.letter ? '#fff' : '#1d1a26'}"/></g>`;
  const span = document.createElement('span'); span.className = `bagpic ${o.mood ?? ''}${o.walk ? ' walk' : ''}`; span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 120 126">${shoe(-1)}${shoe(1)}<g class="body"><path d="M${60 - 15} ${y + 3}v-7a10 10 0 0 1 10-10h10a10 10 0 0 1 10 10v7" fill="none" stroke="#1d1a26" stroke-width="6.500"/>
<rect x="${x}" y="${mid + 1}" width="${w}" height="${h / 2}" rx="11" fill="${hex(c)}"/><rect x="${x}" y="${y}" width="${w}" height="${h / 2}" rx="11" fill="${hex(c)}"/><rect x="${x + 5}" y="${y + 4}" width="${w - 10}" height="7" rx="3.500" fill="${mix(c, 0.35)}"/><rect x="${x + 6}" y="${y + h - 9}" width="${w - 12}" height="6" rx="3" fill="${mix(c, -0.22)}"/>
${o.letter ? '' : [-1, 1].map((s) => `<rect x="${60 + s * sx - 3}" y="${y}" width="6" height="${h}" fill="#1d1a26"/>`).join('')}${[-1, 1].map((s) => `<rect x="${60 + s * sx - 6}" y="${mid - 4}" width="12" height="9" rx="2" fill="#d5d8e0"/>`).join('')}
${o.letter ? `<text x="60" y="${y + h * 0.83}" text-anchor="middle" font-family="Rubik Variable" font-weight="900" font-size="${h * 0.93}" fill="#fff" stroke="#1d1a26" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${o.letter}</text>` : eyes}</g></svg>`;
  return span;
}
