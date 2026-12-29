import { addThing, anchorOf, boxOf, cellAt, charAt, erase, exists, handlesOf, inside, lineCells, moveThing, paint, rectCells, removeThing, sameRef, setBox, sizeOf, sizeThing, snap, things, thingsAt, type CellPos, type Ref, type Side, type ThingKind } from './model';
import { drawTile } from './pictures';
import type { Editor } from './editor';

export type Tool = { t: 'move' } | { t: 'paint'; ch: string } | { t: 'erase' } | { t: 'place'; kind: ThingKind; block?: 'trolley' | 'crate' };
export interface Path { points: [number, number][]; end: 'home' | 'lost' | 'on' }

type Drag =
  | { k: 'pan'; x: number; y: number }
  | { k: 'paint'; ch: string; last: CellPos; group: string; moved: boolean }
  | { k: 'box'; ch: string; from: CellPos; to: CellPos; moved: boolean }
  | { k: 'thing'; ref: Ref; dx: number; dy: number; group: string }
  | { k: 'size'; ref: Ref; hx: number; hy: number; group: string }
  | { k: 'side'; side: Side; from: number; n: number; group: string }
  | { k: 'region'; kind: 'water' | 'wind'; x: number; y: number; ref: Ref | null; group: string };

const FRONT = 0.85, INK = '#1d1a26', GOLD = '#ffd21f';
export const TILE_NAMES: Record<string, string> = { '.': 'empty', '#': 'floor', v: 'vent', k: 'kerb', '>': 'belt right', '<': 'belt left', ')': 'fast belt right', '(': 'fast belt left' };
const TINT: Record<ThingKind, string> = { hatch: '#cfd4e2', gate: '#35d0c8', water: '#1f7fd0', block: '#f0a040', door: '#e8472f', dog: '#f0a040', wind: '#ffffff' };
let strokes = 0;

/** The see-through sheet over the 3D picture: grid, outlines, handles, and everything the pointer and arrow keys do there. */
export class Stage {
  readonly el = document.createElement('canvas');
  /** What the camera is looking at: centre and height in units. */
  cam = { x: 9, y: 6, h: 14 };
  grid = true; path: Path | null = null;
  cursor: CellPos = [1, 1];
  private g = this.el.getContext('2d')!;
  private drag: Drag | null = null; private fingers = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; x: number; y: number } | null = null;
  private hover: { x: number; y: number } | null = null; private space = false;
  /** Whether the arrow keys were used last, which shows their square instead of the pointer's. */
  private keyed = false;
  /** The camera stays put when the window changes unless it is still showing everything. */
  private fitted = true;

  constructor(private readonly ed: Editor) {
    const e = this.el; e.className = 'ed-stage'; e.tabIndex = 0;
    e.setAttribute('role', 'application'); e.setAttribute('aria-label', 'Map. Arrow keys move the square, Enter uses the chosen tool, Delete rubs out.');
    e.addEventListener('pointerdown', (v) => this.down(v)); e.addEventListener('pointermove', (v) => this.move(v));
    e.addEventListener('pointerup', (v) => this.up(v)); e.addEventListener('pointercancel', (v) => { this.fingers.delete(v.pointerId); this.pinch = null; this.cancel(); });
    e.addEventListener('pointerleave', () => { if (!this.drag) this.hover = null; });
    e.addEventListener('contextmenu', (v) => v.preventDefault());
    e.addEventListener('wheel', (v) => { v.preventDefault(); const p = this.at(v); if (v.shiftKey) this.pan(-(v.deltaY || v.deltaX), 0); else this.zoom(Math.exp(Math.max(-120, Math.min(120, v.deltaY * (v.deltaMode ? 30 : 1))) * 0.0016), p.x, p.y); }, { passive: false });
    e.addEventListener('keydown', (v) => this.key(v)); e.addEventListener('keyup', (v) => { if (v.code === 'Space') this.space = false; });
    e.addEventListener('blur', () => (this.space = false));
  }
  private get view() { return this.ed.host.view; }
  private get def() { return this.ed.doc.def; }
  get busy() { return this.drag !== null && this.drag.k !== 'pan'; }

  /* ---- camera ---- */
  private at(e: { clientX: number; clientY: number }) { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /** Screen to level units, on the front face of the floors, where the grid is drawn. */
  world(sx: number, sy: number) { const p = this.view.toWorld(sx, sy), c = this.view.camera.position, k = FRONT / c.z; return { x: p.x + (c.x - p.x) * k, y: p.y + (c.y - p.y) * k }; }
  screen(x: number, y: number) { return this.view.toScreen(x, y, FRONT); }
  look(now = true) { this.view.manual = { ...this.cam }; this.view.frame(now); }
  shift(dx: number, dy: number) { this.cam.x += dx; this.cam.y += dy; this.look(); }
  pan(dx: number, dy: number) { const u = 1 / this.view.scale; this.cam.x -= dx * u; this.cam.y += dy * u; this.hold(); }
  zoom(f: number, sx = this.el.clientWidth / 2, sy = this.el.clientHeight / 2) {
    const { w, h } = sizeOf(this.def), p = this.world(sx, sy), n = Math.max(4, Math.min(Math.max(h, w * 0.6) * 2.2, this.cam.h * f)), k = n / this.cam.h;
    this.cam = { h: n, x: p.x + (this.cam.x - p.x) * k, y: p.y + (this.cam.y - p.y) * k }; this.hold();
  }
  private hold() { const { w, h } = sizeOf(this.def); this.fitted = false; this.cam.x = Math.max(-1, Math.min(w + 1, this.cam.x)); this.cam.y = Math.max(-1, Math.min(h + 1, this.cam.y)); this.look(); }
  /** Shows the whole map in the space the panels leave free. */
  fit(now = false) {
    const { w, h } = sizeOf(this.def), W = this.el.clientWidth, H = this.el.clientHeight, f = this.ed.freeSpace(); if (!W || !H) return;
    const u = Math.max((w + 2.4) / f.w, (h + 2) / f.h);
    this.cam = { h: u * H, x: w / 2 - (f.x + f.w / 2 - W / 2) * u, y: h / 2 + (f.y + f.h / 2 - H / 2) * u }; this.fitted = true; this.look(now);
  }
  resized() { if (this.fitted) this.fit(true); }

  /* ---- pointer ---- */
  private down(e: PointerEvent) {
    this.el.focus({ focusVisible: false } as FocusOptions); this.el.setPointerCapture(e.pointerId);
    const p = this.at(e); this.hover = p; this.keyed = false;
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, p);
      if (this.fingers.size === 2) { this.cancel(); const [a, b] = [...this.fingers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
      if (this.fingers.size > 1) return;
    }
    if (this.drag) return;
    if (e.button === 1 || (e.button === 0 && this.space)) { this.drag = { k: 'pan', ...p }; return; }
    const w = this.world(p.x, p.y), cell: CellPos = [Math.floor(w.x), Math.floor(w.y)], tool = this.ed.tool, group = `drag-${++strokes}`;
    if (e.button === 2) return this.startPaint('.', cell, group, e.shiftKey || this.ed.box);
    if (e.button !== 0) return;
    if (tool.t === 'paint') return this.startPaint(tool.ch, cell, group, e.shiftKey || this.ed.box);
    if (tool.t === 'erase') return this.startPaint('.', cell, group, e.shiftKey || this.ed.box);
    if (tool.t === 'place') {
      if (tool.kind === 'water' || tool.kind === 'wind') { this.drag = { k: 'region', kind: tool.kind, x: snap(w.x, 0.5), y: snap(w.y, 0.5), ref: null, group }; return; }
      const ref = this.place(tool.kind, w.x, w.y, group, tool.block);
      if (ref) { const a = anchorOf(this.def, ref); this.drag = { k: 'thing', ref, dx: a.x - w.x, dy: a.y - w.y, group }; }
      return;
    }
    const reach = e.pointerType === 'touch' ? 26 : 14, sel = this.ed.sel;
    if (sel) for (const h of this.handles(sel)) if (Math.hypot(h.x - p.x, h.y - p.y) < reach) { this.drag = { k: 'size', ref: sel, hx: h.hx, hy: h.hy, group }; return; }
    for (const s of this.sides()) if (Math.hypot(s.x - p.x, s.y - p.y) < reach + 6) { this.drag = { k: 'side', side: s.side, from: s.side === 'left' || s.side === 'right' ? p.x : p.y, n: 0, group }; return; }
    const under = thingsAt(this.def, w.x, w.y, e.pointerType === 'touch' ? 0.35 : 0.05);
    // Pressing the chosen thing keeps hold of it, even with something smaller on top.
    const ref = under.find((t) => sameRef(t, sel)) ?? under[0] ?? null;
    this.ed.select(ref);
    if (ref) { const a = anchorOf(this.def, ref); this.drag = { k: 'thing', ref, dx: a.x - w.x, dy: a.y - w.y, group }; } else this.drag = { k: 'pan', ...p };
  }
  private startPaint(ch: string, cell: CellPos, group: string, box: boolean) {
    if (box) { this.drag = { k: 'box', ch, from: cell, to: cell, moved: false }; return; }
    this.drag = { k: 'paint', ch, last: cell, group, moved: false }; this.put([cell], ch, group);
  }
  private put(cells: CellPos[], ch: string, group: string) { this.ed.change((d) => (ch === '.' ? erase(d, cells) : paint(d, cells, ch)), group); }
  private place(kind: ThingKind, x: number, y: number, group: string, block?: 'trolley' | 'crate'): Ref | null {
    let ref: Ref | null = null;
    this.ed.change((d) => { ref = addThing(d, kind, x, y, block); }, group);
    if (!ref) { this.ed.say(kind === 'dog' ? 'Four dogs are plenty.' : 'That is as many as fit in one level.'); return null; }
    this.ed.setTool({ t: 'move' }); this.ed.select(ref);
    return ref;
  }
  private move(e: PointerEvent) {
    const p = this.at(e); this.hover = p; this.keyed = false;
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, p);
    if (this.pinch && this.fingers.size === 2) {
      const [a, b] = [...this.fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      this.pan(x - this.pinch.x, y - this.pinch.y); this.zoom(this.pinch.d / Math.max(20, d), x, y); this.pinch = { d: Math.max(20, d), x, y }; return;
    }
    const g = this.drag; if (!g || (e.pointerType === 'touch' && !this.fingers.has(e.pointerId))) return;
    const w = this.world(p.x, p.y), cell: CellPos = [Math.floor(w.x), Math.floor(w.y)];
    switch (g.k) {
      case 'pan': this.pan(p.x - g.x, p.y - g.y); g.x = p.x; g.y = p.y; break;
      case 'paint': if (cell[0] !== g.last[0] || cell[1] !== g.last[1]) { this.put(lineCells(g.last, cell), g.ch, g.group); g.last = cell; g.moved = true; } break;
      case 'box': g.moved ||= cell[0] !== g.from[0] || cell[1] !== g.from[1]; g.to = cell; break;
      case 'thing': { const half = g.ref.kind === 'water' || g.ref.kind === 'wind' || g.ref.kind === 'door', a = anchorOf(this.def, g.ref); this.ed.change((d) => moveThing(d, g.ref, half ? a.x + snap(w.x + g.dx - a.x, 0.5) : snap(w.x + g.dx, 0.5), half ? a.y + snap(w.y + g.dy - a.y, 0.5) : w.y + g.dy), g.group); break; }
      case 'size': this.ed.change((d) => sizeThing(d, g.ref, g.hx, g.hy, w.x, w.y), g.group); break;
      case 'side': {
        const out = (g.side === 'left' || g.side === 'top' ? -1 : 1) * ((g.side === 'left' || g.side === 'right' ? p.x : p.y) - g.from), n = Math.round(out / this.view.scale);
        if (n !== g.n) { g.n = n; this.ed.resize(g.side, n, g.group); }
        break;
      }
      case 'region': {
        const x = snap(w.x, 0.5), y = snap(w.y, 0.5), b = { x: Math.min(x, g.x), y: Math.min(y, g.y), w: Math.abs(x - g.x), h: Math.abs(y - g.y) };
        if (!g.ref && (b.w < 1 || b.h < 0.5)) break;
        this.ed.change((d) => { g.ref ??= addThing(d, g.kind, g.x, g.y); if (g.ref) setBox(d, g.ref, b); }, g.group);
        if (g.ref) this.ed.select(g.ref);
      }
    }
  }
  private up(e: PointerEvent) {
    this.fingers.delete(e.pointerId);
    if (this.pinch) { if (!this.fingers.size) this.pinch = null; return; }
    const g = this.drag; this.drag = null; if (e.pointerType === 'touch') this.hover = null;
    if (!g || g.k === 'pan') return;
    if (g.k === 'box') this.put(rectCells(g.from, g.to), g.ch, '');
    if (g.k === 'region') { if (g.ref) this.ed.setTool({ t: 'move' }); else this.place(g.kind, g.x, g.y, g.group); }
    // Rubbing at a pool or a breeze takes it away, if there was nothing else there to rub out.
    if (g.k === 'paint' && g.ch === '.' && !g.moved && !this.ed.changedIn(g.group)) {
      const p = this.at(e), w = this.world(p.x, p.y), t = thingsAt(this.def, w.x, w.y).find((r) => r.kind === 'water' || r.kind === 'wind');
      if (t) this.ed.change((d) => removeThing(d, t), g.group);
    }
    this.ed.settle();
  }
  /** Drops whatever is being dragged and puts it back. */
  cancel(): boolean { const g = this.drag; this.drag = null; if (g && 'group' in g) this.ed.cancel(g.group); return !!g; }

  /* ---- keys ---- */
  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' && this.hover && !this.keyed) { this.space = true; e.preventDefault(); return; }
    if (/^(Arrow|Enter|Delete|Backspace)/.test(e.key)) this.keyed = true;
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, CellPos>)[e.key], { tool, sel } = this.ed, { w, h } = sizeOf(this.def);
    if (step) {
      e.preventDefault(); const [dx, dy] = step;
      if (tool.t === 'move' && sel) {
        const b = boxOf(this.def, sel), a = anchorOf(this.def, sel);
        this.ed.change((d) => (e.shiftKey && handlesOf(sel.kind).length ? sizeThing(d, sel, dx && 1, dy && 1, b.x + b.w + dx * 0.5, b.y + b.h + dy * (sel.kind === 'door' ? 1 : 0.5)) : moveThing(d, sel, a.x + dx * (sel.kind === 'door' ? 1 : 0.5), this.climb(sel, a.y, dy))), `keys-${sel.kind}-${sel.i}`);
        this.ed.tell(`${this.ed.nameOf(sel)} at ${anchorOf(this.def, sel).x}, ${anchorOf(this.def, sel).y}.`); return;
      }
      this.cursor = [Math.max(0, Math.min(w - 1, this.cursor[0] + dx)), Math.max(0, Math.min(h - 1, this.cursor[1] + dy))];
      if (e.shiftKey && tool.t !== 'move' && tool.t !== 'place') this.put([this.cursor], tool.t === 'erase' ? '.' : tool.ch, 'keys-paint');
      this.follow(); this.tellCursor(); return;
    }
    const [c, r] = this.cursor;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (tool.t === 'paint') this.put([[c, r]], tool.ch, ''); else if (tool.t === 'erase') this.put([[c, r]], '.', '');
      else if (tool.t === 'place') this.place(tool.kind, c + 0.5, r + 0.5, '', tool.block);
      else if (sel) this.ed.select(null); else { const list = thingsAt(this.def, c + 0.5, r + 0.5); this.ed.select(list[0] ?? null); if (!list.length) this.ed.tell('Nothing to pick here.'); }
      this.ed.settle(); if (!this.ed.sel) this.tellCursor();
    } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (sel && tool.t === 'move') this.ed.removeSelected(); else { this.put([[c, r]], '.', ''); this.ed.settle(); this.tellCursor(); } }
  }
  /** Up and down by a step, or for things that stand on floors, to the next floor in that direction. */
  private climb(ref: Ref, y: number, dy: number): number {
    if (!dy) return y;
    if (ref.kind === 'water' || ref.kind === 'wind') return y + dy * 0.5;
    if (ref.kind === 'hatch' || ref.kind === 'door') return y + dy;
    const c = Math.floor(anchorOf(this.def, ref).x), top = sizeOf(this.def).h;
    for (let r = y + dy; r >= 0 && r < top; r += dy) if (cellAt(this.def, c, r) === 0 && cellAt(this.def, c, r - 1) !== 0) return r;
    return y;
  }
  private tellCursor() {
    const [c, r] = this.cursor, on = thingsAt(this.def, c + 0.5, r + 0.5).map((t) => this.ed.nameOf(t)).join(', ');
    this.ed.tell(`${c}, ${r}: ${TILE_NAMES[charAt(this.def, c, r)] ?? 'empty'}${on ? `, ${on}` : ''}.`);
  }
  /** Keeps the keyboard square on screen. */
  private follow() {
    const p = this.screen(this.cursor[0] + 0.5, this.cursor[1] + 0.5), f = this.ed.freeSpace(), m = Math.min(this.view.scale, 60);
    const dx = p.x < f.x + m ? f.x + m - p.x : p.x > f.x + f.w - m ? f.x + f.w - m - p.x : 0, dy = p.y < f.y + m ? f.y + m - p.y : p.y > f.y + f.h - m ? f.y + f.h - m - p.y : 0;
    if (dx || dy) this.pan(dx, dy);
  }

  /* ---- drawing ---- */
  private handles(ref: Ref) { const b = boxOf(this.def, ref); return handlesOf(ref.kind).map(([hx, hy]) => ({ hx, hy, ...this.screen(b.x + (b.w * (hx + 1)) / 2, b.y + (b.h * (hy + 1)) / 2) })); }
  private sides(): { side: Side; x: number; y: number }[] {
    if (this.ed.tool.t !== 'move') return [];
    const { w, h } = sizeOf(this.def), f = this.ed.freeSpace(), at = (side: Side, x: number, y: number, ox: number, oy: number) => { const p = this.screen(x, y); return { side, x: p.x + ox * 20, y: p.y + oy * 20 }; };
    return [at('left', 0, h / 2, -1, 0), at('right', w, h / 2, 1, 0), at('top', w / 2, h, 0, -1), at('bottom', w / 2, 0, 0, 1)].filter((p) => p.x > f.x - 4 && p.x < f.x + f.w + 4 && p.y > f.y - 4 && p.y < f.y + f.h + 4);
  }
  draw() {
    const { el, g, ed } = this, W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), d = this.def, { w, h } = sizeOf(d);
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); this.resized(); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const S = (x: number, y: number) => this.screen(x, y);
    const quad = (x: number, y: number, bw: number, bh: number) => { g.beginPath(); for (const [px, py] of [[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]]) { const p = S(px, py); g.lineTo(p.x, p.y); } g.closePath(); };
    const line = (x0: number, y0: number, x1: number, y1: number) => { const a = S(x0, y0), b = S(x1, y1); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); };

    // Tiles the 3D picture has not caught up with yet.
    const was = ed.shown;
    if (was && was !== d && was.map.length === h && was.map[0].length === w) for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const ch = charAt(d, c, r); if (ch === charAt(was, c, r)) continue;
      const a = S(c, r + 1), b = S(c + 1, r);
      if (ch !== '.') drawTile(g, ch, a.x, a.y, b.x - a.x + 0.5, d.area, charAt(d, c, r + 1) !== '.'); else { g.fillStyle = 'rgb(255 255 255 / .7)'; g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); }
    }
    if (this.grid) {
      for (const [col, wide] of [['rgb(255 255 255 / .3)', 3], ['rgb(29 26 38 / .28)', 1]] as const) {
        g.strokeStyle = col; g.lineWidth = wide; g.beginPath();
        for (let c = 1; c < w; c++) line(c, 0, c, h); for (let r = 1; r < h; r++) line(0, r, w, r);
        g.stroke();
      }
    }
    // Everything outside the map is dimmed.
    g.fillStyle = 'rgb(29 26 38 / .45)'; g.beginPath(); g.rect(0, 0, W, H); for (const [x, y] of [[0, 0], [0, h], [w, h], [w, 0]]) { const p = S(x, y); (x || y ? g.lineTo : g.moveTo).call(g, p.x, p.y); } g.closePath(); g.fill('evenodd');
    g.lineWidth = 3; g.strokeStyle = '#fff'; quad(0, 0, w, h); g.stroke();

    if (this.path) this.drawPath(this.path, S);

    const over = this.hover && !this.drag && ed.tool.t === 'move' ? this.world(this.hover.x, this.hover.y) : null, hot = over ? thingsAt(d, over.x, over.y, 0.05)[0] ?? null : null;
    const labels: [string, number, number, boolean][] = [];
    for (const t of things(d)) {
      const region = t.kind === 'water' || t.kind === 'wind', on = sameRef(t, ed.sel), b = boxOf(d, t); if (!region && !on && !sameRef(t, hot)) continue;
      quad(b.x, b.y, b.w, b.h);
      if (region) { g.globalAlpha = on ? 0.2 : 0.1; g.fillStyle = TINT[t.kind]; g.fill(); g.globalAlpha = 1; }
      g.setLineDash([]); g.lineWidth = on ? 6 : 5; g.strokeStyle = INK; g.stroke(); g.lineWidth = on ? 3.5 : 2.5; g.strokeStyle = on ? GOLD : TINT[t.kind]; if (!on) g.setLineDash([9, 6]); g.stroke(); g.setLineDash([]);
      const p = S(b.x, b.y + b.h); labels.push([ed.describe(t), p.x, p.y, on]);
    }
    if (ed.sel && exists(d, ed.sel)) for (const p of this.handles(ed.sel)) { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.roundRect(p.x - 7, p.y - 7, 14, 14, 3); g.fill(); g.stroke(); }
    for (const s of this.sides()) this.drawSide(s);
    this.drawPointer(quad);
    const size = Math.max(12, parseFloat(getComputedStyle(el).fontSize)), used: number[][] = [], f = ed.freeSpace(); g.font = `700 ${size}px 'Rubik Variable', Arial, sans-serif`; g.textBaseline = 'middle';
    for (const [text, x, y, on] of labels) {
      const tw = g.measureText(text).width + size, th = size * 1.6, bx = Math.max(f.x, Math.min(f.x + f.w - tw, x)); let by = Math.max(f.y, y - th - 5);
      while (used.some(([ux, uy, uw]) => bx < ux + uw && ux < bx + tw && Math.abs(uy - by) < th)) by += th + 2;
      used.push([bx, by, tw]); g.fillStyle = on ? GOLD : INK; g.beginPath(); g.roundRect(bx, by, tw, th, 5); g.fill(); g.fillStyle = on ? INK : '#fff'; g.fillText(text, bx + size / 2, by + th / 2 + 1);
    }
  }
  private drawSide({ side, x, y }: { side: Side; x: number; y: number }) {
    const { g } = this, wide = side === 'left' || side === 'right', hot = this.hover && Math.hypot(this.hover.x - x, this.hover.y - y) < 20, k = side === 'left' || side === 'top' ? -1 : 1;
    g.save(); g.translate(x, y); if (!wide) g.rotate(Math.PI / 2);
    g.fillStyle = hot ? GOLD : '#fff'; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.roundRect(-9, -22, 18, 44, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-3 * k, -6); g.lineTo(4 * k, 0); g.lineTo(-3 * k, 6); g.stroke(); g.restore();
  }
  private drawPointer(quad: (x: number, y: number, w: number, h: number) => void) {
    const { g, ed, drag } = this, tool = ed.tool, outline = (col: string) => { g.lineWidth = 5; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = col; g.stroke(); };
    if (drag?.k === 'box') {
      const x = Math.min(drag.from[0], drag.to[0]), y = Math.min(drag.from[1], drag.to[1]), w = Math.abs(drag.from[0] - drag.to[0]) + 1, h = Math.abs(drag.from[1] - drag.to[1]) + 1;
      quad(x, y, w, h); g.fillStyle = drag.ch === '.' ? 'rgb(232 71 47 / .35)' : 'rgb(255 210 31 / .4)'; g.fill(); outline(drag.ch === '.' ? '#e8472f' : GOLD); return;
    }
    if ((this.keyed || this.el.matches(':focus-visible')) && document.activeElement === this.el && !(tool.t === 'move' && ed.sel)) { quad(this.cursor[0], this.cursor[1], 1, 1); outline('#3ee0ff'); }
    else if (this.hover && tool.t !== 'move' && drag?.k !== 'region') {
      const p = this.world(this.hover.x, this.hover.y), c = Math.floor(p.x), r = Math.floor(p.y);
      if (inside(this.def, c, r)) { quad(c, r, 1, 1); outline(tool.t === 'erase' || (drag?.k === 'paint' && drag.ch === '.') ? '#e8472f' : GOLD); }
    }
    this.el.style.cursor = drag?.k === 'pan' ? 'grabbing' : tool.t === 'move' ? 'grab' : 'crosshair';
  }
  private drawPath({ points, end }: Path, S: (x: number, y: number) => { x: number; y: number }) {
    const { g } = this; if (!points.length) return;
    const r = Math.max(2, this.view.scale * 0.055);
    for (const [col, extra] of [[INK, 1.5], [end === 'lost' ? '#ff8a70' : '#6fe08a', 0]] as const) { g.fillStyle = col; g.beginPath(); for (const [x, y] of points) { const p = S(x, y + 0.45); g.moveTo(p.x + r + extra, p.y); g.arc(p.x, p.y, r + extra, 0, 7); } g.fill(); }
    if (end === 'on') return;
    const [x, y] = points.at(-1)!, p = S(x, Math.max(0, y) + 0.45), k = 9; g.lineCap = 'round';
    for (const [col, wide] of [[INK, 9], [end === 'lost' ? '#ff6a50' : '#6fe08a', 5]] as const) { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); if (end === 'lost') { g.moveTo(p.x - k, p.y - k); g.lineTo(p.x + k, p.y + k); g.moveTo(p.x + k, p.y - k); g.lineTo(p.x - k, p.y + k); } else { g.moveTo(p.x - k, p.y); g.lineTo(p.x - 2, p.y + k - 2); g.lineTo(p.x + k + 2, p.y - k); } g.stroke(); }
    g.lineCap = 'butt';
  }
}
