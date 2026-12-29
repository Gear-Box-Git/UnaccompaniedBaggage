import type { AreaId, Bag, BagKind, Command, ItemKind, SimEvent } from '../sim/types';
import { SUB, TPS } from '../sim/types';
import { itemIcons, itemName } from '../render/icons';
import type { Doing } from './bindings';
import { emit, on } from './bus';
import { doAction, type ControlHost } from './controls';
import { clock, h } from './dom';
import { icon, type IconId } from './icons';
import type { Input } from './input';
import { Overlay } from './overlay';
import { PANIC, type Actor, type Play } from './play';
import { Pointer } from './pointer';

export { icon, ICONS } from './icons';
export interface HudHost { input: Input; toggleRewind(): boolean; /** Still learning, so the banner explains the mouse. */ novice(): boolean; /** Player 2's keys and what they do, or null when a controller does it. */ second(): [string[], string][] | null; menu(): void; hint(): void; stopDemo(): void; tell(text: string, now?: boolean): void }

const HOME: Partial<Record<AreaId, string>> = { hold: 'Strapped in', rooftop: 'On board' };
const KIND: Record<BagKind, string> = { regular: 'bag', little: 'little bag', briefcase: 'briefcase', trunk: 'trunk' };
const side = (d: number) => (d < 0 ? 'left' : 'right');
/** The first few pauses explain themselves; after that a small chip is enough. */
let explain = 2;

/** Everything drawn over the picture while playing. */
export class Hud implements ControlHost {
  readonly el: HTMLElement;
  private count = h('span'); private time = h('b.num'); private homeEl: HTMLElement; private clockEl: HTMLElement; private slots = new Map<ItemKind, { el: HTMLButtonElement; n: HTMLElement; who: HTMLElement }>();
  private pauseBtn: HTMLButtonElement; private fastBtn: HTMLButtonElement; private rewBtn: HTMLButtonElement; private undoBtn: HTMLButtonElement; private hintBtn: HTMLButtonElement; private finishBtn: HTMLButtonElement; private runBtn: HTMLButtonElement; private leaveBtn: HTMLButtonElement; private stopBtn: HTMLButtonElement;
  private strip = h('div.second'); private banner = h('div.banner'); private toast = h('div.toast'); private toastUntil = 0; private toastAt: { x: number; y: number } | null = null;
  private hand = h('img.hand', { alt: '' }); private last = ''; private marksKey = '';
  private bar: HTMLElement; private past = h('i.past'); private lost = h('i.ahead'); private marks = h('div.marks'); private knob = h('i.knob');
  private overlay: Overlay; private pointer: Pointer; private stopListening: () => void; private kbds: { el: HTMLElement; act: Doing }[] = []; private letHimGo = false; private warned = false; private saidHome = 0; private layoutKey = ''; private legend = h('span.legend'); private wasPaused = false; private words: string[] = []; private chosen: string[] = []; private toldAt: { key: string; at: number }[] = []; private explainUntil = 0; private top: HTMLElement; private bottom: HTMLElement;

  constructor(readonly play: Play, layer: HTMLElement, private readonly host: HudHost) {
    const pics = itemIcons(), { def } = play.level, n = play.shelf.length;
    const shelf = h('div.shelf', { role: 'toolbar', 'aria-label': 'Shelf', 'data-size': n <= 4 ? 'l' : n <= 6 ? 'm' : 's' });
    play.shelf.forEach((k, i) => {
      const count = h('span.count'), who = h('span.who'), key = h('kbd'); this.kbds.push({ el: key, act: `item${i + 1}` as Doing });
      const el = h('button.slot', { type: 'button', 'data-item': k }, h('img', { src: pics[k], alt: '', draggable: 'false' }), h('span.label', null, h('span.what', null, itemName(k)), count), key, who);
      el.addEventListener('pointerdown', (e) => this.pointer.shelf(e, k));
      // Reached with Tab, a slot gives its item to the chosen bag.
      el.onclick = (e) => { if (e.detail === 0) doAction(play, play.actors[0], `item${i + 1}` as Doing, true, false, this); };
      this.slots.set(k, { el, n: count, who }); shelf.append(el);
    });
    const btn = (ic: IconId, name: string, act: Doing, f: (() => void) | null, cls = '') => { const key = h('kbd'); this.kbds.push({ el: key, act }); return h('button.tc', { type: 'button', 'aria-label': name, title: name, class: cls, 'data-act': act, onclick: f }, icon(ic), key); };
    const me = play.actors[0], go = (a: Doing) => () => doAction(play, me, a, true, false, this);
    this.rewBtn = btn('rewind', 'Rewind', 'rewind', null, 'rew'); this.pauseBtn = btn('play', 'Play or pause', 'pause', go('pause'), 'main'); this.fastBtn = btn('fast', 'Fast-forward', 'fast', go('fast'));
    this.undoBtn = btn('undo', 'Undo the last order', 'undo', go('undo')); this.hintBtn = btn('hint', 'Hint', 'hint', () => host.hint());
    const menu = btn('menu', 'Menu', 'menu', () => host.menu());
    this.rewBtn.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); if (host.toggleRewind()) { play.holdRewind(!play.rewinding); return; } this.rewBtn.setPointerCapture(e.pointerId); play.holdRewind(true); };
    this.rewBtn.onpointerup = this.rewBtn.onpointercancel = this.rewBtn.onlostpointercapture = () => { if (!host.toggleRewind()) play.holdRewind(false); };
    this.rewBtn.onkeydown = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) play.holdRewind(!play.rewinding || !host.toggleRewind()); };
    this.rewBtn.onkeyup = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !host.toggleRewind()) play.holdRewind(false); };
    const big = (cls: string, text: string, act: Doing | null, f: () => void, ic?: IconId) => { const key = h('kbd'); if (act) this.kbds.push({ el: key, act }); const b = h('button.big', { type: 'button', class: cls, onclick: f }, ic ? icon(ic) : null, h('span', null, text), act ? key : null); b.hidden = true; return b; };
    this.finishBtn = big('white', 'Leave now', 'finish', go('finish'), 'plane');
    this.runBtn = big('gold', 'Close him up and run', 'closeAll', go('closeAll')); this.leaveBtn = big('white', 'Leave without him', null, () => { if (play.canFinish) play.finish(); else { this.letHimGo = true; emit('ui', 'press'); } });
    this.stopBtn = big('gold', 'Let me try', null, () => host.stopDemo(), 'play');
    this.homeEl = h('div.pill.home', null, h('b', null, HOME[def.area] ?? 'Home'), this.count);
    this.clockEl = h('div.pill.clock', null, h('span.long', null, def.area === 'hold' ? 'Landing in' : 'Flight leaves in'), this.time);
    if (play.noClock) this.clockEl.replaceChildren(h('span', null, 'The flight waits'));
    this.bar = h('div.timebar', { 'aria-hidden': 'true', }, h('div.track', null, play.noClock ? null : h('i.late', { style: `left:${100 - (PANIC / def.time) * 100}%` }), this.lost, this.past, this.marks), ...this.due(), this.knob);
    this.scrubber();
    this.top = h('div.top', null, this.homeEl, shelf, this.clockEl, play.actors.length > 1 ? this.strip : null);
    this.bottom = h('div.bottom', null, h('div.left', null, menu, this.hintBtn), h('div.mid', null, h('div.strip', null, this.banner, this.stopBtn, this.runBtn, this.leaveBtn, this.finishBtn), this.bar), h('div.right', null, this.undoBtn, this.rewBtn, this.pauseBtn, this.fastBtn));
    this.overlay = new Overlay(play);
    this.el = h('div.hud', null, this.overlay.el, this.toast, this.top, this.bottom, this.hand);
    // A button used with the mouse does not keep the keyboard afterwards.
    this.el.addEventListener('click', (e) => { if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur(); });
    play.onDeny = (why, bag) => this.say(why, bag);
    play.onOrder = (c) => this.ordered(c);
    this.pointer = new Pointer(play, () => this.say(host.input.device === 'touch' ? 'Now tap a bag' : 'Now click a bag'));
    this.stopListening = on('sim', ({ events }) => this.hear(events));
    layer.append(this.el); this.glyphs(); this.layout();
  }
  free() { this.stopListening(); this.pointer.free(); this.el.remove(); }

  /* ---- ControlHost ---- */
  hint() { this.host.hint(); }
  menu() { this.host.menu(); }
  toggleRewind() { return this.host.toggleRewind(); }
  say(text: string, bag = -1) { this.toastAt = bag >= 0 ? this.play.view.crowd.where(bag) : null; this.toast.textContent = text; this.toastUntil = performance.now() + 1900; this.words.push(text); }
  act(a: Actor, act: Doing, down: boolean, pad: boolean) { return doAction(this.play, a, act, down, pad, this); }

  /** Shows the right key or button names for the device in use. */
  glyphs() {
    const { input } = this.host;
    for (const k of this.kbds) { const g = input.device === 'keys' || (input.device === 'pad' && !/^item\d/.test(k.act)) ? input.glyph(k.act) : null; k.el.textContent = g ?? ''; k.el.hidden = !g; }
    this.bar.title = input.device === 'mouse' ? 'Drag to move through time' : '';
    this.play.openWords = input.device === 'touch' ? 'Swipe him left or right to open him.' : input.device === 'mouse' ? 'Flick him left or right to open him.' : `${input.glyph('openLeft')} or ${input.glyph('openRight')} opens him.`;
    this.lesson();
    this.last = '';
  }
  /** How far a new player has come with the three things there are to do: give, open, close. */
  private get step() { const { log } = this.play.session; return ['pack', 'open', 'close'].findIndex((t) => !log.some((l) => l.cmd.type === t)); }
  /** New players hear about one thing at a time, and only when it can be done. The rest get a reminder of everything. */
  private lesson() {
    const { input } = this.host, { step } = this, ready = this.play.flow === 'ready', d = input.device, g = (a: Doing) => h('kbd', null, input.glyph(a) ?? '');
    if (this.host.novice() && step >= 0) {
      const pad = d === 'pad', keys = d === 'keys';
      this.legend.replaceChildren(...(ready ? (pad || keys ? [g('pause'), ' plays'] : []) : step === 0 ? (pad ? [g('itemNext'), ' picks an item, ', g('give'), ' gives it to a bag'] : keys ? [g('left'), g('right'), ' choose a bag, ', h('kbd', null, '1'), ' gives him an item'] : ['Drag an item from the shelf to a bag.'])
        : step === 1 ? (pad || keys ? [g('openLeft'), g('openRight'), ' open him. Hold to see where it reaches'] : [d === 'touch' ? 'Swipe him left or right to open him.' : 'Flick him left or right to open him.']) : pad || keys ? [g('close'), ' closes him, and he walks on'] : [d === 'touch' ? 'Tap him to close him. He walks on.' : 'Click him to close him. He walks on.']));
      return;
    }
    this.legend.replaceChildren(...(input.device === 'keys' ? [g('left'), g('right'), ' choose  ', h('kbd', null, '1'), '-', h('kbd', null, String(Math.max(1, this.play.shelf.length))), ' give  ', g('openLeft'), g('openRight'), ' open  ', g('close'), ' close'] : input.device === 'pad' ? [g('itemNext'), ' item  ', g('give'), ' give  ', g('openLeft'), g('openRight'), ' open  ', g('close'), ' close'] : [input.device === 'touch' ? 'Drag from the shelf. Swipe a bag to open him, tap to close.' : 'Drag from the shelf. Flick a bag to open him, click to close.']));
  }
  private wide: number[] = [];
  /** Tells the picture how much of it the bars cover. */
  private layout() {
    const H = window.innerHeight, t = this.top.getBoundingClientRect(), b = this.bottom.getBoundingClientRect();
    // Bars grow as their words come in: measure again when one is clearly wider, not for every digit.
    const wide = [...this.top.children, ...this.bottom.children].map((e) => (e as HTMLElement).offsetWidth); if (wide.some((w, i) => w > (this.wide[i] ?? 0) + 10)) this.wide = wide;
    const size = `${H}|${window.innerWidth}`, same = this.layoutKey.startsWith(size), key = `${size}|${t.bottom | 0}|${b.top | 0}|${this.wide.map(Math.round)}`;
    if (key === this.layoutKey || !H) return;
    this.layoutKey = key;
    this.play.view.margin = { top: Math.min(0.34, (t.bottom + 10) / H + (this.play.shelf.some((k) => k === 'spring' || k === 'balloons') ? 0.05 : 0)), bottom: Math.min(0.3, (H - b.top) / H + 0.005) };
    // The level may use the gaps between the bars. What lies above the top ones or below the bottom ones is no use to anybody.
    const W = window.innerWidth, cover = (el: Element, up: boolean) => { const r = el.getBoundingClientRect(); return { l: (r.left - 12) / W, r: (r.right + 12) / W, t: up ? -1 : (r.top - 8) / H, b: up ? (r.bottom + 10) / H : 2 }; };
    this.play.view.covers = [...[...this.top.children].filter((e) => (e as HTMLElement).offsetParent).map((e) => cover(e, true)), ...[...this.bottom.children].map((e) => cover(e, false))];
    this.play.view.frame(true, same);
  }

  /* ---- the time bar ---- */
  /** Leans and tides happen at set times, so the bar shows them from the start, like a timetable. */
  private due() {
    const { def } = this.play.level; if (this.play.noClock) return [];
    const at = (t: number, cls: string, title: string) => h(`i.due.${cls}`, { style: `left:${(t / def.time) * 100}%`, title });
    return [...(def.banks ?? []).filter((b) => b.t > 0).map((b) => at(b.t, b.v > 0 ? 'right' : b.v < 0 ? 'left' : 'level', b.v ? 'The plane leans' : 'The plane levels out')), ...(def.water ?? []).slice(0, 1).flatMap((w) => (w.rise ?? []).filter((r) => r.t > 0).map((r) => at(r.t, 'tide', 'The water moves')))];
  }
  private get span() { const { play } = this, end = Math.max(play.future?.tick ?? 0, play.state.tick); return play.noClock ? Math.max(play.level.def.time * TPS, end * 1.15) : play.level.timeTicks; }
  private scrubber() {
    const to = (e: PointerEvent) => { const r = this.bar.getBoundingClientRect(); this.play.scrub(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.span); };
    this.bar.onpointerdown = (e) => { if (e.button || !this.play.scrubStart()) return; e.preventDefault(); this.bar.setPointerCapture(e.pointerId); this.bar.classList.add('on'); to(e); };
    this.bar.onpointermove = (e) => { if (this.play.scrubbing) to(e); };
    this.bar.onpointerup = this.bar.onpointercancel = this.bar.onlostpointercapture = () => { this.bar.classList.remove('on'); this.play.scrubEnd(); };
  }
  private timeline() {
    const { play } = this, s = play.state, total = this.span, pc = (t: number) => `${Math.min(100, (t / total) * 100).toFixed(2)}%`;
    this.past.style.width = this.knob.style.left = pc(s.tick); this.lost.style.width = pc(play.future?.tick ?? 0);
    const log = play.future?.log ?? play.session.log, done = s.bags.filter((b) => b.phase === 'home' || b.phase === 'lost');
    const key = `${log.length}|${log.at(-1)?.tick}|${s.tick < (log.at(-1)?.tick ?? 0) ? s.tick : ''}|${done.length}|${play.noClock ? total | 0 : ''}`;
    if (key === this.marksKey) return;
    this.marksKey = key;
    this.marks.replaceChildren(...log.filter((l) => l.cmd.type !== 'finish').map((l) => h('i', { class: `m ${l.cmd.type}${l.tick >= s.tick ? ' gone' : ''}`, style: `left:${pc(l.tick)}` })), ...done.filter((b) => b.lost !== 'flight').map((b) => h('i', { class: `m ${b.phase}`, style: `left:${pc(b.doneAt)}` })));
  }

  /** Says out loud what just happened, for screen readers, and shows where a bag was lost. */
  private hear(events: SimEvent[]) {
    const s = this.play.session;
    for (const e of events) {
      if (e.type === 'home' && s.home !== this.saidHome) { this.saidHome = s.home; this.words.push(`${s.home} of ${s.state.bags.length} home.${s.home === this.play.level.def.need ? ' That is enough to fly.' : ''}`); }
      const b = s.state.bags[e.bag];
      if ((e.type === 'thump' || e.type === 'splash') && b?.phase === 'lost') { this.toastAt = { x: e.x / SUB, y: e.y / SUB }; this.toast.textContent = 'Off to Lost Property'; this.toastUntil = performance.now() + 2200; this.words.push(`Bag ${e.bag + 1} went to Lost Property.`); }
    }
  }

  private name(b: Bag) { return `${b.colour} ${KIND[b.kind]} ${b.id + 1}`; }
  private has(b: Bag) { return b.items.length ? b.items.map((k) => itemName(k).toLowerCase()).join(' and ') : ''; }
  /** An order that was carried out. */
  private ordered(c: Command) {
    if (c.type === 'finish') return;
    const b = this.play.state.bags[c.bag], n = `Bag ${b.id + 1}`;
    this.words.push(c.type === 'pack' ? `${n} has the ${itemName(c.item).toLowerCase()}.` : c.type === 'open' ? `${n} open, ${side(c.dir)}.` : `${n} closed.`);
  }
  /** Tells screen readers which bag and item are chosen, once the choosing has stopped. The mouse only brushes past bags, so it says nothing. */
  private choosing(now: number) {
    const keys = /keys|pad/.test(this.host.input.device);
    for (const a of this.play.actors) {
      const b = this.play.state.bags[a.bag], key = `${b ? b.id : ''}|${a.held ?? ''}`, t = (this.toldAt[a.id] ??= { key, at: 0 });
      if (t.key !== key) { t.key = key; t.at = now + 260; }
      if (!t.at || now < t.at) continue;
      t.at = 0; const was = this.chosen[a.id] ?? '|'; this.chosen[a.id] = key; if (!keys) continue;
      const [bag, held] = was.split('|'), out: string[] = [];
      if (a.held && held !== a.held) out.push(`${itemName(a.held)} in hand.`);
      if (b && bag !== String(b.id)) out.push(`${this.name(b)}, ${b.items.length ? `${this.has(b)}, ${b.open ? `open ${side(b.openDir)}` : 'closed'}` : 'empty'}, walking ${side(b.dir)}.`);
      if (out.length) this.words.push(`${this.play.actors.length > 1 ? `Player ${a.id + 1}: ` : ''}${out.join(' ')}`);
    }
    // All that happened in one moment is said in one go, or the later words would wipe out the first.
    if (this.words.length) { this.host.tell(this.words.join(' ')); this.words.length = 0; }
  }

  update() {
    const { play } = this, s = play.session, left = s.left, a = play.actors[0], running = play.flow !== 'ready' && !s.state.over;
    this.layout(); this.choosing(performance.now());
    if (left > PANIC) { this.warned = false; this.letHimGo = false; }
    const panic = running && !play.noClock && left <= PANIC && !play.replaying, open = panic ? play.openBags : [];
    if (panic && !this.warned && !play.busy) { this.warned = true; this.host.tell('Ten seconds left.', true); }
    this.saidHome = Math.min(this.saidHome, s.home);
    const paused = play.flow === 'pause' && !play.busy && !play.replaying, t0 = performance.now();
    if (paused && !this.wasPaused && explain > 0) { explain--; this.explainUntil = t0 + 3000; }
    this.wasPaused = paused; const learning = this.host.novice() && this.step >= 0, teach = paused && (learning || t0 < this.explainUntil);
    const ask = open.length > 0 && !this.letHimGo && !play.busy, runners = ask ? play.runners : [], key = [runners.length, learning ? this.step : -1, this.host.input.pads.length, s.home, Math.ceil(left), play.flow, play.fast, play.goingBack, play.scrubbing, play.canFinish, play.hopeless, play.replaying, ask && open.map((b) => b.id), play.actors.map((q) => q.held), play.shelf.map((k) => s.state.shelf[k]), s.log.length > 0, teach].join('|');
    if (key !== this.last) { this.last = key; this.refresh(ask ? open.length : 0, panic, teach, runners.length); }
    this.overlay.extra = ask ? { text: !runners.length ? `Closing ${open.length > 1 ? 'them' : 'him'} now will not get ${open.length > 1 ? 'them' : 'him'} home in time` : open.length > 1 ? 'Still out with their things' : 'Still holding his mess', bag: (runners.length ? open.filter((b) => runners.includes(b.id)) : open).reduce((p, q) => (Math.abs(q.x - play.level.gate.x) < Math.abs(p.x - play.level.gate.x) ? q : p)).id, x: 0, y: 0 } : null;
    this.timeline();
    const em = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, t = this.top.getBoundingClientRect(), b = this.bottom.getBoundingClientRect();
    this.overlay.update({ top: t.bottom, bottom: b.top, w: window.innerWidth, em });
    const show = performance.now() < this.toastUntil; this.toast.classList.toggle('show', show);
    if (show) { const p = this.toastAt ? play.view.toScreen(this.toastAt.x, this.toastAt.y + 1.7) : { x: window.innerWidth / 2, y: t.bottom + em * 4 }, half = this.toast.offsetWidth / 2 + em; this.toast.style.transform = `translate(-50%,-100%) translate(${Math.max(half, Math.min(window.innerWidth - half, p.x))}px,${Math.max(t.bottom + em * 3, Math.min(b.top, p.y))}px)`; }
    this.hand.hidden = !(a.held && a.at);
    if (a.held && a.at) { const src = itemIcons()[a.held]; if (this.hand.getAttribute('src') !== src) this.hand.src = src; this.hand.style.transform = `translate(${a.at.x}px,${a.at.y}px) translate(-50%,-50%)`; }
  }
  private refresh(open: number, panic: boolean, teach: boolean, runners: number) {
    const { play } = this, s = play.session, total = s.state.bags.length, { flow } = play;
    this.count.textContent = s.gold ? `all ${total}` : `${s.home} of ${total}, ${s.passed ? 'enough' : `need ${play.level.def.need}`}`; this.homeEl.classList.toggle('enough', s.passed);
    this.time.textContent = clock(s.left); this.clockEl.classList.toggle('hurry', panic);
    this.slots.forEach((v, k) => {
      const n = play.spare(k), who = play.actors.filter((q) => q.held === k);
      v.n.textContent = `${n} left`; v.n.dataset.n = String(n); v.el.classList.toggle('none', n <= 0 && !who.length); v.el.classList.toggle('held', who.length > 0); v.el.setAttribute('aria-label', `${itemName(k)}, ${n} left`);
      v.who.textContent = play.actors.length > 1 ? who.map((q) => String(q.id + 1)).join(' ') : '';
    });
    const go = flow === 'play' || flow === 'fast'; this.pauseBtn.replaceChildren(icon(go ? 'pause' : 'play'), this.pauseBtn.lastElementChild!); this.pauseBtn.setAttribute('aria-label', go ? 'Pause' : 'Play');
    this.fastBtn.classList.toggle('on', play.fast); this.rewBtn.classList.toggle('on', play.goingBack); this.undoBtn.disabled = !s.log.length || play.replaying; this.rewBtn.disabled = play.replaying || flow === 'ready' && !play.goingBack; this.hintBtn.disabled = play.replaying;
    this.runBtn.hidden = !runners; this.leaveBtn.hidden = !open; this.finishBtn.hidden = !play.canFinish || open > 0; this.stopBtn.hidden = !play.replaying;
    if (open) { this.runBtn.querySelector('span')!.textContent = runners < open ? `Close them up: ${runners} of ${open} can make it` : open > 1 ? 'Close them up and run' : 'Close him up and run'; this.leaveBtn.textContent = open > 1 ? 'Leave without them' : 'Leave without him'; }
    this.el.dataset.flow = play.goingBack || play.scrubbing ? 'rewind' : flow; this.el.dataset.hopeless = String(play.hopeless);
    this.rewBtn.classList.toggle('calling', (play.hopeless || open > 0 && !runners) && !play.goingBack && !play.replaying);
    this.lesson(); this.second(flow === 'ready' || teach);
    const text = play.replaying ? 'Here is one way to do it' : play.goingBack ? 'Rewinding' : play.scrubbing ? '' : play.hopeless && flow !== 'over' ? 'Not enough bags left. Rewind and save one.' : flow === 'ready' ? 'Look around, then press play' : flow === 'pause' && !open ? (teach ? 'Paused. You can still give orders.' : 'Paused') : '';
    this.banner.replaceChildren(text); if (text && (flow === 'ready' || teach) && !play.busy && !play.hopeless && !play.replaying && (/keys|pad/.test(this.host.input.device) || this.host.novice()) && this.legend.hasChildNodes()) this.banner.append(this.legend);
    this.banner.hidden = !text || !!open;
  }
  /** Player 2's own strip of controls, up while there is time to read it. */
  private second(on: boolean) {
    this.strip.hidden = !on || this.play.replaying || this.play.actors.length < 2; if (this.strip.hidden) return;
    const keys = this.host.second(); this.strip.replaceChildren(h('b', null, h('i', null, '2'), 'Player 2'), ...(keys ? keys.map(([k, does]) => h('span', null, ...k.map((t) => h('kbd', null, t)), ` ${does}`)) : [h('span', null, 'has the controller')]));
  }
}
