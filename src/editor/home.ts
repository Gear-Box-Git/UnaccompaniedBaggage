import { h } from '../app/dom';
import { AREA_INFO, LEVELS, levelsOf } from '../levels';
import { LIMITS, parseLevel } from '../sim/level';
import { AREAS, type LevelDef } from '../sim/types';
import { MAX_LEVELS, type Library } from './library';
import { copyLevel, exportText, fileName, freshName, takeIn } from './model';
import { icon, thumbnail, type IconName } from './pictures';
import { SHAPES, fromShape } from './shapes';

type Kids = (Node | string | false | null | undefined)[];
/** A box in the middle of the screen. The browser keeps the focus inside, and Escape closes it. */
export function dialog(title: string, ...kids: Kids): HTMLDialogElement {
  const back = document.activeElement as HTMLElement | null, d: HTMLDialogElement = h('dialog.ed-dialog', { 'aria-label': title }, h('div.ed-title', null, h('h2', null, title), h('button.ed-ico', { type: 'button', 'aria-label': 'Close', onclick: () => d.close() }, icon('cross'))), ...kids);
  d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus(); });
  d.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(d); d.showModal();
  return d;
}

/** The list of levels the player has made, and everything that can be done with a whole level. */
export class Home {
  private root = h('div.ed-home'); private list = h('div.ed-cards'); private msg = h('div.ed-toast', { role: 'status' }); private timer = 0; private drop = h('div.ed-drop', { hidden: true }, 'Let go to import');
  constructor(private readonly ui: HTMLElement, /** The picture behind, blurred while the list is up. */ private readonly canvas: HTMLElement, private readonly lib: Library, private readonly go: { edit(def: LevelDef): void; exit(): void }) {
    this.root.append(h('header', null, this.big('back', 'Back', () => go.exit()), h('h1', null, 'My levels'), h('span.ed-gap'), this.big('into', 'Import', () => this.importDialog()), this.big('plus', 'New level', () => this.newDialog(), 'gold')), this.list, this.drop, this.msg);
  }
  private big(name: IconName, text: string, onclick: () => void, cls = '') { return h('button.big', { type: 'button', class: cls, onclick }, icon(name), text); }
  show(focusId = '') {
    this.ui.append(this.root); this.draw(); this.canvas.classList.add('soft');
    window.addEventListener('paste', this.onPaste); window.addEventListener('keydown', this.onKey);
    for (const t of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) window.addEventListener(t, this.onDrag);
    (this.root.querySelector<HTMLElement>(focusId ? `[data-id="${CSS.escape(focusId)}"] .ed-open` : '.ed-open') ?? this.root.querySelector<HTMLElement>('.ed-none .big'))?.focus({ preventScroll: !focusId });
  }
  hide() {
    window.removeEventListener('paste', this.onPaste); window.removeEventListener('keydown', this.onKey);
    for (const t of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) window.removeEventListener(t, this.onDrag);
    this.root.remove(); this.canvas.classList.remove('soft');
  }
  private say(text: string) { this.msg.textContent = text; this.msg.classList.add('show'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.msg.classList.remove('show'), 3500); }
  private kept(ok: boolean, text = '') { if (!ok) this.say('This could not be saved. Export your levels to keep them safe.'); else if (text) this.say(text); this.draw(); }
  private room() { if (this.lib.full) this.say(`You have ${MAX_LEVELS} levels, which is as many as fit. Delete one first.`); return !this.lib.full; }

  private draw() {
    const { levels } = this.lib;
    this.list.replaceChildren(...(levels.length ? levels.map((l) => this.card(l)) : [h('div.ed-none', null, h('h2', null, 'Nothing here yet'), h('p', null, 'Build a level of your own, or bring in one that somebody sent you.'), h('p', null, 'You can also drop a level file anywhere on this page.'), this.big('plus', 'Make your first level', () => this.newDialog(), 'gold'))]));
  }
  private card({ id }: LevelDef) {
    // Looked up when pressed, because a level can be renamed while its card is showing.
    const now = () => this.lib.get(id)!, l = now(), ok = parseLevel(l).level !== null, title = h('h2', null, l.name.trim() || 'No name yet');
    const tool = (name: IconName, text: string, onclick: () => void) => h('button.ed-ico', { type: 'button', title: text, 'aria-label': `${text}: ${l.name}`, onclick }, icon(name));
    return h('article.ed-card', { 'data-id': id },
      h('button.ed-open', { type: 'button', 'aria-label': `Open ${l.name}`, onclick: () => this.go.edit(now()) }, thumbnail(l), this.lib.isSolved(l) && h('span.ed-badge', null, icon('tag'), 'All home')),
      title, h('p', null, `${AREA_INFO[l.area].name}. ${l.bags.length} ${l.bags.length === 1 ? 'bag' : 'bags'}, needs ${l.need}.${ok ? '' : ' Not finished.'}`),
      h('div.ed-acts', null, h('button.ed-btn', { type: 'button', onclick: () => this.go.edit(now()) }, 'Open'), tool('pen', 'Rename', () => this.rename(now(), title)),
        tool('copy', 'Duplicate', () => { if (this.room()) this.kept(this.lib.put(copyLevel(now(), this.lib.newId(), freshName(now().name, this.lib.names), true)), 'Copied.'); }), tool('out', 'Export', () => this.exportLevel(now())), tool('bin', 'Delete', () => this.remove(now()))));
  }
  private rename(l: LevelDef, title: HTMLElement) {
    const input = h('input', { type: 'text', maxlength: 60, 'aria-label': 'New name' }); input.value = l.name; let done = false;
    const end = (keep: boolean) => {
      if (done) return; done = true;
      const name = keep && input.value.trim() || l.name; title.textContent = name || 'No name yet';
      if (name !== l.name && !this.lib.swap({ ...l, name })) this.say('This could not be saved.');
    };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); end(e.key === 'Enter'); title.parentElement?.querySelector<HTMLElement>('[title="Rename"]')?.focus(); };
    input.onblur = () => end(true); title.replaceChildren(input); input.focus(); input.select();
  }
  private remove(l: LevelDef) {
    const d = dialog('Delete this level?', h('p', null, `"${l.name}" will be gone for good.`), h('div.ed-pair', null, this.big('back', 'Keep it', () => d.close()), this.big('bin', 'Delete', () => { d.close(); this.kept(this.lib.remove(l.id), 'Deleted.'); this.root.querySelector<HTMLElement>('.ed-open, .ed-none .big')?.focus(); }, 'hot')));
    d.querySelector<HTMLElement>('.big')!.focus();
  }

  private newDialog() {
    if (!this.room()) return;
    const start = (def: LevelDef) => { d.close(); this.lib.put(def); this.go.edit(def); };
    const from = h('select', { 'aria-label': 'Level to copy' }, AREAS.filter((a) => levelsOf(a).length).map((a) => { const g = h('optgroup', { label: AREA_INFO[a].name }); g.append(...levelsOf(a).map((l) => h('option', { value: l.id }, l.name))); return g; }));
    const d = dialog('Start from', h('div.ed-shapes', null, ...SHAPES.map((s) => h('button', { type: 'button', onclick: () => start(fromShape(s, this.lib.newId(), freshName('My level', this.lib.names))) }, thumbnail({ ...s.def }, 220, 124), h('b', null, s.name), h('span', null, s.about)))),
      LEVELS.length > 0 && h('div.ed-from', null, h('label', null, 'Or a copy of', from), h('button.ed-btn', { type: 'button', onclick: () => { const l = LEVELS.find((x) => x.id === from.value); if (l) start(copyLevel(l, this.lib.newId(), freshName(l.name, this.lib.names), false)); } }, icon('copy'), 'Copy it')));
    d.querySelector<HTMLElement>('.ed-shapes button')!.focus();
  }

  /* ---- files ---- */
  exportLevel(l: LevelDef) {
    const text = exportText(l); if (!text) { this.say('Open this level and fix what is wrong first.'); return; }
    const note = h('p', { role: 'status' }, 'Send the file to a friend, or copy the text and paste it to them.'), area = h('textarea', { rows: 5, readonly: true, 'aria-label': 'Level as text' }); area.value = text;
    dialog('Export', h('p', null, l.name), h('div.ed-pair', null,
      this.big('out', 'Download', () => { const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = h('a', { href: url, download: fileName(l) }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); note.textContent = `Saved as ${fileName(l)}.`; }, 'gold'),
      this.big('copy', 'Copy text', async () => {
        try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste it anywhere.'; } catch { area.focus(); area.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } note.textContent = ok ? 'Copied. Paste it anywhere.' : 'Press Ctrl+C to copy the text below.'; }
      })), note, area);
  }
  private importDialog() {
    if (!this.room()) return;
    const area = h('textarea', { rows: 6, 'aria-label': 'Paste a level here', placeholder: 'Paste a level here', spellcheck: 'false' }), errors = h('ul.ed-errors', { role: 'alert' });
    const file = h('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, onchange: async () => { const f = file.files?.[0]; file.value = ''; if (f) take(await this.read(f)); } });
    const take = (text: string | null) => { const bad = this.accept(text); if (!bad) d.close(); else errors.replaceChildren(...bad.map((e) => h('li', null, e))); };
    const d = dialog('Import a level', h('p', null, 'Choose a level file, drop one on the page, or paste the text.'), this.big('into', 'Choose a file', () => file.click(), 'gold'), file, area, errors, this.big('tick', 'Import this text', () => take(area.value)));
  }
  /** A file's text, or null if it is far too big to bother opening. */
  private async read(f: File): Promise<string | null> { if (f.size > LIMITS.maxBytes * 4) return null; try { return await f.text(); } catch { return ''; } }
  /** Adds a level from text. Returns what was wrong with it, if anything. */
  private accept(text: string | null): string[] | null {
    if (this.lib.full) return [`You have ${MAX_LEVELS} levels, which is as many as fit. Delete one first.`];
    if (text === null) return ['This file is too big to be a level.'];
    const p = takeIn(text, this.lib.ids); if (!p.level) return p.errors.slice(0, 5);
    this.kept(this.lib.put(p.level), `"${p.level.name}" is in your levels.`); this.root.querySelector<HTMLElement>('.ed-open')?.focus();
    return null;
  }
  private receive(text: string | null) { const bad = this.accept(text); if (bad) dialog('That did not work', h('ul.ed-errors', null, bad.map((e) => h('li', null, e)))); }
  private onPaste = (e: ClipboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || document.querySelector('dialog[open]')) return;
    const text = e.clipboardData?.getData('text/plain'); if (text) { e.preventDefault(); this.receive(text); }
  };
  private onDrag = (e: DragEvent) => {
    e.preventDefault();
    if (e.type === 'dragleave') { if (!e.relatedTarget) this.drop.hidden = true; return; }
    this.drop.hidden = e.type === 'drop'; if (e.type !== 'drop') return;
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    const f = e.dataTransfer?.files[0]; if (f) void this.read(f).then((t) => this.receive(t)); else { const t = e.dataTransfer?.getData('text/plain'); if (t) this.receive(t); }
  };
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); this.go.exit(); } };
}
