import * as THREE from 'three';
import { ladderFrom, traceThrow, windAt } from '../sim/sim';
import type { Level } from '../sim/level';
import { SUB, type Bag, type Dir, type ItemKind, type SimState } from '../sim/types';
import { T } from '../sim/tuning';
import { at, ball, box, merge, outline, paint } from './geo';
import { ladderGeometry, pieceGeometry } from './items';
import { GOLD } from './palette';
import { chevron } from './scenery';

const DOT = ball(1, 10), RING = new THREE.TorusGeometry(0.5, 0.055, 8, 32), HOOP = new THREE.TorusGeometry(1, 0.014, 6, 72), DISC = new THREE.CircleGeometry(1, 48), SQUARE = new THREE.PlaneGeometry(1, 1), BAR = box(1, 1, 0.05, 0.4, 1), ARROW = chevron(1.5);
const CROSS = merge([0.78, -0.78].map((r) => paint(box(0.8, 0.17, 0.06, 0.04, 1), 0xffffff, at(0, 0, 0, 0, 0, r))));
const BANG = merge([paint(box(0.15, 0.44, 0.08, 0.05, 1), 0xffffff, at(0, 0.13, 0)), paint(ball(0.1, 10), 0xffffff, at(0, -0.24, 0))]);
const FLAKE = merge([0, 1, 2].map((i) => paint(box(0.42, 0.07, 0.05, 0.03, 1), 0xffffff, at(0, 0, 0, 0, 0, (i * Math.PI) / 3))));
const ICE = 0xaee6ff, RED = 0xff3f2e;

/** Shows what an item would do before it is let out: gold for what will happen, red with a cross for what will not work. */
export class Preview extends THREE.Group {
  private gold = new THREE.MeshBasicMaterial({ color: GOLD, depthTest: false }); private red = new THREE.MeshBasicMaterial({ color: RED, depthTest: false }); private ice = new THREE.MeshBasicMaterial({ color: ICE, depthTest: false });
  private haze = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.2, depthTest: false, depthWrite: false }); private faint = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.55, depthTest: false });
  private ink: THREE.Material;
  private pool: THREE.Mesh[] = []; private used = 0; private key = '';
  constructor() { super(); this.ink = outline.clone(); this.ink.onBeforeCompile = outline.onBeforeCompile; this.ink.customProgramCacheKey = outline.customProgramCacheKey; this.ink.depthTest = false; }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rz: number, sx: number, sy: number, ry: number, order: number) {
    let o = this.pool[this.used]; if (!o) { o = new THREE.Mesh(); o.frustumCulled = false; this.pool.push(o); this.add(o); } this.used++;
    o.visible = true; o.geometry = g; o.material = m; o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.set(sx, sy, Math.min(1, sx, sy)); o.renderOrder = order;
  }
  /** A solid shape with a dark edge, so it shows on any background. */
  private put(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, o: { rz?: number; ry?: number; s?: number; sy?: number; z?: number } = {}) {
    const s = o.s ?? 1, sy = o.sy ?? s, z = o.z ?? 0.7; this.mesh(g, this.ink, x, y, z, o.rz ?? 0, s, sy, o.ry ?? 0, 19); this.mesh(g, m, x, y, z, o.rz ?? 0, s, sy, o.ry ?? 0, 21);
  }
  private zone(x0: number, y0: number, x1: number, y1: number) {
    const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (w <= 0) return;
    this.mesh(SQUARE, this.haze, cx, cy, 0.6, 0, w, h, 0, 18);
    for (const [x, y, a, b] of [[cx, y0, w, 0.05], [cx, y1, w, 0.05], [x0, cy, 0.05, h], [x1, cy, 0.05, h]]) this.mesh(SQUARE, this.gold, x, y, 0.62, 0, a, b, 0, 19);
  }
  private arrow(x: number, y: number, a: number, s = 1, m: THREE.Material = this.gold) { this.put(ARROW, m, x, y, { rz: a, s }); }
  get busy() { return this.used > 0; }
  hide() { if (!this.key) return; this.key = ''; for (let i = 0; i < this.used; i++) this.pool[i].visible = false; this.used = 0; }

  show(L: Level, S: SimState, b: Bag, dir: Dir, items: ItemKind[]) {
    const key = `${b.id}|${dir}|${items}|${b.x}|${b.y}|${b.phase}|${S.tick >> 2}`;
    if (key === this.key) return;
    this.hide(); this.key = key;
    const x = b.x / SUB, y = b.y / SUB, solid = (c: number, r: number) => c < 0 || c >= L.w || (r >= 0 && r < L.h && L.cells[r * L.w + c] !== 0), c0 = Math.floor(x), right = dir > 0 ? 0 : Math.PI;
    /** Floor or water under a column, looking down from y. */
    const below = (px: number, from: number) => { let r = Math.floor(from + 0.01); const c = Math.floor(px); while (r > -2 && !solid(c, r - 1)) r--; const w = L.def.water?.find((q) => px >= q.x && px <= q.x + q.w); return w && w.surface > r ? { y: w.surface, wet: true } : { y: r, wet: false }; };
    for (const item of items) switch (item) {
      case 'ladder': {
        const s = b.phase === 'walk' ? ladderFrom(L, S, b.x, b.y, dir) : null;
        if (!s) { this.put(CROSS, this.red, x + dir * 1.2, y + 0.9); break; }
        if (s.mode === 'bridge') { this.put(ladderGeometry((s.x1 - s.x0) / SUB, true), this.gold, s.x0 / SUB, s.y / SUB + 0.07, { z: 0.3 }); this.arrow((s.x0 + s.x1) / 2 / SUB, s.y / SUB + 0.55, right); }
        else if (s.mode === 'climb') { this.put(ladderGeometry((s.yt - s.yb) / SUB + 0.2, false), this.gold, s.xf / SUB, s.yb / SUB, { rz: Math.PI / 2, z: 0.3 }); const up = s.yt > b.y + 100; this.arrow(s.xf / SUB, (up ? s.yt / SUB + 0.65 : s.yb / SUB - 0.1), up ? Math.PI / 2 : -Math.PI / 2); }
        else { this.put(ladderGeometry(4, true), this.red, x + dir * 0.5, y + 0.1, { z: 0.3, ry: right }); this.put(CROSS, this.red, x + dir * 2.5, y + 0.95, { s: 1.15 }); }
        break;
      }
      case 'spring': {
        const t = traceThrow(L, S, b, dir), n = t.path.length, m = t.end === 'lost' ? this.red : this.gold;
        for (let i = 0; i < n; i += 2) this.put(DOT, m, t.path[i][0] / SUB, t.path[i][1] / SUB + 0.45, { s: 0.085 });
        const [ex, ey] = t.path[n - 1]; if (t.end === 'lost') this.put(CROSS, this.red, ex / SUB, Math.max(-0.6, ey / SUB) + 0.6, { s: 1.15 }); else { this.put(RING, this.gold, ex / SUB, ey / SUB + 0.08, { sy: 0.3, s: 1 }); this.arrow(ex / SUB, ey / SUB + 0.62, -Math.PI / 2); }
        break;
      }
      case 'fan': {
        const r = T.fanRange / SUB, row = Math.floor(y + 0.5); let d = 0; while (d < r && !solid(Math.floor(x + dir * (d + 0.5)), row)) d++;
        const end = dir > 0 ? Math.min(x + r, Math.floor(x + d + 0.5)) : Math.max(x - r, Math.ceil(x - d - 0.5)), far = d >= r ? x + dir * r : end; this.zone(Math.min(x, far), y - 0.5, Math.max(x, far), y + 3);
        for (let i = 0; i < 3; i++) for (const h of [0.6, 1.9]) { const px = x + dir * (1.2 + i * 1.7 + (h > 1 ? 0.6 : 0)); if ((far - px) * dir > 0.2) this.arrow(px, y + h, right, 1.15); } break;
      }
      case 'magnet': {
        const r = T.magnetRange / SUB; this.zone(Math.max(0, dir > 0 ? x : x - r), y - 0.02, Math.min(L.w, dir > 0 ? x + r : x), y + 1.5);
        for (let i = 0; i < 3; i++) this.arrow(x + dir * (1.4 + i * 1.7), y + 0.75, Math.PI - right, 1.15);
        const near = (px: number, py: number) => (px - x) * dir > 0 && Math.abs(px - x) <= r && Math.abs(py - y) <= 1.5;
        for (const k of S.blocks) if (k.kind === 'trolley' && near(k.x / SUB, k.y / SUB)) this.put(RING, this.gold, k.x / SUB, k.y / SUB + 0.5, { s: 1.5 });
        for (const o of S.bags) if (o.kind === 'briefcase' && o !== b && o.phase === 'walk' && near(o.x / SUB, o.y / SUB)) this.put(RING, this.gold, o.x / SUB, o.y / SUB + 0.45, { s: 1.4 });
        for (const k of L.def.doors ?? []) if (near(k.x + 0.5, k.y)) this.arrow(k.x + 0.5, k.y + k.h + 0.95, Math.PI / 2, 1.2); break;
      }
      case 'clock': {
        const r = T.clockRadius / SUB; this.mesh(DISC, this.haze, x, y, 0.6, 0, r, r, 0, 18); this.mesh(HOOP, this.gold, x, y, 0.62, 0, r, r, 0, 19);
        for (const o of S.bags) if (o !== b && !o.open && !['queue', 'chute', 'carried', 'home', 'lost'].includes(o.phase) && Math.hypot(o.x - b.x, o.y - b.y) <= T.clockRadius) this.put(FLAKE, this.ice, o.x / SUB, o.y / SUB + 1.45);
        for (const d of S.dogs) if (d.phase === 'sleep' && Math.hypot(d.x - b.x, d.y - b.y) <= T.dogHears) this.put(BANG, this.red, d.x / SUB, d.y / SUB + 1.5, { s: 1.2 }); break;
      }
      case 'cactus': for (const s of [-1, 1]) { const w = T.cactusReach / SUB; this.put(BAR, this.gold, x + s * w, y + 0.6, { s: 0.09, sy: 1.2 }); this.arrow(x + s * (w + 0.42), y + 0.6, s > 0 ? 0 : Math.PI); } break;
      case 'balloons': {
        let r = Math.floor(y + 0.95); while (r < L.h && !solid(c0, r)) r++; const top = r < L.h ? r - 2 : L.h - 1;
        for (let h = y + 1.3; h < top + 1; h += 0.45) this.put(DOT, this.gold, x, h, { s: 0.075 });
        if (top > y + 0.1) { this.mesh(pieceGeometry('balloons'), this.faint, x, top + 0.62, 0.5, 0, 0.6, 0.6, 0, 20); this.arrow(x, top + 0.5, Math.PI / 2, 1.2); if (r < L.h) this.put(BAR, this.gold, x, top + 2, { s: 1.3, sy: 0.09 }); } else this.put(CROSS, this.red, x, y + 1.7); break;
      }
      case 'umbrella': {
        const f = below(x, y), wind = Math.sign(windAt(L, S, b.x, b.y, b.id)); this.mesh(pieceGeometry('canopy0'), this.faint, x, y + 1.35, 0.5, 0, 0.95, 0.95, 0, 20);
        if (y - f.y > 0.3) { for (let h = y - 0.4; h > f.y + 0.7; h -= 0.7) this.arrow(x, h, -Math.PI / 2, 0.9); if (f.wet || f.y < -0.5) this.put(CROSS, this.red, x, Math.max(-0.6, f.y) + 0.4); else this.put(RING, this.gold, x, f.y + 0.08, { sy: 0.3, s: 1 }); }
        if (wind) for (const i of [0.95, 1.4]) this.arrow(x + wind * i, y + 1.7, wind > 0 ? 0 : Math.PI, 1.2); else if (y - f.y <= 0.3) for (const s of [-1, 1]) this.arrow(x + s * 0.95, y + 1.35, -Math.PI / 2, 0.8); break;
      }
      case 'duck': {
        let hit: { x: number; y: number } | null = null;
        if (b.phase === 'air' || b.phase === 'float') { const f = below(x, y); if (f.wet) hit = { x, y: f.y }; }
        else for (let d = 0.5; d <= T.duckHop / SUB && !hit; d += 0.1) { const px = x + dir * d, c = Math.floor(px); if (solid(c, Math.round(y) - 1)) continue; const f = below(px, y); if (f.wet && y - f.y <= 3) { const e = dir > 0 ? c : c + 1; hit = { x: e + dir * 0.95, y: f.y }; } break; }
        if (hit) { this.mesh(pieceGeometry('duck'), this.faint, hit.x, hit.y - 0.25, 0.5, 0, 1.35, 1.1, dir > 0 ? 0 : Math.PI, 20); for (const i of [1.6, 2.1]) this.arrow(hit.x + dir * i, hit.y + 0.4, right, 1.2); } else this.put(CROSS, this.red, x + dir * 1.1, y + 0.7); break;
      }
    }
  }
}
