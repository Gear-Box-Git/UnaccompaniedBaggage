import type { Level } from '../sim/level';
import { surfaceAt } from '../sim/sim';
import { SUB, TPS } from '../sim/types';

/** A part of the picture hidden under the interface, in fractions of its width and height from the top left. */
export interface Cover { l: number; t: number; r: number; b: number }
export interface Shot { x: number; y: number; h: number }

/** How big the gate is drawn: it shrinks a little under a low ceiling. */
export function gateSize(L: Level): number {
  const { x, y } = L.def.gate; let room = 5;
  for (let c = Math.floor(x - 0.9); c <= Math.floor(x + 0.9); c++) for (let r = Math.round(y); r < L.h && r < y + room; r++) if (c >= 0 && c < L.w && L.cells[r * L.w + c]) room = r - y;
  return Math.max(0.55, Math.min(1, (room - 0.05) / 3.35));
}

/** Corners of everything a player must be able to see: floors with `head` units of room for bags on them, water, hatch and gate. Solid ground below and bare wall above are left out. */
function musts(L: Level, head: number): [number, number][] {
  const p: [number, number][] = [], solid = (c: number, r: number) => r >= 0 && r < L.h && L.cells[r * L.w + c] !== 0, { hatch, gate, water = [] } = L.def, k = gateSize(L);
  const add = (x0: number, x1: number, y0: number, y1: number) => p.push([x0, y0], [x1, y0], [x0, y1], [x1, y1]);
  const pools = water.map((w, i) => { let low = Infinity; for (let t = 0; t <= L.def.time; t++) low = Math.min(low, surfaceAt(L, i, t * TPS) / SUB); return { x0: w.x, x1: w.x + w.w, low }; });
  for (const w of pools) add(w.x0, w.x1, w.low - 0.9, w.low + 2);
  // A ceiling from wall to wall, over the hatch and the gate: nobody ever walks on top of it.
  const lid = (r: number) => { if (r < hatch.y || r < gate.y) return false; for (let c = 0; c < L.w; c++) if (!solid(c, r)) return false; return true; };
  for (let c = 0; c < L.w; c++) for (let r = 0; r < L.h; r++) {
    if (!solid(c, r) || solid(c, r + 1)) continue;
    if (lid(r)) { add(c, c + 1, r, r + 1); break; }
    let room = 1; while (room < head && !solid(c, r + 1 + room)) room++;
    if (pools.some((w) => c + 0.5 > w.x0 && c + 0.5 < w.x1 && r + 1 < w.low)) continue;
    add(c ? c : -0.55, c < L.w - 1 ? c + 1 : L.w + 0.55, r + 0.45, r + 1 + room);
  }
  add(hatch.x - 0.95, hatch.x + 0.95, hatch.y - 0.2, hatch.y + 2.1); add(gate.x - 1, gate.x + 1, gate.y - 0.4, gate.y + 3.35 * k);
  return p;
}

/** The closest shot that keeps everything that matters clear of the interface, at every angle the picture rolls to. `head` is the room to show above each floor. `floor` is the height that spare room below should reach down to. */
export function frameLevel(L: Level, aspect: number, covers: Cover[], bottom: number, head = 2, floor = -1.9): Shot {
  const pts = musts(L, head), banks = (L.def.banks ?? []).map((b) => b.v * 0.13), rolls = [...new Set([0, Math.min(0, ...banks), Math.max(0, ...banks)])];
  const seen = rolls.map((a) => { const s = Math.sin(a), c = Math.cos(a), u = new Map<string, [number, number]>(); for (const [x, y] of pts) u.set(`${x},${y}`, [x * c - y * s, x * s + y * c]); return { s, c, p: [...u.values()] }; });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const fits = (cx: number, cy: number, h: number) => seen.every(({ s, c, p }) => {
    const ox = cx * c - cy * s, oy = cx * s + cy * c;
    return p.every(([x, y]) => { const u = 0.5 + (x - ox) / (h * aspect), v = 0.5 - (y - oy) / h; return u >= 0 && u <= 1 && v >= 0 && v <= 1 && !covers.some((q) => u > q.l && u < q.r && v > q.t && v < q.b); });
  });
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const best = (h: number, n: number): Shot | null => {
    const slack = Math.max(0, (h * aspect - (x1 - x0)) / 2), want = floor + h * (0.5 - bottom); let shot: Shot | null = null, score = Infinity;
    for (let i = -6; i <= 6; i++) for (let j = -n; j <= n; j++) {
      const x = mx + (slack * i) / 6, y = my + (h * 0.4 * j) / n, s = Math.abs(x - mx) * 1.5 + Math.abs(y - want);
      if (s < score && fits(x, y, h)) { score = s; shot = { x, y, h }; }
    }
    return shot;
  };
  let lo = Math.max((x1 - x0) / aspect, 5), hi = Math.max(lo, y1 - y0) * 4;
  for (let i = 0; i < 11; i++) { const h = (lo + hi) / 2; if (best(h, 24)) hi = h; else lo = h; }
  return best(hi * 1.012, 48) ?? { x: mx, y: my, h: hi };
}
