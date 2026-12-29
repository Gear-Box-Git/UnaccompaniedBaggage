import { h } from '../app/dom';
import { AREA_INFO } from '../levels';
import * as THREE from 'three';
import { compileLevel, parseLevel, type Level } from '../sim/level';
import { bankAt, createState, step } from '../sim/sim';
import { SUB, TPS, type LevelDef, type SimState } from '../sim/types';
import { Doc, copyThing, exists, problems, removeThing, resize, sameRef, sizeOf, type Panel, type Problem, type Ref, type Side, type ThingKind } from './model';
import { THING_NAMES, icon, type IconName } from './pictures';
import { PANELS, panelBody } from './panels';
import { Stage, type Path, type Tool } from './stage';
import type { EditorHost } from './index';

export interface EditorEvents { save(def: LevelDef): boolean; leave(): void; export(def: LevelDef): void; solved(def: LevelDef): boolean; won(def: LevelDef): void }
const TILES: [string, string, IconName][] = [['#', 'Floor', 'floor'], ['v', 'Vent', 'vent'], ['k', 'Kerb', 'kerb'], ['>', 'Belt right', 'beltR'], ['<', 'Belt left', 'beltL'], [')', 'Fast right', 'fastR'], ['(', 'Fast left', 'fastL']];
const TILE_TIPS: Record<string, string> = { v: 'Only Little ones fit through a vent', k: 'Bags turn round at a kerb' };
const PLACE: [ThingKind, string, IconName, ('trolley' | 'crate')?][] = [['hatch', 'Hatch', 'hatch'], ['gate', 'Gate', 'gate'], ['water', 'Water', 'water'], ['wind', 'Wind', 'wind'], ['block', 'Trolley', 'trolley', 'trolley'], ['block', 'Crate', 'crate', 'crate'], ['door', 'Metal door', 'door'], ['dog', 'Dog', 'dog']];
const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t instanceof HTMLInputElement;

/** Everything about a level that can be seen in the 3D picture. */
const looks = ({ area, map, hatch, gate, water, blocks, doors, dogs, winds }: LevelDef) => JSON.stringify([area, map, hatch, gate, water, blocks, doors, dogs, winds]);

/** The workbench for one level: the 3D view underneath, the map sheet over it, and tools round the edge. */
export class Editor {
  readonly doc: Doc; readonly root: HTMLElement; readonly stage: Stage;
  tool: Tool = { t: 'move' }; box = false; sel: Ref | null = null; bag = -1;
  /** The draft the 3D picture is showing. */
  shown: LevelDef | null = null;
  /** Which control should have the focus after the next redraw, if not the one that has it now. */
  focusKey = '';
  private panel: Panel | null = matchMedia('(max-width: 1000px), (max-height: 500px)').matches ? null : 'level';
  private tools = true; private list = false; private walk = false; private second = 0;
  private origin = { x: 0, y: 0 }; private level: Level | null = null; private state: SimState | null = null; private quiet = false; private dirty = true; private unsaved = false;
  private loadTimer = 0; private saveTimer = 0; private raf = 0; private last = 0; private cost = 40; private alive = false;
  private issues: Problem[] = [];
  private body = h('div.ed-body'); private side = h('div.ed-panel.ed-box', { role: 'region', 'aria-label': 'Settings' }, this.body); private rail = h('nav.ed-rail', { 'aria-label': 'Panels' });
  private palette = h('div.ed-tools.ed-box', { role: 'toolbar', 'aria-label': 'Tools' }); private top = h('div.ed-top'); private probs = h('div.ed-probs.ed-box', { role: 'region', 'aria-label': 'Problems' }); private time = h('div.ed-time.ed-box');
  private toast = h('div.ed-toast', { role: 'status' }); private live = h('div.ed-live', { 'aria-live': 'polite' }); private toastTimer = 0;

  constructor(readonly host: EditorHost, def: LevelDef, private readonly events: EditorEvents) {
    this.doc = new Doc(def); this.stage = new Stage(this);
    this.root = h('div.ed', null, this.stage.el, this.top, this.palette, this.side, this.rail, this.time, this.probs, this.toast, this.live);
    this.issues = problems(def);
  }
  private onKey = (e: KeyboardEvent) => this.key(e);
  private onHide = () => this.flush();

  /** Puts the workbench on screen and starts drawing. Can be called again after stop(). */
  start(first = false) {
    this.alive = true; this.host.ui.append(this.root); this.host.view.clearPreview();
    window.addEventListener('keydown', this.onKey, true); window.addEventListener('pagehide', this.onHide);
    this.redrawNow(); this.stage.look(); this.reload(); this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
    if (first) this.stage.fit(true);
    this.stage.el.focus({ focusVisible: false } as FocusOptions);
  }
  stop() {
    this.alive = false; this.stage.cancel(); this.flush(); cancelAnimationFrame(this.raf); clearTimeout(this.loadTimer);
    window.removeEventListener('keydown', this.onKey, true); window.removeEventListener('pagehide', this.onHide);
    this.root.remove(); this.host.view.manual = null;
  }
  private frame = (t: number) => {
    if (!this.alive) return;
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    if (this.dirty && !this.quiet) this.redrawNow();
    if (this.state && this.shown) this.host.view.render(this.state, dt, t / 1000, 0, this.second && this.level ? bankAt(this.level, this.state.tick) / SUB : 0);
    this.stage.draw(); this.raf = requestAnimationFrame(this.frame);
  };

  /* ---- changing the level ---- */
  /** Every change goes through here. */
  change(fn: (d: LevelDef) => void, group = '', shift = { x: 0, y: 0 }): boolean { const ok = this.doc.change(fn, group, shift); if (ok) this.after(); return ok; }
  /** A change from a button. */
  edit(fn: (d: LevelDef) => void) { this.change(fn); this.doc.seal(); this.redraw(); }
  /** A change from typing: the panel is left alone so that the cursor stays put. */
  type(fn: (d: LevelDef) => void, group: string) { this.quiet = true; this.change(fn, group); this.drawTop(); this.drawProblems(); }
  settle() { this.doc.seal(); this.quiet = false; this.redraw(); }
  cancel(group: string) { this.doc.cancel(group); this.after(); }
  changedIn(group: string) { return this.doc.open(group); }
  undo() { if (this.stage.busy) this.stage.cancel(); this.quiet = false; if (this.doc.undo()) { this.after(); this.tell('Undone.'); } }
  redo() { if (this.stage.busy) return; this.quiet = false; if (this.doc.redo()) { this.after(); this.tell('Done again.'); } }
  /** Grows or cuts one side. In a drag (same group), n is the total since the drag began. */
  resize(side: Side, n: number, group = '') {
    this.doc.cancel(group);
    const { w, h } = sizeOf(this.doc.def), probe = structuredClone(this.doc.def), did = resize(probe, side, n);
    if (did) this.doc.change((d) => { resize(d, side, did); }, group, { x: side === 'left' ? did : 0, y: side === 'bottom' ? did : 0 });
    else if (n) this.say(n > 0 ? `That is as big as a map can be: ${w} by ${h}.` : 'It cannot get any smaller.');
    this.after(true); if (!group) this.redraw();
  }
  private after(now = false) {
    const { origin, def } = this.doc, dx = origin.x - this.origin.x, dy = origin.y - this.origin.y;
    if (this.sel && !exists(def, this.sel)) this.sel = null;
    if (dx || dy) { this.origin = { ...origin }; this.stage.cursor = [Math.max(0, this.stage.cursor[0] + dx), Math.max(0, this.stage.cursor[1] + dy)]; this.stage.shift(dx, dy); now = true; }
    this.dirty = true; this.unsaved = true;
    clearTimeout(this.saveTimer); this.saveTimer = window.setTimeout(() => this.flush(), 400);
    if (now) this.reload(); else if (!this.loadTimer) this.loadTimer = window.setTimeout(() => this.reload(), Math.max(70, Math.min(500, this.cost * 2)));
  }
  flush() { clearTimeout(this.saveTimer); if (!this.unsaved) return; this.unsaved = false; if (!this.events.save(this.doc.def)) this.say('This could not be saved. Export it to keep it safe.'); }

  /* ---- the picture ---- */
  private reload() {
    clearTimeout(this.loadTimer); this.loadTimer = 0;
    const def = this.doc.def, t = performance.now(), { view } = this.host; if (def === this.shown && this.level) return;
    const L = (this.level = compileLevel(def)), same = this.shown && looks(this.shown) === looks(def);
    this.shown = def; this.state = createState(L); this.state.tick = Math.round(this.second * TPS); this.path();
    if (same) return;
    // Signs and posters are drawn afresh for every level, so let go of the old ones.
    view.scenery?.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat() as THREE.MeshBasicMaterial[]) m.map?.dispose(); });
    view.load(L, AREA_INFO[def.area].gate);
    this.cost = this.cost * 0.6 + (performance.now() - t) * 0.4;
  }
  /** Follows the first bag with nobody helping, for forty seconds. */
  private path() {
    this.stage.path = null; const def = this.shown; if (!this.walk || !def?.bags.length) return;
    const L = compileLevel({ ...def, bags: [def.bags[0]], need: 1 }), S = createState(L), b = S.bags[0], points: Path['points'] = [];
    for (let i = 0; i < 40 * TPS && !S.over; i++) {
      step(L, S); const x = b.x / SUB, y = b.y / SUB, p = points.at(-1);
      if (b.phase !== 'queue' && b.phase !== 'chute' && (!p || Math.hypot(p[0] - x, p[1] - y) > 0.32) && !points.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.2)) points.push([x, y]);
    }
    this.stage.path = { points, end: b.phase === 'home' ? 'home' : b.phase === 'lost' && b.lost !== 'flight' ? 'lost' : 'on' };
  }

  /* ---- choosing ---- */
  select(ref: Ref | null) { if (sameRef(ref, this.sel)) return; this.sel = ref; if (ref && this.panel) this.panel = 'thing'; this.redraw(); if (ref) this.tell(`${this.nameOf(ref)} chosen. Arrow keys move it.`); }
  setTool(t: Tool) { this.tool = t; if (t.t !== 'move') this.sel = null; this.redraw(); }
  removeSelected() { const r = this.sel; if (!r) return; if (r.kind === 'hatch' || r.kind === 'gate') return this.say(`Every level needs a ${r.kind}.`); this.sel = null; this.edit((d) => removeThing(d, r)); this.say(`${THING_NAMES[r.kind]} removed.`); }
  copySelected() { const r = this.sel; if (!r) return; let made: Ref | null = null; this.edit((d) => { made = copyThing(d, r); }); if (made) this.select(made); }
  nameOf(t: Ref) {
    const d = this.doc.def, base = t.kind === 'block' && d.blocks![t.i].kind === 'crate' ? 'Crate' : THING_NAMES[t.kind];
    if (t.kind === 'hatch' || t.kind === 'gate') return base;
    if (t.kind === 'block') { const same = d.blocks!.filter((b) => b.kind === d.blocks![t.i].kind); return same.length > 1 ? `${base} ${same.indexOf(d.blocks![t.i]) + 1}` : base; }
    const n = { water: d.water, door: d.doors, dog: d.dogs, wind: d.winds }[t.kind]!.length; return n > 1 ? `${base} ${t.i + 1}` : base;
  }
  /** Name plus what matters most, for the label on the map. */
  describe(t: Ref) {
    const d = this.doc.def, n = this.nameOf(t);
    if (t.kind === 'water') { const w = d.water![t.i]; return [n, w.current ? `flows ${w.current < 0 ? 'left' : 'right'}` : '', w.rise ? 'changes height' : ''].filter(Boolean).join(', '); }
    if (t.kind === 'wind') { const w = d.winds![t.i]; return `${n}, blows ${w.v < 0 ? 'left' : 'right'} ${w.off ? `${w.on} s in ${w.on + w.off}` : 'all the time'}`; }
    return n;
  }
  /** The part of the screen the panels leave open. */
  freeSpace() {
    const H = this.root.clientHeight, right = (e: HTMLElement) => (e.offsetParent || e.offsetWidth ? e.offsetLeft + e.offsetWidth : 0);
    const x = this.tools ? right(this.palette) + 8 : 8, r = this.panel ? this.side.offsetLeft : this.rail.offsetLeft, y = this.top.offsetTop + this.top.offsetHeight + 8;
    const low = this.time.hidden ? 10 : H - this.time.offsetTop + 10;
    return { x, y, w: Math.max(80, r - x - 8), h: Math.max(80, H - y - low) };
  }

  /* ---- words ---- */
  say(text: string) { this.toast.textContent = text; this.toast.classList.add('show'); clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 3200); }
  /** For screen readers only. */
  tell(text: string) { this.live.textContent = text; }

  /* ---- drawing the page ---- */
  redraw() { this.dirty = true; }
  private redrawNow() {
    this.dirty = false; this.issues = problems(this.doc.def);
    const from = document.activeElement as HTMLElement | null, key = this.focusKey || (from && this.root.contains(from) ? from.dataset.k : ''); this.focusKey = '';
    const at = this.body.scrollTop;
    this.drawTop(); this.drawTools(); this.drawRail(); this.drawTime(); this.drawProblems();
    this.side.hidden = !this.panel; this.root.classList.toggle('open', !!this.panel); this.body.replaceChildren(...(this.panel ? panelBody(this, this.panel) : [])); this.body.scrollTop = at;
    const f = this.freeSpace(); this.time.style.left = `${f.x + f.w / 2}px`;
    if (key) { const e = this.root.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`); if (e && e !== document.activeElement) e.focus({ preventScroll: true }); else if (!e) this.stage.el.focus({ focusVisible: false } as FocusOptions); }
  }
  private button(k: string, name: IconName, label: string, onclick: () => void, o: { on?: boolean; off?: boolean; text?: string | HTMLElement; cls?: string; title?: string } = {}) {
    return h('button', { type: 'button', class: `ed-tb ${o.cls ?? ''}`, 'data-k': k, 'aria-label': label, title: o.title ?? label, 'aria-pressed': o.on === undefined ? undefined : String(o.on), 'aria-disabled': o.off && 'true', onclick }, icon(name), o.text);
  }
  private drawTop() {
    const d = this.doc.def, stops = this.issues.filter((p) => p.stops).length, notes = this.issues.length - stops, label = (t: string) => h('span.lbl', null, t);
    const done = this.events.solved(d);
    this.top.replaceChildren(
      this.button('back', 'back', 'My levels', () => this.events.leave(), { text: label('My levels') }),
      h('button.ed-name', { type: 'button', 'data-k': 'title', title: 'Name and settings', onclick: () => this.open('level') }, h('span', null, d.name.trim() || 'No name yet')),
      ...(done ? [h('span.ed-badge', { title: 'You got them all home' }, icon('tag'), label('You got them all home'))] : []),
      h('span.ed-gap'),
      this.button('undo', 'undo', 'Undo', () => this.undo(), { off: !this.doc.canUndo, title: 'Undo (Ctrl+Z)' }), this.button('redo', 'redo', 'Redo', () => this.redo(), { off: !this.doc.canRedo, title: 'Redo (Ctrl+Shift+Z)' }),
      this.button('grid', 'grid', 'Grid', () => { this.stage.grid = !this.stage.grid; this.redraw(); }, { on: this.stage.grid, title: 'Grid (G)' }),
      this.button('walk', 'walk', 'Show where the first bag walks', () => { this.walk = !this.walk; this.path(); this.redraw(); }, { on: this.walk, title: 'Where the first bag walks with no help (W)' }),
      this.button('fit', 'fit', 'Show the whole map', () => this.stage.fit(), { title: 'Show the whole map (0)' }),
      h('button', { type: 'button', class: `ed-chip ${stops ? 'stop' : notes ? 'note' : ''}`, 'data-k': 'probs', 'aria-expanded': String(this.list && this.issues.length > 0), 'aria-label': stops ? `${stops} to fix` : notes ? `Ready, ${notes} to look at` : 'Ready to test', onclick: () => { this.list = !this.list; this.redraw(); } }, icon(stops ? 'stop' : notes ? 'warn' : 'tick'), h('span', null, stops ? `${stops} to fix` : notes ? `${notes} to look at` : 'Ready')),
      this.button('export', 'out', 'Export', () => this.guard(() => this.events.export(this.doc.def)), { text: label('Export'), off: stops > 0 }),
      this.button('test', 'play', 'Test', () => void this.test(), { text: 'Test', cls: 'gold', off: stops > 0 }));
  }
  private drawTools() {
    const same = (t: Tool) => JSON.stringify(t) === JSON.stringify(this.tool), pick = (k: string, t: Tool, name: IconName, text: string, tip = text) => this.button(k, name, text, () => { this.setTool(same(t) ? { t: 'move' } : t); if (matchMedia('(max-height: 500px)').matches && this.panel) { this.panel = null; } }, { on: same(t), text, title: tip });
    this.palette.replaceChildren(...(this.tools ? [
      this.button('hide', 'left', 'Hide tools', () => { this.tools = false; this.focusKey = 'show'; this.redraw(); }, { cls: 'fold' }),
      h('div.ed-grid', null, pick('move', { t: 'move' }, 'move', 'Move', 'Move things and the map (V)'), pick('erase', { t: 'erase' }, 'erase', 'Rub out', 'Rub out (E), or drag with the right button'),
        this.button('box', 'box', 'Fill a box', () => { this.box = !this.box; if (this.box && this.tool.t !== 'paint' && this.tool.t !== 'erase') this.setTool({ t: 'paint', ch: '#' }); this.redraw(); }, { on: this.box, text: 'Fill a box', title: 'Fill a box (B), or hold Shift' }),
        TILES.map(([ch, name, ic], i) => pick(`p${ch}`, { t: 'paint', ch }, ic, name, `${TILE_TIPS[ch] ?? name} (${i + 1})`))),
      h('div.ed-grid', null, PLACE.map(([kind, name, ic, block]) => pick(`a${kind}${block ?? ''}`, block ? { t: 'place', kind, block } : { t: 'place', kind }, ic, name, name))),
    ] : [this.button('show', 'right', 'Show tools', () => { this.tools = true; this.focusKey = 'hide'; this.redraw(); }, { cls: 'fold' })]));
    this.palette.classList.toggle('shut', !this.tools);
  }
  private drawRail() {
    this.rail.replaceChildren(...PANELS.map((p) => h('button', { type: 'button', 'data-k': `rail-${p.id}`, class: p.id === 'thing' && this.sel ? 'dot' : '', 'aria-expanded': String(this.panel === p.id), onclick: () => this.open(p.id, true) }, icon(p.icon), h('span', null, p.name))));
  }
  open(p: Panel, toggle = false) { this.panel = toggle && this.panel === p ? null : p; this.body.scrollTop = 0; this.redraw(); }
  /** A slider through the flight, for levels where the world changes by itself. */
  private drawTime() {
    const d = this.doc.def, moving = !!(d.banks || d.winds || d.water?.some((w) => w.rise)); this.time.hidden = !moving;
    if (!moving) { if (this.second) { this.second = 0; if (this.state) this.state.tick = 0; } this.time.replaceChildren(); return; }
    this.second = Math.min(this.second, d.time);
    if (this.time.firstChild && document.activeElement === this.time.querySelector('input') && this.time.querySelector('input')!.max === String(d.time)) return;
    const out = h('output', null, `${Math.round(this.second)} s`), r = h('input', { type: 'range', min: 0, max: d.time, step: 0.5, 'data-k': 'time', 'aria-label': 'Look ahead, seconds into the flight', oninput: () => { this.second = Number(r.value); if (this.state) this.state.tick = Math.round(this.second * TPS); out.textContent = `${Math.round(this.second)} s`; } }); r.value = String(this.second);
    this.time.replaceChildren(h('span', null, 'Look ahead'), r, out);
  }
  private drawProblems() {
    this.probs.hidden = !this.list || !this.issues.length;
    this.probs.replaceChildren(...this.issues.map((p, i) => h('button', { type: 'button', 'data-k': `pr${i}`, onclick: () => { if (p.ref) { this.setTool({ t: 'move' }); this.select(p.ref); } else if (p.panel) this.open(p.panel); } }, icon(p.stops ? 'stop' : 'warn'), p.text)));
  }

  /* ---- testing ---- */
  private guard(go: () => void) {
    this.issues = problems(this.doc.def); const p = this.issues.find((q) => q.stops);
    if (!p) return go(); this.list = true; this.say(p.text); this.redraw();
  }
  private async test() {
    this.guard(async () => {
      const { level } = parseLevel(this.doc.def); if (!level) return;
      this.doc.seal(); const def = this.doc.def; this.stop();
      let r = { passed: false, gold: false }, broke = false;
      try { r = await this.host.test(structuredClone(level)); } catch { broke = true; }
      if (r.gold) this.events.won(def);
      this.shown = null; this.start();
      this.say(broke ? 'The test stopped by itself. Your level is safe.' : r.gold ? 'You got them all home!' : r.passed ? 'You passed. Can you get them all home?' : 'Back to building.');
      this.root.querySelector<HTMLElement>('[data-k="test"]')?.focus({ focusVisible: false } as FocusOptions);
    });
  }

  /* ---- keys ---- */
  private key(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || e.defaultPrevented) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), used = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { used(); if (typing(e.target)) { (e.target as HTMLElement).blur(); this.stage.el.focus(); } else if (!this.stage.cancel()) { if (this.sel) this.select(null); else this.setTool({ t: 'move' }); } return; }
    if (typing(e.target) && (e.target as HTMLInputElement).type !== 'range') return;
    if (ctrl && !e.altKey && (k === 'z' || k === 'y')) { used(); if (k === 'y' || e.shiftKey) this.redo(); else this.undo(); return; }
    if (ctrl && k === 'd' && this.sel) { used(); this.copySelected(); return; }
    if (ctrl || e.altKey) return;
    const tile = TILES[Number(e.key) - 1];
    if (tile) { used(); this.setTool({ t: 'paint', ch: tile[0] }); this.tell(tile[1]); return; }
    const act: Record<string, () => void> = { v: () => this.setTool({ t: 'move' }), e: () => this.setTool({ t: 'erase' }), b: () => { this.box = !this.box; this.redraw(); }, g: () => { this.stage.grid = !this.stage.grid; this.redraw(); }, w: () => { this.walk = !this.walk; this.path(); this.redraw(); }, 0: () => this.stage.fit(), '+': () => this.stage.zoom(0.8), '=': () => this.stage.zoom(0.8), '-': () => this.stage.zoom(1.25) };
    if (act[k]) { used(); act[k](); }
  }
}
