import type { ItemKind } from '../sim/types';
import { emit } from './bus';
import type { Play } from './play';

type Grip = { x: number; y: number; px: number; py: number } & ({ kind: 'bag'; bag: number; touch: boolean } | { kind: 'pan' } | { kind: 'item'; moved: boolean; putBack: boolean });
const FLICK = 16, CLICK = 14;

/** Mouse, pen and touch in a level: drag from the shelf, flick, tap, pan, pinch and wheel. Every finger is its own gesture. */
export class Pointer {
  private grips = new Map<number, Grip>(); private off = new AbortController();
  constructor(private readonly play: Play, private readonly say: () => void) {
    const o = { signal: this.off.signal }, w = window;
    w.addEventListener('pointerdown', (e) => this.down(e), o); w.addEventListener('pointermove', (e) => this.move(e), o); w.addEventListener('pointerup', (e) => this.up(e), o);
    w.addEventListener('pointercancel', (e) => this.lose(e.pointerId), o); w.addEventListener('blur', () => { for (const id of [...this.grips.keys()]) this.lose(id); }, o);
    w.addEventListener('wheel', (e) => { if (e.target !== play.view.canvas) return; e.preventDefault(); const p = this.at(e); play.view.zoom(Math.exp(Math.sign(e.deltaY) * 0.14), p.x, p.y); }, { ...o, passive: false });
    w.addEventListener('contextmenu', (e) => { if (e.target === play.view.canvas || this.me.held) { e.preventDefault(); this.putBack(); } }, o);
  }
  free() { this.off.abort(); this.play.view.canvas.style.cursor = ''; }
  private get me() { return this.play.actors[0]; }
  private at(e: { clientX: number; clientY: number }) { const r = this.play.view.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  putBack() { if (this.me.held) { this.me.held = null; this.me.aim = 0; emit('ui', 'drop'); } }

  /** Pressing a shelf slot: hold on to drag, or let go at once and click a bag. */
  shelf(e: PointerEvent, k: ItemKind) {
    if (e.button !== 0 || [...this.grips.values()].some((g) => g.kind === 'item')) return;
    e.preventDefault();
    const a = this.me, p = this.at(e), same = a.held === k;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    if (this.play.spare(k, a) < 1 || this.play.replaying || this.play.flow === 'over') { emit('ui', 'deny'); return; }
    a.held = k; a.at = p; if (!same) emit('ui', 'grab');
    this.grips.set(e.pointerId, { kind: 'item', ...p, px: p.x, py: p.y, moved: false, putBack: same });
  }
  private bagFor(p: { x: number; y: number }, touch: boolean) { return this.play.view.pick(this.play.state, p.x, p.y, touch ? 56 : 44, (q) => q.items.length === 0); }
  private drop(p: { x: number; y: number }, touch: boolean) {
    const a = this.me, b = this.bagFor(p, touch);
    if (b && a.held) this.play.pack(b.id, a.held); else emit('ui', 'drop');
    a.held = null; a.aim = 0;
  }

  private down(e: PointerEvent) {
    const { play } = this;
    if (e.target !== play.view.canvas || play.flow === 'over' || e.button > 0) return;
    const p = this.at(e), a = this.me, touch = e.pointerType === 'touch';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    a.at = p;
    if (a.held && ![...this.grips.values()].some((g) => g.kind === 'item')) { this.drop(p, touch); return; }
    const b = play.replaying ? null : play.view.pick(play.state, p.x, p.y, touch ? 40 : 26, (q) => q.items.length > 0);
    if (b) { a.bag = b.id; this.grips.set(e.pointerId, { kind: 'bag', bag: b.id, touch, ...p, px: p.x, py: p.y }); } else this.grips.set(e.pointerId, { kind: 'pan', ...p, px: p.x, py: p.y });
    try { play.view.canvas.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
  }
  private move(e: PointerEvent) {
    const { play } = this, { view } = play, p = this.at(e), a = this.me, g = this.grips.get(e.pointerId), touch = e.pointerType === 'touch';
    if (!g) {
      if (touch || e.target !== view.canvas && !a.held) return;
      a.at = p;
      if (a.held) this.hover(p, touch);
      else if (play.flow !== 'over' && !this.grips.size) { const b = play.replaying ? null : view.pick(play.state, p.x, p.y, 16, (q) => q.items.length > 0); a.bag = b ? b.id : -1; a.aim = 0; view.canvas.style.cursor = b ? 'grab' : view.zoomed ? 'move' : ''; }
      return;
    }
    if (g.kind === 'item') { a.at = p; if (Math.hypot(p.x - g.x, p.y - g.y) > CLICK) g.moved = true; this.hover(p, touch); } else if (g.kind === 'bag') { const dx = p.x - g.x; a.bag = g.bag; a.aim = Math.abs(dx) >= FLICK ? (dx > 0 ? 1 : -1) : 0; } else {
      const other = [...this.grips.values()].find((q) => q !== g && q.kind === 'pan');
      if (other) { const was = Math.hypot(g.px - other.px, g.py - other.py), is = Math.hypot(p.x - other.px, p.y - other.py); if (was > 10 && is > 10) view.zoom(was / is, (p.x + other.px) / 2, (p.y + other.py) / 2); view.pan((p.x - g.px) / 2, (p.y - g.py) / 2); } else view.pan(p.x - g.px, p.y - g.py);
    }
    g.px = p.x; g.py = p.y;
  }
  /** Anyone can be given anything, so carrying an item over a bag promises nothing yet. What it would do shows when he is flicked. */
  private hover(p: { x: number; y: number }, touch: boolean) { const a = this.me, b = this.bagFor(p, touch); a.bag = b ? b.id : -1; a.aim = 0; }
  private up(e: PointerEvent) {
    const g = this.grips.get(e.pointerId), p = this.at(e), a = this.me, { play } = this; if (!g) return;
    this.grips.delete(e.pointerId);
    if (g.kind === 'item') { if (g.moved) this.drop(p, e.pointerType === 'touch'); else if (g.putBack) this.putBack(); else this.say(); return; }
    if (g.kind === 'pan') return;
    a.aim = 0; const dx = p.x - g.x;
    if (Math.abs(dx) >= FLICK) play.flick(g.bag, dx > 0 ? 1 : -1); else if (Math.abs(p.y - g.y) < 30) play.tap(g.bag);
    if (g.touch) a.bag = -1;
  }
  private lose(id: number) { const g = this.grips.get(id); if (!g) return; this.grips.delete(id); this.me.aim = 0; if (g.kind === 'item') this.putBack(); }
}
