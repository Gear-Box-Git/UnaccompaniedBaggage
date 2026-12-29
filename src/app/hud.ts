import type { ItemKind } from '../sim/types';
import { itemIcons, itemName } from '../render/icons';
import { emit } from './bus';
import { clock, h } from './dom';
import type { Actor, Play } from './play';

const SVG = (d: string) => { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return s; };
export const ICONS = {
  play: '<path d="M7 4.5v15l13-7.5z"/>', pause: '<path d="M6 4h4.5v16H6zM13.500 4H18v16h-4.500z"/>', rewind: '<path d="M12 5v14L2.500 12zM21.500 5v14L12 12z"/>', fast: '<path d="M12 5v14l9.500-7zM2.500 5v14L12 12z"/>',
  undo: '<path d="M9 4 3 9.500 9 15v-3.500h5a3.500 3.500 0 0 1 0 7H8V21h6a6 6 0 0 0 0-12H9z"/>', hint: '<path d="M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2zM8.500 18.500h7V20h-7zM10 21h4v1.300h-4z"/>', menu: '<path d="M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z"/>', restart: '<path d="M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5v4l6-5.500L12 0z"/>', plane: '<path d="M2 14l9-3V4.500a1.500 1.500 0 0 1 3 0V11l8 3v2.500l-8-2V19l2.500 1.500V22L12.500 21 9 22v-1.500L11 19v-4.500l-9 2z"/>',
};
export const icon = (k: keyof typeof ICONS) => SVG(ICONS[k]);

/** Everything drawn over the picture while playing. */
export class Hud {
  readonly el: HTMLElement;
  private home = h('b'); private need = h('span'); private time = h('b.num'); private clockEl: HTMLElement; private slots = new Map<ItemKind, { el: HTMLButtonElement; n: HTMLElement }>();
  private pauseBtn: HTMLButtonElement; private fastBtn: HTMLButtonElement; private rewBtn: HTMLButtonElement; private finishBtn: HTMLButtonElement; private banner = h('div.banner', { role: 'status', 'aria-live': 'polite' }); private toast = h('div.toast', { role: 'status' }); private toastUntil = 0; private toastBag = -1;
  private hand = h('img.hand', { alt: '' }); private last = '';
  onMenu: () => void = () => {}; onHint: () => void = () => {};

  constructor(readonly play: Play, readonly layer: HTMLElement) {
    const pics = itemIcons(), a = play.actors[0];
    const shelf = h('div.shelf', { role: 'toolbar', 'aria-label': 'Shelf' });
    play.shelf.forEach((k, i) => {
      const n = h('span.count');
      const el = h('button.slot', { type: 'button', 'data-item': k, 'aria-label': itemName(k), title: `${itemName(k)} (${i + 1})` }, h('img', { src: pics[k], alt: '', draggable: 'false' }), h('span.label', null, itemName(k), ' ', n), h('kbd', null, String(i + 1)));
      el.onpointerdown = (e) => { e.preventDefault(); if (this.play.state.shelf[k] > 0) { a.held = k; a.at = this.local(e); emit('ui', 'grab'); this.dragFrom = { x: e.clientX, y: e.clientY }; } else emit('ui', 'deny'); };
      this.slots.set(k, { el, n }); shelf.append(el);
    });
    const btn = (ic: keyof typeof ICONS, name: string, cls = '') => h('button.tc', { type: 'button', 'aria-label': name, title: name, class: cls }, icon(ic));
    this.rewBtn = btn('rewind', 'Hold to rewind', 'rew'); this.pauseBtn = btn('play', 'Pause or play', 'main'); this.fastBtn = btn('fast', 'Fast-forward');
    const undo = btn('undo', 'Undo last order'), hint = btn('hint', 'Hint'), menu = btn('menu', 'Menu');
    this.rewBtn.onpointerdown = (e) => { e.preventDefault(); this.rewBtn.setPointerCapture(e.pointerId); play.holdRewind(true); };
    this.rewBtn.onpointerup = this.rewBtn.onpointercancel = this.rewBtn.onlostpointercapture = () => play.holdRewind(false);
    this.pauseBtn.onclick = () => play.togglePause(); this.fastBtn.onclick = () => { play.fast = !play.fast; if (play.flow === 'pause' || play.flow === 'ready') play.togglePause(); };
    undo.onclick = () => play.undo(); hint.onclick = () => this.onHint(); menu.onclick = () => this.onMenu();
    this.finishBtn = h('button.big.gold', { type: 'button' }, icon('plane'), 'Close the gate'); this.finishBtn.onclick = () => play.finish();
    this.clockEl = h('div.pill.clock', null, 'Flight leaves in ', this.time);
    this.el = h('div.hud', null,
      h('div.top', null, h('div.pill.home', null, h('span', null, play.level.def.area === 'hold' ? 'Strapped in' : 'Home'), this.home, this.need), shelf, this.clockEl),
      this.banner, this.toast, h('div.bottom', null, h('div.left', null, menu, hint), h('div.mid', null, this.finishBtn), h('div.right', null, undo, this.rewBtn, this.pauseBtn, this.fastBtn)), this.hand);
    play.onDeny = (why, bag) => this.say(why, bag);
    layer.append(this.el);
    this.pointer();
  }
  dragFrom: { x: number; y: number } | null = null;
  private local(e: { clientX: number; clientY: number }) { const r = this.play.view.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  say(text: string, bag = -1) { this.toast.textContent = text; this.toastUntil = performance.now() + 1900; this.toastBag = bag; }

  /** Mouse and touch: drag from the shelf, flick, tap, pan, zoom. */
  private pointer() {
    const { play } = this, { view } = play, c = view.canvas, a = play.actors[0];
    let grip: { bag: number; x: number; y: number; t: number; pan: boolean; id: number } | null = null;
    const FLICK = 16;
    const down = (e: PointerEvent) => {
      if (e.target !== c || grip) return;
      const p = this.local(e); a.at = p;
      if (play.flow === 'over') return;
      if (a.held) { this.drop(a, p); return; }
      const b = view.pick(play.state, p.x, p.y, e.pointerType === 'touch' ? 40 : 26, (q) => q.items.length > 0);
      grip = { bag: b ? b.id : -1, x: p.x, y: p.y, t: performance.now(), pan: !b, id: e.pointerId };
      if (b) a.bag = b.id;
      c.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = this.local(e), old = a.at; a.at = p;
      if (a.held) { const b = view.pick(play.state, p.x, p.y, 44, (q) => q.items.length === 0); a.bag = b ? b.id : -1; a.aim = b ? b.dir : 0; return; }
      if (!grip) { if (e.target === c && play.flow !== 'over') { const b = view.pick(play.state, p.x, p.y, 16, (q) => q.items.length > 0); a.bag = b ? b.id : -1; a.aim = 0; c.style.cursor = b ? 'grab' : view.zoomed ? 'move' : ''; } return; }
      if (e.pointerId !== grip.id) return;
      if (grip.pan) { if (old) view.pan(p.x - old.x, p.y - old.y); return; }
      a.bag = grip.bag; const dx = p.x - grip.x; a.aim = Math.abs(dx) >= FLICK ? (dx > 0 ? 1 : -1) : 0;
    };
    const up = (e: PointerEvent) => {
      const p = this.local(e); a.at = p;
      if (a.held && this.dragFrom) {
        // A click on the shelf picks up; a drag drops where it ends.
        const far = Math.hypot(e.clientX - this.dragFrom.x, e.clientY - this.dragFrom.y) > 14; this.dragFrom = null;
        if (far) this.drop(a, p);
        return;
      }
      if (!grip || e.pointerId !== grip.id) return;
      const g = grip; grip = null; a.aim = 0;
      if (g.pan) return;
      const dx = p.x - g.x;
      if (Math.abs(dx) >= FLICK) play.flick(g.bag, dx > 0 ? 1 : -1); else if (Math.abs(p.y - g.y) < 30) play.tap(g.bag);
    };
    const cancel = () => { grip = null; a.aim = 0; a.held = null; this.dragFrom = null; };
    const wheel = (e: WheelEvent) => { if (e.target !== c) return; e.preventDefault(); const p = this.local(e); view.zoom(Math.exp(Math.sign(e.deltaY) * 0.14), p.x, p.y); };
    window.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('wheel', wheel, { passive: false });
    this.free = () => { window.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('wheel', wheel); this.el.remove(); };
  }
  free: () => void = () => {};
  private drop(a: Actor, p: { x: number; y: number }) {
    const { play } = this, b = play.view.pick(play.state, p.x, p.y, 44, (q) => q.items.length === 0);
    if (b && a.held) play.pack(b.id, a.held); else emit('ui', 'drop');
    a.held = null; a.aim = 0;
  }

  update(now: number) {
    const { play } = this, s = play.session, { bags } = s.state, left = s.left, a = play.actors[0];
    const key = [s.home, Math.ceil(left), play.flow, play.fast, play.rewinding, play.canFinish, play.hopeless, a.held, ...play.shelf.map((k) => s.state.shelf[k])].join();
    if (key !== this.last) {
      this.last = key;
      this.home.textContent = `${s.home} of ${bags.length}`; this.need.textContent = s.gold ? 'all of them' : s.passed ? 'enough to fly' : `need ${play.level.def.need}`;
      this.time.textContent = clock(left); this.clockEl.classList.toggle('hurry', left <= 10 && play.flow !== 'ready' && !s.state.over);
      this.slots.forEach((v, k) => { const n = s.state.shelf[k] - (a.held === k ? 1 : 0); v.n.textContent = `×${n}`; v.el.classList.toggle('none', n <= 0); v.el.classList.toggle('held', a.held === k); });
      const go = play.flow === 'play' || play.flow === 'fast'; this.pauseBtn.replaceChildren(icon(go ? 'pause' : 'play')); this.fastBtn.classList.toggle('on', play.fast); this.rewBtn.classList.toggle('on', play.rewinding);
      this.finishBtn.hidden = !play.canFinish;
      this.el.dataset.flow = play.rewinding ? 'rewind' : play.flow;
      this.banner.textContent = play.rewinding ? 'Rewinding' : play.flow === 'pause' ? (play.hopeless ? 'Not enough bags left. Hold rewind.' : 'Paused. You can still give orders.') : play.flow === 'ready' ? 'Look around, then press play' : play.hopeless && play.flow !== 'over' ? 'Not enough bags left. Hold rewind.' : '';
    }
    const show = now * 1000 < 0 || performance.now() < this.toastUntil;
    this.toast.classList.toggle('show', show);
    if (show && this.toastBag >= 0) { const w = play.view.crowd.where(this.toastBag); if (w) { const p = play.view.toScreen(w.x, w.y + 2); this.toast.style.transform = `translate(-50%,-100%) translate(${p.x}px,${p.y}px)`; } }
    this.hand.hidden = !(a.held && a.at);
    if (a.held && a.at) { const src = itemIcons()[a.held]; if (this.hand.src !== src) this.hand.src = src; this.hand.style.transform = `translate(${a.at.x}px,${a.at.y}px) translate(-50%,-50%)`; }
  }
}
