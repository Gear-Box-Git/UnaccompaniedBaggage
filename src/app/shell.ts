import { compileLevel, type Level } from '../sim/level';
import { SUB, TPS, type AreaId, type LevelDef } from '../sim/types';
import { AREA_INFO, LEVELS, levelById } from '../levels';
import { initAudio, setSuspended, setVolume } from '../audio';
import { openEditor } from '../editor';
import { STICKERS } from '../render/stickers';
import { TitleScene } from '../render/title';
import { GameView } from '../render/view';
import { playScene, type SceneId } from '../story';
import type { Doing } from './bindings';
import { emit } from './bus';
import { h } from './dom';
import { Hud } from './hud';
import { Input, focus, moveFocus, type Nav } from './input';
import { Play } from './play';
import { Progress } from './progress';
import { Saves, browserStore, type Settings } from './save';
import * as S from './screens';
import { settingsScreen } from './settings';

type Mode = 'normal' | 'test';
export type ScreenName = 'title' | 'board' | 'area' | 'play' | 'pause' | 'results' | 'missed' | 'hints' | 'settings' | 'stickers' | 'credits' | 'confirm' | 'editor' | 'scene';
interface Over { name: ScreenName; el: HTMLElement; back: () => void; /** Whatever had focus before it opened. */ from: Element | null; free?: () => void }

/** Which screen is showing, how one leads to another, and the one loop that drives everything. */
export class Shell {
  readonly saves = new Saves(browserStore());
  readonly progress = new Progress(this.saves);
  readonly view: GameView; readonly input: Input;
  play: Play | null = null; hud: Hud | null = null;
  private base: ScreenName = 'title'; private over: Over[] = [];
  private playLayer = h('div.layer'); private menuLayer = h('div.layer.menus'); private overLayer = h('div.layer.overs'); private live = h('div.sr', { 'aria-live': 'polite' }); private loud = h('div.sr', { 'aria-live': 'assertive' }); private curtain = h('div.curtain');
  private title: TitleScene | null = null; private stale = 0;
  private two = false; private mode: Mode = 'normal'; private def: LevelDef | null = null; private area: AreaId | undefined;
  /** Set while the curtain is closing, and while scenes or a new level are on their way: nothing else may start. */
  private closing = false; private moving = false;
  /** Hints seen while trying out a home-made level. They are not progress. */
  private tried = 0;
  private endAt = 0; private shownEnd = false; private testDone: ((r: { passed: boolean; gold: boolean }) => void) | null = null;
  private media = { calm: matchMedia('(prefers-reduced-motion: reduce)'), contrast: matchMedia('(prefers-contrast: more)') };

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement, readonly testing: boolean) {
    this.view = new GameView(canvas);
    ui.append(this.playLayer, this.menuLayer, this.overLayer, this.curtain, this.live, this.loud, h('div.turn', null, 'Turn your phone sideways for a bigger picture'));
    this.input = new Input({
      bindings: () => this.saves.data.settings.bindings, inMenu: () => this.base !== 'play' || this.over.length > 0,
      act: (a, down, who, pad) => this.act(a, down, who, pad), nav: (n) => this.nav(n), device: (d) => { document.documentElement.dataset.device = d; this.glyphs(); }, touched: () => initAudio(),
    });
    document.documentElement.dataset.device = this.input.device;
    for (const m of Object.values(this.media)) m.addEventListener('change', () => this.applyLook());
    const s = this.saves.data.settings; (Object.keys(s) as (keyof Settings)[]).forEach((k) => this.changed(k));
    window.addEventListener('blur', () => { if (!testing) this.rest(); });
    document.addEventListener('visibilitychange', () => { setSuspended(document.hidden); if (document.hidden && !testing) this.rest(); });
    window.addEventListener('resize', () => { this.stale = 3; });
    window.addEventListener('storage', (e) => { if (this.saves.concerns(e.key)) this.elsewhere(); });
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    this.showTitle();
    let last = performance.now();
    const frame = (t: number) => { const dt = Math.min(0.25, Math.max(0, (t - last) / 1000)); last = t; requestAnimationFrame(frame); this.frame(dt, t / 1000); };
    requestAnimationFrame(frame);
  }
  private rest() { this.input.release(); this.play?.letGo(); this.play?.setPaused(true); }
  /** The game is open in another tab too, and something was stored there. */
  private elsewhere() {
    const s = this.saves.data.settings, was = structuredClone(s); if (!this.saves.refresh()) return;
    for (const k of Object.keys(s) as (keyof Settings)[]) if (JSON.stringify(s[k]) !== JSON.stringify(was[k])) this.changed(k);
    if (this.over.length || this.moving) return;
    if (this.base === 'title') this.showTitle(); else if (this.base === 'board') this.showBoard(); else if (this.base === 'area' && this.area) { if (this.progress.open(this.area)) this.showArea(this.area); else this.showBoard(); } else this.wear();
  }

  /* ---- every frame ---- */
  private frame(dt: number, now: number) {
    this.input.poll(now);
    if (this.base === 'editor' || this.base === 'scene') return;
    if (this.base === 'play' && this.play) {
      this.play.frame(dt, now); this.hud?.update();
      const top = this.over.at(-1)?.name;
      if ((top === 'results' || top === 'missed') && this.play.busy) this.closeOver();
      if (this.shownEnd && !this.play.state.over) this.shownEnd = false;
      if (this.endAt && !this.play.state.over) this.endAt = 0;
      if (this.endAt && now > this.endAt && !this.over.length) { this.endAt = 0; this.shownEnd = true; this.finished(); }
      return;
    }
    // Menus sit over a still picture, so they cost nothing; only the title moves.
    const live = this.base === 'title' && !this.over.length;
    if (live || this.stale > 0) { this.stale--; this.title ??= new TitleScene(this.view); this.title.update(live ? dt : 0, now); }
  }

  /* ---- input ---- */
  private act(a: Doing, down: boolean, who: number, pad: boolean): boolean {
    const { play, hud } = this, top = this.over.at(-1)?.name;
    if (this.base !== 'play' || !play || !hud) return false;
    const actor = play.actors[pad && play.actors.length < 2 ? 0 : who] ?? null;
    if (!down) return actor ? hud.act(actor, a, false, pad) : true;
    if (this.closing) return false;
    if ((top === 'results' || top === 'missed') && (a === 'rewind' || a === 'undo')) { this.closeOver(); return hud.act(play.actors[0], a, true, pad); }
    if (this.over.length || !actor) return false;
    return hud.act(actor, a, true, pad);
  }
  private nav(n: Nav): boolean {
    if (this.closing) return true;
    const root = this.over.at(-1)?.el ?? (this.base === 'editor' ? document.querySelector<HTMLElement>('dialog[open]') : null) ?? (this.base === 'scene' || this.base === 'editor' ? this.overLayer : this.menuLayer);
    if (n === 'back') { this.back(); return true; }
    if (n === 'ok') { const e = document.activeElement as HTMLElement | null; if (e && root.contains(e)) e.click(); else moveFocus(root, 'down'); return true; }
    if (moveFocus(root, n)) { emit('ui', 'move'); return true; }
    const scroll = root.querySelector('.scroll'); if (scroll && (n === 'up' || n === 'down')) { scroll.scrollBy({ top: n === 'down' ? 120 : -120 }); return true; }
    return false;
  }
  private back() {
    const o = this.over.at(-1);
    if (o) { emit('ui', 'back'); o.back(); return; }
    if (this.base === 'area') { emit('ui', 'back'); this.toBoard(); } else if (this.base === 'board') { emit('ui', 'back'); this.showTitle(); } else if (this.base === 'scene') this.overLayer.querySelector('button')?.click();
    else if (this.base === 'editor') {
      // Close what is open, then the workbench (which saves as it goes), then the list of levels.
      const d = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (d) d.close(); else (this.overLayer.querySelector<HTMLElement>('[data-k="back"]') ?? this.overLayer.querySelector<HTMLElement>('.ed-home header button'))?.click();
    }
  }
  private glyphs() {
    this.hud?.glyphs();
    if (this.over.at(-1)?.name === 'pause') this.over.at(-1)!.el.querySelector('.how dl')?.replaceWith(S.howTo(this.howTo()));
    this.overLayer.querySelectorAll<HTMLElement>('kbd[data-act]').forEach((k) => { const g = this.input.glyph(k.dataset.act as Doing); k.textContent = g ?? ''; k.hidden = !g; });
  }
  tell(text: string, now = false) { const e = now ? this.loud : this.live; e.textContent = e.textContent === text ? `${text}\u00a0` : text; }

  /* ---- screens ---- */
  screen(): ScreenName { return this.over.at(-1)?.name ?? this.base; }
  private enter(name: ScreenName, el: HTMLElement | null) {
    this.clearOver(); this.base = name; this.menuLayer.replaceChildren(...(el ? [el] : [])); this.menuLayer.inert = false;
    this.view.canvas.classList.toggle('soft', name === 'board' || name === 'area'); this.stale = 3; document.documentElement.dataset.screen = name;
    if (el) this.aim(el);
    emit('screen', name);
    if (name === 'title' || name === 'board' || name === 'area') emit('music', 'title');
  }
  /** Puts focus somewhere sensible: on the main button when choosing with keys, otherwise quietly on the heading. */
  private aim(el: HTMLElement) {
    const first = el.querySelector<HTMLElement>('[data-first]:not(:disabled)');
    if (this.input.device === 'keys' || this.input.device === 'pad') focus(first ?? el.querySelector<HTMLElement>('button'));
    else { const t = el.querySelector<HTMLElement>('h1[tabindex]'); if (t) t.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.(); }
  }
  private open(name: ScreenName, el: HTMLElement, back: () => void = () => this.closeOver(), free?: () => void) {
    const below = this.over.at(-1); if (below) below.el.inert = true; this.menuLayer.inert = this.playLayer.inert = true;
    this.over.push({ name, el, back, from: document.activeElement, free }); this.overLayer.append(el); this.overLayer.classList.add('on');
    if (this.base !== 'play') this.view.canvas.classList.add('soft');
    this.input.release(); this.play?.letGo(); this.glyphs(); this.aim(el); emit('screen', name);
  }
  private closeOver() {
    const o = this.over.pop(); if (!o) return;
    o.free?.(); o.el.remove(); const below = this.over.at(-1);
    if (below) below.el.inert = false; else { this.menuLayer.inert = this.playLayer.inert = false; this.overLayer.classList.remove('on'); if (this.base === 'title') this.view.canvas.classList.remove('soft'); }
    if (o.from instanceof HTMLElement && o.from.isConnected && o.from !== document.body && (this.input.device === 'keys' || this.input.device === 'pad')) focus(o.from); else (document.activeElement as HTMLElement | null)?.blur?.();
    emit('screen', this.screen());
  }
  private clearOver() { while (this.over.length) { const o = this.over.pop()!; o.free?.(); o.el.remove(); } this.overLayer.classList.remove('on'); this.menuLayer.inert = this.playLayer.inert = false; }
  /** Covers the picture for a moment while something big changes behind it. */
  private async change(f: () => void | Promise<void>) {
    if (!this.testing) {
      this.curtain.classList.add('on'); this.closing = true; this.input.release();
      const stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
      // Enter and Space on a focused button arrive as clicks, which the curtain does not cover.
      window.addEventListener('click', stop, true);
      try { await new Promise((r) => setTimeout(r, 190)); } finally { this.closing = false; window.removeEventListener('click', stop, true); }
    }
    try { await f(); } finally { requestAnimationFrame(() => requestAnimationFrame(() => this.curtain.classList.remove('on'))); }
  }

  /** Runs one journey from screen to screen at a time. A second press while it is under way does nothing. */
  private async once(f: () => Promise<void>) {
    if (this.moving) return;
    this.moving = true; try { await f(); } finally { this.moving = false; }
  }

  showTitle() {
    this.leaveLevel(); this.two = false;
    const started = Object.keys(this.saves.data.levels).length > 0, resume = this.progress.resume();
    const quit = /Electron/.test(navigator.userAgent) ? () => window.close() : null;
    this.enter('title', S.titleScreen({ started, resume, fresh: STICKERS.some((s) => s.gold <= this.progress.gold && s.gold > this.saves.data.admired), on: {
      play: () => { this.two = false; void this.begin(resume); }, departures: () => { this.two = false; this.toBoard(); }, two: () => { this.two = true; this.toBoard(); }, editor: () => this.showEditor(), stickers: () => this.showStickers(), settings: () => this.showSettings(), credits: () => this.showCredits(), quit,
    } }));
  }
  private begin(l: LevelDef | null) {
    return this.once(async () => {
      if (!this.testing && !this.saves.data.seen.includes('intro')) await this.scene('intro');
      await this.scenes();
      if (l) await this.start(l); else this.showBoard();
    });
  }
  /** The board, after any scene that was earned but never shown, for example because the page was closed on the results. */
  private toBoard() { void this.once(async () => { await this.scenes(); this.showBoard(); }); }
  showBoard() { this.leaveLevel(); this.enter('board', S.boardScreen(this.progress, this.two, (a) => this.showArea(a), () => this.showTitle(), this.area)); }
  showArea(a: AreaId) { this.leaveLevel(); this.area = a; this.enter('area', S.areaScreen(this.progress, this.saves, a, (l) => void this.once(() => this.start(l)), () => this.toBoard())); }
  showStickers() { this.saves.data.admired = this.progress.gold; this.saves.write(); this.open('stickers', S.stickersScreen(this.saves, this.progress.gold, () => this.back(), () => this.wear()), () => { this.closeOver(); if (this.base === 'title') this.showTitle(); }); }
  showCredits() { this.open('credits', S.creditsScreen(this.saves.data.seen, (s) => void this.once(async () => { await this.scene(s); this.showTitle(); this.showCredits(); }), () => this.back())); }
  showSettings() { this.open('settings', settingsScreen({ saves: this.saves, input: this.input, changed: (k) => this.changed(k), confirmErase: () => this.confirm('Erase all progress?', 'Every pass, gold tag and sticker goes. Your own levels stay. There is no rewind for this one.', 'Erase it', 'Keep it', () => { this.saves.erase(); this.area = undefined; this.showTitle(); }), back: () => this.back() }), undefined, () => { this.input.capture = null; }); }
  confirm(title: string, text: string, yes: string, no: string, f: () => void) { this.open('confirm', S.confirmScreen(title, text, yes, no, f, () => this.closeOver())); }

  /* ---- settings ---- */
  private changed(k: keyof Settings) {
    const s = this.saves.data.settings;
    if (k === 'master' || k === 'music' || k === 'effects' || k === 'steps') setVolume(k, s[k]);
    else if (k === 'textSize') { document.documentElement.style.setProperty('--scale', String(s.textSize)); document.documentElement.classList.toggle('large', s.textSize > 1.2); this.stale = 3; } else if (k === 'calm' || k === 'contrast' || k === 'quality') this.applyLook();
    else if (k === 'bindings') this.glyphs();
    else if (k === 'clock' && this.play && this.play.noClock === s.clock) { this.play.setClock(s.clock); this.hud?.free(); this.hud = this.makeHud(this.play); }
  }
  get calm() { const v = this.saves.data.settings.calm; return v === 'on' || (v === 'auto' && this.media.calm.matches); }
  private applyLook() {
    const s = this.saves.data.settings, contrast = s.contrast === 'on' || (s.contrast === 'auto' && this.media.contrast.matches), root = document.documentElement.classList;
    root.toggle('calm', this.calm); root.toggle('contrast', contrast); this.view.setOptions({ quality: s.quality, calm: this.calm, contrast }); this.stale = 3;
  }
  /** Puts each colour's sticker on the bags of this level. */
  private wear() {
    const g = this.progress.gold, { worn } = this.saves.data, list = (this.play?.state.bags ?? []).map((b) => { const id = worn[b.colour]; return id && (STICKERS.find((s) => s.id === id)?.gold ?? 999) <= g ? id : ''; });
    this.view.crowd.stickers = list.some(Boolean) ? list : [];
  }

  /* ---- playing ---- */
  private makeHud(play: Play) {
    return new Hud(play, this.playLayer, { input: this.input, toggleRewind: () => this.saves.data.settings.rewind === 'toggle', novice: () => Object.values(this.saves.data.levels).filter((b) => b.passed).length < 4, menu: () => this.showPause(), hint: () => this.showHints(), stopDemo: () => play.restart(), tell: (t, now) => this.tell(t, now), second: () => this.second() });
  }
  async start(def: LevelDef, mode: Mode = 'normal') { await this.change(() => this.load(def, mode)); }
  /** Puts a level on the stage. */
  load(def: LevelDef, mode: Mode = 'normal') {
    this.leaveLevel(); this.tried = 0; this.mode = mode; this.def = def; this.enter('play', null);
    if (mode === 'normal') { this.area = def.area; this.saves.data.last = def.id; this.saves.write(); }
    const L: Level = compileLevel(def);
    this.view.load(L, AREA_INFO[def.area].gate);
    const p = (this.play = new Play(L, this.view, this.two && mode === 'normal' ? 2 : 1, !this.saves.data.settings.clock)); this.wear();
    p.onEnd = () => { if (p.replaying) { p.restart(); this.hud?.say('Your turn'); return; } this.endAt = performance.now() / 1000 + 1.1; };
    this.endAt = 0; this.shownEnd = false; this.hud = this.makeHud(p);
    emit('music', def.area); this.tell(`${def.name}. ${def.bags.length} bags, ${def.need} needed.`);
  }
  private leaveLevel() { this.input.release(); this.hud?.free(); this.hud = null; this.play = null; this.endAt = 0; }

  showPause() {
    const { play, def } = this; if (!play || !def || play.state.over) return;
    const ran = play.flow === 'play';
    if (play.flow !== 'ready') play.setPaused(true);
    emit('ui', 'pause');
    this.open('pause', S.pauseScreen(def.name, this.mode === 'test' ? 'Trying it out' : AREA_INFO[def.area].name, { resume: () => { this.closeOver(); if (play.flow === 'pause') play.setPaused(false); }, again: () => { this.closeOver(); play.restart(); }, hints: () => { this.closeOver(); this.showHints(ran); }, settings: () => this.showSettings(), leave: () => this.leave(), leaveName: this.leaveName }, this.howTo()));
  }
  /** What does what, in the words of the device in use. */
  private howTo(): [string, string][] {
    const mouse = this.input.device === 'mouse', or = (word: string, keys: string) => (mouse ? `${word}, or ${keys}` : keys);
    const g = (a: Doing) => this.input.glyph(a, this.input.device === 'pad' ? 'pad' : 'keys') ?? '', pad = this.input.device === 'pad';
    const how: [string, string][] = this.input.device === 'touch' ? [['Drag', 'an item from the shelf to a bag'], ['Swipe', 'a packed bag left or right to open him'], ['Tap', 'an open bag to close him'], ['Hold ◀◀', 'to rewind, as far as you like'], ['Pinch', 'to look closer']]
      : [...(pad ? [['Left stick', 'choose a bag'], [`${g('itemPrev')} ${g('itemNext')}`, 'pick up an item'], [g('give'), 'give it to him']] : [[mouse ? 'Drag, or 1 to 9' : '1 to 9', 'give a bag an item'], [`${g('left')} ${g('right')} ${g('up')} ${g('down')}`, 'choose a bag']]) as [string, string][],
        [pad ? 'Right stick' : or('Flick', `${g('openLeft')} ${g('openRight')}`), 'open him that way. Hold to see where it reaches'], [pad ? g('close') : or('Click', g('close')), 'close him'], [g('rewind'), 'rewind, as far as you like'], [g('pause'), 'play or pause'], [g('undo'), 'undo the last order'], [g('fast'), 'fast-forward']];
    if (this.two) how.unshift(['Player 2', this.second()?.map(([keys, does]) => `${keys.join(' ')} ${does}`).join(', ') ?? 'uses the controller']);
    return how;
  }
  /** Player 2's keys and what they do, or null when a controller does it. */
  private second(): [string[], string][] | null {
    const k = (...a: Doing[]) => a.map((d) => this.input.glyph(d, 'keys') ?? '');
    return this.input.pads.length ? null : [[k('p2left', 'p2right', 'p2up', 'p2down'), 'choose'], [k('p2itemNext'), 'item'], [k('p2give'), 'give or close'], [k('p2openLeft', 'p2openRight'), 'open']];
  }
  private get leaveName() { return this.mode === 'test' ? 'Back to the editor' : 'Departures'; }
  private leave() {
    if (this.mode === 'test') { const f = this.testDone, s = this.play?.session, r = { passed: !!s?.state.over && s.passed, gold: !!s?.state.over && s.gold }; this.testDone = null; f?.(r); return; }
    void this.once(async () => { await this.scenes(); if (this.area) this.showArea(this.area); else this.showBoard(); });
  }
  /** Which answer may be shown: the plain one after every hint, the gold one once he has a gold tag. */
  private answer(): 'gold' | 'ordinary' | null {
    const d = this.def; if (!d?.solutions || this.mode === 'test') return null;
    const b = this.saves.best(d.id); return b.gold ? 'gold' : b.hints >= Math.min(3, d.hints?.length ?? 0) && (d.hints?.length ?? 0) > 0 ? (b.passed ? 'gold' : 'ordinary') : null;
  }
  private watch() {
    const { play, def } = this, which = this.answer(); if (!play || !def?.solutions || !which) return;
    this.clearOver(); this.endAt = 0; play.playBack(play.answer(which));
  }
  /** `ran`: time was running before this opened, so closing it lets time run again. */
  showHints(ran = this.play?.flow === 'play') {
    const { play, def } = this; if (!play || !def || play.state.over || play.replaying) return;
    if (play.flow !== 'ready') play.setPaused(true);
    const test = this.mode === 'test', n = test ? this.tried : this.saves.best(def.id).hints, close = () => this.closeOver(), done = () => { close(); if (ran) play.setPaused(false); };
    emit('ui', 'hint');
    this.open('hints', S.hintScreen(def, Math.min(n, def.hints?.length ?? 0), this.answer() ? 'now' : test || !def.solutions ? 'never' : 'later', ran, { more: () => { if (test) this.tried++; else this.saves.hint(def.id, n + 1); close(); this.showHints(ran); }, watch: () => this.watch(), close: done }), done);
  }

  /** The moment to go back to when bags were left behind: just before the first one was lost, or left. */
  private turningPoint(): number {
    const s = this.play!.session, { bags, tick } = s.state, lost = bags.filter((b) => b.phase === 'lost');
    const fell = lost.filter((b) => b.lost !== 'flight').map((b) => b.doneAt - 4 * TPS);
    if (fell.length) return Math.max(0, Math.min(...fell));
    const orders = s.log.filter((l) => l.cmd.type === 'open' && lost.some((b) => 'bag' in l.cmd && l.cmd.bag === b.id));
    return Math.max(0, Math.min(tick - 12 * TPS, orders.length ? orders.at(-1)!.tick - TPS : tick));
  }
  private finished() {
    const { play, def } = this; if (!play || !def) return;
    const s = play.session, passed = s.passed, stop = new AbortController();
    const on: S.ResultActions = {
      next: null, again: () => { this.closeOver(); play.restart(); }, save: () => { this.closeOver(); play.rewindTo(this.turningPoint()); }, leave: () => this.leave(), watch: this.answer() ? () => this.watch() : null, leaveName: this.leaveName,
      // The button goes away with the panel, so letting go is listened for on the window.
      hold: () => { this.closeOver(); if (this.saves.data.settings.rewind === 'toggle') { play.holdRewind(true); return; } play.holdRewind(true); const up = () => { play.holdRewind(false); off.abort(); }, off = new AbortController(); for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, up, { signal: off.signal }); },
    };
    if (!passed) { emit('music', 'missed'); this.open('missed', S.missedScreen(s, def.need, def.area === 'hold', on), () => on.leave(), () => stop.abort()); this.tell(`${s.home} of ${s.state.bags.length} made it. Hold rewind to try again.`); this.shield(stop); return; }
    const lines: string[] = []; let faster = false, areaDone = false;
    if (this.mode === 'normal') {
      const p = this.progress, open = Object.keys(AREA_INFO).filter((a) => p.open(a as AreaId)), g = p.gold, resc = p.needed(def.area) === 0; areaDone = resc;
      const secs = s.state.bags.reduce((t, b) => (b.phase === 'home' ? Math.max(t, b.doneAt) : t), 0) / TPS, news = this.saves.result(def.id, { passed, gold: s.gold, home: s.home, seconds: secs });
      faster = news.faster;
      for (const a of Object.keys(AREA_INFO) as AreaId[]) if (p.open(a) && !open.includes(a)) lines.push(`${AREA_INFO[a].name} is open`);
      if (!resc && p.needed(def.area) === 0 && p.rescue(def.area)) lines.push('A rescue flight is waiting');
      for (const k of STICKERS) if (k.gold > g && k.gold <= p.gold) lines.push(`New sticker: ${k.name}`);
      const next = p.after(def); if (next) on.next = () => void this.once(async () => { await this.scenes(); await this.start(next); });
      on.watch = this.answer() ? () => this.watch() : null;
    }
    emit('ui', 'star'); emit('music', s.gold ? 'gold' : 'passed');
    this.open('results', S.resultsScreen(s, { faster, lines, areaDone }, on), () => on.leave(), () => stop.abort()); this.shield(stop);
    this.tell(s.gold ? 'Everyone is home. Gold tag.' : `${s.home} of ${s.state.bags.length} home. Passed.`);
  }
  /** Ignores presses for a moment, so an order meant for a bag does not land on a results button. */
  private shield(stop: AbortController) { const el = this.over.at(-1)!.el; if (this.testing) return; const until = performance.now() + 350; for (const t of ['click', 'pointerdown']) el.addEventListener(t, (e) => { if (performance.now() < until) { e.stopPropagation(); e.preventDefault(); } }, { capture: true, signal: stop.signal }); }

  /* ---- scenes and editor ---- */
  /** Plays every scene that has been earned and not seen. */
  private async scenes() { if (!this.testing) for (const s of this.progress.due()) await this.scene(s); }
  async scene(id: SceneId) {
    await this.change(() => { this.leaveLevel(); this.enter('scene', null); this.view.canvas.classList.remove('soft'); emit('music', `scene-${id}`); });
    const layer = h('div.layer.scene'); this.overLayer.append(layer);
    try { await playScene(this.view, layer, id, { calm: this.calm }); } catch (e) { console.error('Scene stopped early', e); }
    layer.remove(); this.saves.saw(id);
  }
  showEditor() {
    this.leaveLevel(); if (this.base !== 'title' && this.title) this.title.update(0, 0); this.enter('editor', null); emit('music', 'editor');
    const layer = h('div.layer.editor'); this.overLayer.append(layer); this.input.keyboard = false; this.view.crowd.stickers = [];
    openEditor({
      view: this.view, ui: layer, load: () => this.saves.custom(), save: (l) => { if (!this.saves.keepCustom(l)) throw new Error('This device would not keep the level'); },
      test: (level) => new Promise((done) => {
        const cam = this.view.manual; layer.hidden = true; this.view.manual = null; this.input.keyboard = true; this.load(level, 'test');
        this.testDone = (r) => { this.leaveLevel(); this.enter('editor', null); this.input.keyboard = false; this.view.manual = cam; layer.hidden = false; emit('music', 'editor'); done(r); };
      }),
      exit: () => { layer.remove(); this.view.manual = null; this.input.keyboard = true; this.showTitle(); },
    });
  }

  /* ---- for tests and screenshots ---- */
  /** Goes straight to any screen. For 'play', `arg` is a level id. */
  go(name: string, arg?: string): string {
    const id = arg ?? this.def?.id ?? LEVELS[0].id, level = () => { const l = levelById(id); if (!l) throw new Error(`No level called ${id}`); return l; }, need = () => { if (!this.play || (arg && this.def?.id !== arg)) this.load(level()); };
    if (this.base === 'editor') { this.overLayer.replaceChildren(); this.input.keyboard = true; }
    switch (name) {
      case 'title': this.showTitle(); break; case 'board': this.showBoard(); break; case 'area': this.showArea((arg as AreaId) ?? 'checkin'); break;
      case 'two': this.two = true; this.load(level()); break;
      case 'play': this.two = false; this.load(level()); break; case 'pause': need(); this.showPause(); break; case 'hints': need(); this.showHints(); break;
      case 'settings': this.showSettings(); break; case 'stickers': this.showStickers(); break; case 'credits': this.showCredits(); break; case 'editor': this.showEditor(); break; case 'scene': void this.scene((arg ?? 'intro') as SceneId).then(() => this.showTitle()); break;
      default: throw new Error(`No screen called ${name}`);
    }
    return this.screen();
  }
  /** Moves to a second of the level's written answer, paused. */
  jump(sec: number, which: 'gold' | 'ordinary' = 'gold') {
    if (!this.play) this.load(levelById('belts-2') ?? LEVELS[0]);
    const p = this.play!, log = p.answer(which); this.clearOver(); p.restart(); const s = p.session, t = Math.round(sec * TPS);
    for (const l of log) { if (l.tick > t) break; s.advance(l.tick - s.state.tick); s.order(l.cmd); }
    s.advance(t - s.state.tick); p.flow = 'pause';
    return s.state.bags.map((b) => `${b.phase} ${(b.x / SUB).toFixed(1)}`);
  }
}
