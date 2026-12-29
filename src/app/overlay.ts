import { itemIcons } from '../render/icons';
import { topOf } from '../render/crowd';
import { parseCondition } from '../sim/script';
import { DWELL } from '../sim/sim';
import { T } from '../sim/tuning';
import type { SimState, TipDef } from '../sim/types';
import type { Level } from '../sim/level';
import { h, svg } from './dom';
import type { Actor, Play } from './play';

interface Callout { text: string; bag: number; x: number; y: number }
interface Live extends TipDef { on?: (s: SimState, L: Level) => boolean; off?: (s: SimState, L: Level) => boolean; doneAt: number }
interface Box { el: HTMLElement; line: SVGElement; shade: SVGElement; dot: SVGElement; w: number; h: number; text: string; /** Where the label sits from its point: chosen once when it appears, so that it never hops about. */ dy: number }

/** Labels, rings and player badges that follow things in the picture. */
export class Overlay {
  readonly el = h('div.overlay', { 'aria-hidden': 'true' });
  private art = svg('svg') as SVGSVGElement; private rings = svg('g'); private lines = svg('g');
  private boxes: Box[] = []; private ringPool: { g: SVGElement; arc: SVGElement; face: SVGElement }[] = []; private badges = new Map<Actor, { el: HTMLElement; img: HTMLImageElement }>();
  private tips: Live[];
  /** A label the game itself wants to show, such as who is still open at the end. */
  extra: Callout | null = null;

  constructor(private readonly play: Play, tips: TipDef[] = play.level.def.tips ?? []) {
    this.tips = tips.map((t) => ({ ...t, on: t.when ? parseCondition(t.when) : undefined, off: t.until ? parseCondition(t.until) : undefined, doneAt: Infinity }));
    this.art.append(this.lines, this.rings); this.el.append(this.art);
    const two = play.actors.length > 1;
    for (const a of play.actors) {
      const img = h('img', { alt: '' }), el = h('div.badge', { class: two ? `p${a.id + 1}` : 'solo' }, img, h('span', null, two ? String(a.id + 1) : '')); el.hidden = true;
      this.badges.set(a, { el, img }); this.el.append(el);
    }
  }
  /** `area` is the part of the picture free of bars, in pixels. */
  update(area: { top: number; bottom: number; w: number; em: number }) {
    const { play } = this, { view, state } = play, want: Callout[] = [];
    for (const t of this.tips) {
      if (state.tick < t.doneAt) t.doneAt = Infinity;
      if (t.off && t.doneAt === Infinity && t.off(state, play.level)) t.doneAt = state.tick;
      if (state.tick >= t.doneAt || play.flow === 'over' || play.goingBack || play.replaying || (t.on && !t.on(state, play.level))) continue;
      want.push({ text: t.text, bag: t.bag ? t.bag - 1 : -1, x: t.x ?? 0, y: t.y ?? 0 });
    }
    if (this.extra) want.unshift(this.extra);
    let n = 0; const taken: { l: number; r: number; t: number; b: number }[] = [];
    for (const c of want) {
      let x = c.x, y = c.y;
      if (c.bag >= 0) { const w = view.crowd.where(c.bag); if (!w) continue; x = w.x; y = w.y + topOf(state.bags[c.bag].kind) * 0.36; }
      this.place(n++, c.text, view.toScreen(x, y, 0.3), area, taken);
    }
    for (let i = n; i < this.boxes.length; i++) this.show(this.boxes[i], false);
    this.drawRings(area.em); this.drawBadges();
  }
  private show(b: Box, on: boolean) { b.el.hidden = !on; for (const e of [b.line, b.shade, b.dot]) e.setAttribute('visibility', on ? 'visible' : 'hidden'); }
  private place(i: number, text: string, p: { x: number; y: number }, area: { top: number; bottom: number; w: number; em: number }, taken: { l: number; r: number; t: number; b: number }[]) {
    let b = this.boxes[i];
    if (!b) {
      b = { el: h('div.callout'), shade: svg('line', { class: 'shade' }), line: svg('line'), dot: svg('circle', { r: 0 }), w: 0, h: 0, text: '', dy: 0 };
      this.el.append(b.el); this.lines.append(b.shade, b.line, b.dot); this.boxes.push(b);
    }
    this.show(b, true);
    if (b.text !== text) { b.text = text; b.el.textContent = text; b.w = 0; b.dy = 0; }
    if (!b.w) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; }
    const { em } = area, gap = em * 5, x = Math.max(em + b.w / 2, Math.min(area.w - em - b.w / 2, p.x + (p.x > area.w / 2 ? -1 : 1) * em * 2.5));
    // Below the thing it points at if there is room, otherwise above, and off the bags where it can be.
    if (!b.dy || p.y + b.dy + b.h > area.bottom || p.y + b.dy < area.top) b.dy = this.quiet(p.y, x, b.w, b.h, [gap, -gap * 1.3 - b.h, gap * 2, -gap * 2.2 - b.h, -gap * 0.35 - b.h, gap * 3], area);
    let top = p.y + b.dy; const up = b.dy < 0;
    for (let k = 0; k < 4; k++) {
      const hit = taken.find((q) => x - b.w / 2 < q.r && x + b.w / 2 > q.l && top < q.b && top + b.h > q.t);
      if (!hit) break;
      top = up ? hit.t - b.h - em * 0.5 : hit.b + em * 0.5;
    }
    top = Math.max(area.top + em * 0.5, Math.min(area.bottom - b.h, top));
    taken.push({ l: x - b.w / 2, r: x + b.w / 2, t: top, b: top + b.h });
    b.el.style.transform = `translate(${x - b.w / 2}px,${top}px)`;
    const ex = Math.max(x - b.w / 2 + em, Math.min(x + b.w / 2 - em, p.x)), ey = top > p.y ? top + 2 : top + b.h - 2;
    for (const l of [b.shade, b.line]) for (const [k, v] of Object.entries({ x1: p.x, y1: p.y, x2: ex, y2: ey })) l.setAttribute(k, v.toFixed(1));
    b.dot.setAttribute('cx', p.x.toFixed(1)); b.dot.setAttribute('cy', p.y.toFixed(1)); b.dot.setAttribute('r', (em * 0.5).toFixed(1));
  }

  /** The offset, in order of liking, that covers the fewest bags and stays inside the picture. */
  private quiet(y: number, x: number, w: number, h: number, choices: number[], area: { top: number; bottom: number }): number {
    const { view, state } = this.play, unit = view.scale, bags = state.bags.flatMap((q) => { const at = view.crowd.where(q.id); return at ? [view.toScreen(at.x, at.y + 0.5)] : []; });
    const cost = (d: number) => (y + d < area.top || y + d + h > area.bottom ? 50 : 0) + bags.filter((q) => Math.abs(q.x - x) < w / 2 + unit * 0.6 && Math.abs(q.y - (y + d + h / 2)) < h / 2 + unit * 0.7).length;
    return choices.reduce((best, d) => (cost(d) < cost(best) ? d : best));
  }

  /** Countdown rings: how long a frozen bag stays frozen, how long a duck waits. */
  private drawRings(em: number) {
    const { state, view } = this.play; let n = 0;
    for (const b of state.bags) {
      const waiting = b.phase === 'float' && b.open && b.timer > 0 && b.timer < DWELL, left = b.frozen > 0 ? b.frozen / T.clockTicks : waiting ? b.timer / DWELL : 0;
      if (left <= 0) continue;
      const w = view.crowd.where(b.id); if (!w) continue;
      const p = view.toScreen(w.x, w.y + topOf(b.kind) + 0.62), r = em * 0.85, len = 2 * Math.PI * r;
      let o = this.ringPool[n];
      if (!o) { o = { g: svg('g'), face: svg('circle', { class: 'face' }), arc: svg('circle', { class: 'arc' }) }; o.g.append(o.face, o.arc); this.rings.append(o.g); this.ringPool.push(o); }
      n++;
      o.g.setAttribute('visibility', 'visible'); o.g.setAttribute('class', b.frozen > 0 ? 'ring cold' : 'ring wait'); o.g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(-90)`);
      o.face.setAttribute('r', String(r * 1.35)); o.arc.setAttribute('r', String(r)); o.arc.setAttribute('stroke-width', String(em * 0.42)); o.arc.setAttribute('stroke-dasharray', `${len * Math.min(1, left)} ${len}`);
    }
    for (let i = n; i < this.ringPool.length; i++) this.ringPool[i].g.setAttribute('visibility', 'hidden');
  }

  /** A badge over the bag each player has chosen; shape and number as well as colour tell them apart. */
  private drawBadges() {
    const { play } = this, two = play.actors.length > 1, seen = new Map<number, number>();
    for (const [a, o] of this.badges) {
      const w = a.bag >= 0 && (two || !a.at) && play.flow !== 'over' ? play.view.crowd.where(a.bag) : null;
      o.el.hidden = !w; if (!w) continue;
      const p = play.view.toScreen(w.x, w.y + topOf(play.state.bags[a.bag].kind) + (play.state.bags[a.bag].items.length ? 0.95 : 0.4)), side = seen.has(a.bag) ? 1 : 0; seen.set(a.bag, 1);
      o.el.style.transform = `translate(${p.x + side * 34}px,${p.y}px) translate(-50%,-100%)`;
      const src = a.held && !a.at ? itemIcons()[a.held] : ''; o.img.hidden = !src; if (src && o.img.getAttribute('src') !== src) o.img.src = src;
    }
  }
}
