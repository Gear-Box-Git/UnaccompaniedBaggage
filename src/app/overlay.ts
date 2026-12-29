import { itemIcons } from '../render/icons';
import { LOOK, topOf } from '../render/crowd';
import { parseCondition } from '../sim/script';
import { DWELL, inPlay, ladderFrom, slotsFree, traceThrow } from '../sim/sim';
import { T } from '../sim/tuning';
import { SUB, type Bag, type Dir, type SimState, type TipDef } from '../sim/types';
import type { Level } from '../sim/level';
import { h, svg } from './dom';
import type { Actor, Play } from './play';

interface Point { x: number; y: number }
interface Rect { l: number; r: number; t: number; b: number }
interface Area { top: number; bottom: number; w: number; em: number }
interface Callout { text: string; bag: number; x: number; y: number }
interface Live extends TipDef { on?: (s: SimState, L: Level) => boolean; off?: (s: SimState, L: Level) => boolean; doneAt: number; /** For a tip about whichever bag was packed: its condition, asked of one bag. */ each?: ((s: SimState, L: Level) => boolean)[] }
interface Box { el: HTMLElement; line: SVGElement; shade: SVGElement; dot: SVGElement; w: number; h: number; key: string; /** Where its middle is from the thing it points at, and where that is heading. */ at: Point | null; to: Point; /** When to look for a better place again. */ look: number }

/** Labels, rings and player badges that follow things in the picture. */
export class Overlay {
  readonly el = h('div.overlay', { 'aria-hidden': 'true' });
  private art = svg('svg') as SVGSVGElement; private rings = svg('g'); private lines = svg('g');
  private boxes: Box[] = []; private ringPool: { g: SVGElement; arc: SVGElement; face: SVGElement }[] = []; private badges = new Map<Actor, { el: HTMLElement; img: HTMLImageElement; carry: HTMLElement }>();
  private tips: Live[]; private last = 0; private floors: [number, number, number][] | null = null;
  /** A label the game itself wants to show, such as who is still open at the end. */
  extra: Callout | null = null;

  constructor(private readonly play: Play, tips: TipDef[] = play.level.def.tips ?? []) {
    this.tips = tips.map((t) => ({ ...t, on: t.when ? parseCondition(t.when) : undefined, off: t.until ? parseCondition(t.until) : undefined, doneAt: Infinity, each: [] }));
    this.art.append(this.lines, this.rings); this.el.append(this.art);
    const two = play.actors.length > 1;
    for (const a of play.actors) {
      const img = h('img', { alt: '' }), el = h('div.badge', { class: two ? `p${a.id + 1}` : 'solo' }, img, h('span', null, two ? String(a.id + 1) : '')); const carry = h('div.carry'); el.hidden = carry.hidden = true;
      this.badges.set(a, { el, img, carry }); this.el.append(el, carry);
    }
  }
  /** Whoever a tip is about. "packed" is the bag given something last who is still on his way, and who fits what the tip waits for. */
  private about(t: Live): number | null {
    const { state, level, session } = this.play, who = t.bag;
    if (who !== 'packed') return t.on && !t.on(state, level) ? null : who ? who - 1 : -1;
    const seen = new Set<number>();
    for (let i = session.log.length - 1; i >= 0; i--) {
      const { cmd } = session.log[i]; if (cmd.type !== 'pack' || seen.has(cmd.bag)) continue; seen.add(cmd.bag);
      const b = state.bags[cmd.bag]; if (!b.items.length || !inPlay(b)) continue;
      if (!t.when || (t.each![b.id] ??= parseCondition(t.when.replace(/^\s*any\b/, String(b.id + 1))))(state, level)) return b.id;
    }
    return null;
  }
  /** `area` is the part of the picture free of bars, in pixels. */
  update(area: Area) {
    const { play } = this, { state } = play, want: Callout[] = [];
    for (const t of this.tips) {
      if (state.tick < t.doneAt) t.doneAt = Infinity;
      if (t.off && t.doneAt === Infinity && t.off(state, play.level)) t.doneAt = state.tick;
      if (state.tick >= t.doneAt || play.flow === 'over' || play.goingBack || play.replaying) continue;
      const bag = this.about(t); if (bag !== null) want.push({ text: t.text, bag, x: t.x ?? 0, y: t.y ?? 0 });
    }
    if (this.extra) want.unshift(this.extra);
    let n = 0; const taken: Rect[] = [], now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    for (const c of want) {
      let edge: Rect | null = null, p = play.view.toScreen(c.x, c.y, 0.3);
      if (c.bag >= 0) { edge = this.outline(c.bag); if (!edge) continue; p = { x: (edge.l + edge.r) / 2, y: (edge.t + edge.b) / 2 }; }
      this.place(n++, c, p, edge, area, taken, now, dt);
    }
    for (let i = n; i < this.boxes.length; i++) this.show(this.boxes[i], false);
    this.drawRings(area.em); this.drawBadges();
  }
  private show(b: Box, on: boolean) { b.el.hidden = !on; for (const e of [b.line, b.shade, b.dot]) e.setAttribute('visibility', on ? 'visible' : 'hidden'); }
  private rect(x0: number, y0: number, x1: number, y1: number): Rect { const { view } = this.play, a = view.toScreen(x0, y1), b = view.toScreen(x1, y0); return { l: a.x, t: a.y, r: b.x, b: b.y }; }
  /** A bag on screen with whatever sticks out of him, or null if he cannot be seen. */
  private outline(id: number): Rect | null {
    const { view, state } = this.play, b = state.bags[id], w = view.crowd.where(id); if (!w) return null;
    const half = LOOK[b.kind].w / 2 + 0.06; return this.rect(w.x - half, w.y, w.x + half, w.y + topOf(b.kind) + (b.open ? 1 : b.items.length ? 0.75 : 0.25));
  }
  /** Where his things would reach if he were opened that way: roughly what the preview draws. */
  private reach(b: Bag, dir: Dir): Rect[] {
    const { level: L, state: S } = this.play, x = b.x / SUB, y = b.y / SUB, ahead = (near: number, far: number, lo: number, hi: number) => this.rect(Math.min(x + dir * near, x + dir * far), y + lo, Math.max(x + dir * near, x + dir * far), y + hi);
    return b.items.map((k) => {
      switch (k) {
        case 'ladder': { const s = b.phase === 'walk' ? ladderFrom(L, S, b.x, b.y, dir) : null; return !s || s.mode === 'flop' ? ahead(0.5, 4.5, 0, 1.4) : s.mode === 'bridge' ? this.rect(s.x0 / SUB, s.y / SUB - 0.2, s.x1 / SUB, s.y / SUB + 1.2) : this.rect(s.xf / SUB - 0.6, s.yb / SUB - 0.3, s.xf / SUB + 0.6, s.yt / SUB + 1.2); }
        case 'spring': { const { path } = traceThrow(L, S, b, dir), xs = path.map((p) => p[0] / SUB), ys = path.map((p) => p[1] / SUB); return this.rect(Math.min(...xs) - 0.4, Math.min(...ys), Math.max(...xs) + 0.4, Math.max(...ys) + 1); }
        case 'fan': return ahead(0, T.fanRange / SUB, -0.5, 3);
        case 'magnet': return ahead(0, T.magnetRange / SUB, 0, 1.5);
        case 'clock': { const r = T.clockRadius / SUB; return this.rect(x - r, y - 0.2, x + r, y + r); }
        case 'cactus': return this.rect(x - 1.5, y, x + 1.5, y + 1.3);
        case 'balloons': return this.rect(x - 0.7, y, x + 0.7, y + 5);
        case 'umbrella': return this.rect(x - 1.2, y - 3, x + 1.2, y + 2.2);
        case 'duck': return ahead(0, 3, -1.5, 1);
      }
    });
  }
  /** What a label had better not cover, each with how much that would hurt. */
  private keepClear(about: number): { q: Rect; cost: number; walks: boolean }[] {
    const { level: L, state: S, actors } = this.play, out: { q: Rect; cost: number; walks: boolean }[] = [], add = (q: Rect | null, cost: number, walks = false) => { if (q) out.push({ q, cost, walks }); };
    for (const b of S.bags) {
      add(this.outline(b.id), b.id === about ? 16 : 12, true);
      const l = b.ladder; if (b.open && l) add(l.mode === 'bridge' ? this.rect(l.x0 / SUB, l.y / SUB - 0.2, l.x1 / SUB, l.y / SUB + 1) : l.mode === 'climb' ? this.rect(l.xf / SUB - 0.5, l.yb / SUB, l.xf / SUB + 0.5, l.yt / SUB + 1) : null, 8);
      const aim = actors.find((a) => a.bag === b.id && a.aim)?.aim; if (aim) for (const q of this.reach(b, aim)) add(q, 14); else if (b.id === about && !b.open) for (const q of this.reach(b, b.dir)) add(q, 7);
    }
    for (const g of [L.def.gate, L.def.hatch]) add(this.rect(g.x - 0.9, g.y, g.x + 0.9, g.y + 2.2), 8);
    // Floors, one stretch at a time, with room for a bag on top: that is where everything happens.
    const at = (c: number, r: number) => c >= 0 && c < L.w && r >= 0 && r < L.h && L.cells[r * L.w + c] !== 0;
    this.floors ??= Array.from({ length: L.h }, (_, r) => r).flatMap((r) => { const runs: [number, number, number][] = []; for (let c = 0; c < L.w; c++) { if (!at(c, r) || at(c, r + 1)) continue; const s = c; while (c < L.w && at(c, r) && !at(c, r + 1)) c++; runs.push([s, r + 1, c]); } return runs; });
    for (const [x0, y, x1] of this.floors) add(this.rect(x0, y - 0.35, x1, y + 1.2), 6);
    return out;
  }
  private place(i: number, c: Callout, p: Point, edge: Rect | null, area: Area, taken: Rect[], now: number, dt: number) {
    let b = this.boxes[i];
    if (!b) {
      b = { el: h('div.callout'), shade: svg('line', { class: 'shade' }), line: svg('line'), dot: svg('circle', { r: 0 }), w: 0, h: 0, key: '', at: null, to: { x: 0, y: 0 }, look: 0 };
      this.el.append(b.el); this.lines.append(b.shade, b.line, b.dot); this.boxes.push(b);
    }
    this.show(b, true); const { em } = area, key = `${c.text}|${c.bag}|${area.w}|${area.bottom | 0}`;
    if (b.key !== key) { b.key = key; b.el.textContent = c.text; b.w = 0; b.at = null; b.look = 0; }
    // Words on two lines leave a gap at the end, so the label is drawn in to fit them.
    if (!b.w) { b.el.style.width = ''; const r = document.createRange(), pad = parseFloat(getComputedStyle(b.el).paddingLeft); r.selectNodeContents(b.el); b.el.style.width = `${Math.ceil(r.getBoundingClientRect().width + pad * 2) + 1}px`; b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; }
    if (now >= b.look) { b.look = now + 250; this.settle(b, c, p, edge, area, taken); }
    // Moving to a better place is a glide, not a jump.
    const k = b.at && !this.play.view.opts.calm ? 1 - Math.exp(-dt * 9) : 1; b.at ??= { ...b.to }; b.at.x += (b.to.x - b.at.x) * k; b.at.y += (b.to.y - b.at.y) * k;
    const q = this.box(b, p, b.at, area), x = (q.l + q.r) / 2; taken.push(q);
    b.el.style.transform = `translate(${q.l}px,${q.t}px)`;
    const from = { x: Math.max(q.l + em, Math.min(q.r - em, p.x)), y: p.y < q.t ? q.t + 2 : p.y > q.b ? q.b - 2 : (q.t + q.b) / 2 }; if (p.y >= q.t && p.y <= q.b) from.x = p.x < x ? q.l + 2 : q.r - 2;
    // The line stops where he begins, so that it never crosses his face.
    const end = edge ? this.meet(from, p, edge, em * 0.45) : p, near = !!edge && Math.hypot(end.x - from.x, end.y - from.y) < em * 0.5;
    for (const l of [b.shade, b.line]) { for (const [n, v] of Object.entries({ x1: end.x, y1: end.y, x2: from.x, y2: from.y })) l.setAttribute(n, v.toFixed(1)); if (near) l.setAttribute('visibility', 'hidden'); }
    b.dot.setAttribute('cx', end.x.toFixed(1)); b.dot.setAttribute('cy', end.y.toFixed(1)); b.dot.setAttribute('r', (em * 0.4).toFixed(1)); if (near) b.dot.setAttribute('visibility', 'hidden');
  }
  /** Where a line from outside to his middle comes up against him. */
  private meet(from: Point, to: Point, q: Rect, gap: number): Point {
    const dx = from.x - to.x, dy = from.y - to.y, k = Math.min(dx ? ((dx > 0 ? q.r - to.x : to.x - q.l) + gap) / Math.abs(dx) : Infinity, dy ? ((dy > 0 ? q.b - to.y : to.y - q.t) + gap) / Math.abs(dy) : Infinity, 1);
    return { x: to.x + dx * k, y: to.y + dy * k };
  }
  /** A label's place, kept inside the free part of the picture. */
  private box(b: Box, p: Point, d: Point, area: Area): Rect {
    const l = Math.max(area.em, Math.min(area.w - area.em - b.w, p.x + d.x - b.w / 2)), t = Math.max(area.top + area.em * 0.5, Math.min(area.bottom - b.h - area.em * 0.3, p.y + d.y - b.h / 2));
    return { l, t, r: l + b.w, b: t + b.h };
  }
  /** Looks for the quietest place near what the label points at. Once put, it stays unless something much better turns up. */
  private settle(b: Box, c: Callout, p: Point, edge: Rect | null, area: Area, taken: Rect[]) {
    const { em } = area, { view, state } = this.play, clear = this.keepClear(c.bag), step = c.bag >= 0 && !state.bags[c.bag].open ? state.bags[c.bag].dir * view.scale * 1.5 : 0, up = edge ? p.y - edge.t : em, down = edge ? edge.b - p.y : em, side = edge ? (edge.r - edge.l) / 2 : em;
    const cost = (d: Point) => {
      let sum = 0;
      // He walks on, so where the label will be in a moment counts as well.
      for (const [ahead, much] of step ? [[0, 1], [step, 0.5]] : [[0, 1]]) {
        const q = this.box(b, { x: p.x + ahead, y: p.y }, d, area), end = { x: Math.max(q.l, Math.min(q.r, p.x)), y: q.t > p.y ? q.t : q.b };
        for (const o of clear) { const w = Math.min(q.r, o.q.r) - Math.max(q.l, o.q.l), v = Math.min(q.b, o.q.b) - Math.max(q.t, o.q.t); if (w > -em * 0.3 && v > -em * 0.3) sum += (ahead && o.walks ? 0 : much) * o.cost * (0.5 + 0.5 * Math.min(1, w / b.w + 0.2) * Math.min(1, v / b.h + 0.2)); else if (o.walks && !ahead && edge && this.crosses(end, p, o.q) && o.q.l !== edge.l) sum += 5; }
        if (!ahead) { for (const o of taken) if (q.l < o.r + em * 0.4 && q.r > o.l - em * 0.4 && q.t < o.b + em * 0.4 && q.b > o.t - em * 0.4) sum += 60; sum += Math.hypot(Math.max(0, q.l - p.x, p.x - q.r), Math.max(0, q.t - p.y, p.y - q.b)) / em * 0.22; }
      }
      return sum;
    };
    const hw = b.w / 2, hh = b.h / 2, ways: Point[] = [];
    for (const gap of [2.2, 4, 6.5, 9.5, 13, 17]) for (const dx of [0, hw * 0.6, -hw * 0.6, hw + em, -hw - em]) ways.push({ x: dx, y: -(up + gap * em + hh) }, { x: dx, y: down + gap * em + hh });
    for (const gap of [2.2, 5, 9]) for (const s of [1, -1]) for (const y of [0, -hh * 2, hh * 2]) ways.push({ x: s * (side + gap * em + hw), y });
    let best = ways[0], least = Infinity; for (const d of ways) { const v = cost(d); if (v < least) { least = v; best = d; } }
    if (!b.at || cost(b.to) > least + 4) b.to = best;
  }
  private crosses(a: Point, b: Point, q: Rect): boolean { for (let i = 1; i < 8; i++) { const x = a.x + ((b.x - a.x) * i) / 8, y = a.y + ((b.y - a.y) * i) / 8; if (x > q.l && x < q.r && y > q.t && y < q.b) return true; } return false; }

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
      // An item held over him: anyone can have it, wherever he stands.
      const over = a.held && a.at && a.bag >= 0 && play.flow !== 'over' ? this.outline(a.bag) : null; o.carry.hidden = !over;
      if (over) { const b = play.state.bags[a.bag], full = slotsFree(b) < 1, text = !full ? "He'll carry it" : b.kind === 'trunk' ? 'His two spaces are full' : 'He already has something'; if (o.carry.textContent !== text) o.carry.textContent = text; o.carry.classList.toggle('full', full); o.carry.style.transform = `translate(${(over.l + over.r) / 2}px,${Math.min(over.t, a.at!.y - 40)}px) translate(-50%,-100%)`; }
      o.el.hidden = !w; if (!w) continue;
      const p = play.view.toScreen(w.x, w.y + topOf(play.state.bags[a.bag].kind) + (play.state.bags[a.bag].items.length ? 0.95 : 0.4)), side = seen.has(a.bag) ? 1 : 0; seen.set(a.bag, 1);
      o.el.style.transform = `translate(${p.x + side * 34}px,${p.y}px) translate(-50%,-100%)`;
      const src = a.held && !a.at ? itemIcons()[a.held] : ''; o.img.hidden = !src; if (src && o.img.getAttribute('src') !== src) o.img.src = src;
    }
  }
}
