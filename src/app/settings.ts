import { ACTIONS, PAD_ACTIONS, actionName, bind, defaultBindings, padName, type ActionId, type Side } from './bindings';
import { emit } from './bus';
import { h } from './dom';
import { icon } from './icons';
import type { Input } from './input';
import type { Saves, Settings } from './save';
import { button, choice, fades, panelHead, slider } from './ui';

const TABS = [['sound', 'Sound'], ['look', 'Picture'], ['play', 'Playing'], ['keys', 'Controls'], ['save', 'Progress']] as const;
type Tab = (typeof TABS)[number][0];
export interface SettingsHost { saves: Saves; input: Input; changed(k: keyof Settings): void; confirmErase(): void; back(): void }

export function settingsScreen(host: SettingsHost, tab: Tab = 'sound'): HTMLElement {
  const s = host.saves.data.settings, body = fades(h('div.scroll')), set = <K extends keyof Settings>(k: K, v: Settings[K]) => { s[k] = v; host.saves.write(); host.changed(k); };
  const auto: [Settings['calm'], string][] = [['auto', 'Same as device'], ['on', 'On'], ['off', 'Off']];
  const tabs = TABS.map(([id, name]) => { const b = h('button.opt', { type: 'button', role: 'tab', 'data-first': id === tab }, name); b.onclick = () => { emit('ui', 'move'); show(id); }; return [id, b] as const; });
  const show = (t: Tab) => {
    host.input.capture = null; tabs.forEach(([id, b]) => b.setAttribute('aria-selected', String(id === t))); body.scrollTop = 0;
    if (t === 'sound') body.replaceChildren(slider('Everything', s.master, (v) => set('master', v)), slider('Music', s.music, (v) => set('music', v)), slider('Effects', s.effects, (v) => set('effects', v)), slider('Footsteps', s.steps, (v) => set('steps', v)));
    if (t === 'look') {
      const full = () => !!document.fullscreenElement;
      body.replaceChildren(choice<Settings['textSize']>('Text size', '', [[1, 'Normal'], [1.2, 'Large'], [1.45, 'Largest']], s.textSize, (v) => set('textSize', v)), choice('High contrast', 'Stronger edges and darker panels', auto, s.contrast, (v) => set('contrast', v)), choice('Less movement', 'No shaking, bouncing or swaying', auto, s.calm, (v) => set('calm', v)), choice<Settings['quality']>('Picture quality', 'Lower it if things feel slow', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], s.quality, (v) => set('quality', v)),
        document.fullscreenEnabled ? choice('Fullscreen', '', [[true, 'On'], [false, 'Off']], full(), (v) => { void (v ? document.documentElement.requestFullscreen() : full() ? document.exitFullscreen() : Promise.resolve()).catch(() => {}); }) : '');
    }
    if (t === 'play') body.replaceChildren(choice('Flight clock', 'Off: the flight waits as long as you need', [[true, 'On'], [false, 'Off']], s.clock, (v) => set('clock', v)), choice<Settings['rewind']>('Rewind', 'Hold the control down, or press once to start and once to stop', [['hold', 'Hold'], ['toggle', 'Press']], s.rewind, (v) => set('rewind', v)));
    if (t === 'keys') body.replaceChildren(keysTable(host));
    if (t === 'save') body.replaceChildren(h('p.lead', null, host.saves.remembers ? 'Everything is saved on this device as you play.' : 'This browser is not letting the game save, so progress lasts until you close it.'), h('div.acts', null, button('Erase progress', host.confirmErase, { cls: 'hot' })), h('p', null, 'Only passes, gold tags and stickers go. Settings and your own levels are kept, half-built ones too.'));
  };
  const el = h('main.panel.sheet.settings', null, panelHead('Settings', () => { host.input.capture = null; host.back(); }), h('div.tabs', { role: 'tablist' }, ...tabs.map(([, b]) => b)), body);
  show(tab);
  return el;
}

const GROUPS: [string, string][] = [['bags', 'Bags'], ['shelf', 'Shelf'], ['time', 'Time and view'], ['two', 'Player 2 on the same keyboard']];
/** Every action with its key and pad button. Press one, then press what it should be. */
function keysTable({ saves, input, changed }: SettingsHost): HTMLElement {
  const b = saves.data.settings.bindings, note = h('p.note.sticky', { role: 'status' }, 'Choose one, then press the new key or button.'), cells: { el: HTMLButtonElement; a: ActionId; side: Side }[] = [];
  const name = (side: Side, code: string | undefined) => (!code ? '' : side === 'keys' ? input.keyLabel(code) : padName(code, input.padStyle()));
  const draw = () => cells.forEach((c) => { const n = name(c.side, b[c.side][c.a]); c.el.textContent = n; c.el.classList.remove('wait'); c.el.setAttribute('aria-label', `${actionName(c.a)}: ${n}. Change`); });
  const cell = (a: ActionId, side: Side) => {
    const el = h('button.key', { type: 'button' });
    el.onclick = () => {
      draw(); el.classList.add('wait'); el.textContent = side === 'keys' ? 'Press a key' : 'Press a button'; emit('ui', 'press');
      note.textContent = `${actionName(a)}: press the new ${side === 'keys' ? 'key. Esc' : 'button. Esc or Start'} keeps the old one.`;
      // The press that opened this must not be taken as the answer.
      window.setTimeout(() => { input.capture = (from, code) => {
        if (code === 'Escape' || (from === 'pad' && code === 'b9')) { input.capture = null; draw(); note.textContent = 'Nothing changed.'; return; }
        if (from !== side) { note.textContent = side === 'keys' ? 'That is a pad button. Press a key.' : 'That is a key. Press a pad button, or Esc.'; return; }
        const r = bind(b, side, a, code);
        if (r === 'no') { note.textContent = `${name(side, code)} is kept for menus. Try another.`; emit('ui', 'deny'); return; }
        input.capture = null; saves.write(); changed('bindings'); draw(); emit('ui', 'star');
        note.textContent = r ? `Done. ${name(side, code)} was "${actionName(r)}", which now has ${name(side, b[side][r])}.` : `Done. ${actionName(a)} is ${name(side, code)}.`;
      }; }, 0);
    };
    cells.push({ el, a, side });
    return el;
  };
  const table = h('div.keys', null, ...GROUPS.flatMap(([g, title]) => [h('h2', null, title), ...ACTIONS.filter((a) => a.group === g).map((a) => h('div.bindrow', null, h('span', null, a.name), cell(a.id, 'keys'), PAD_ACTIONS.includes(a.id) ? cell(a.id, 'pad') : h('span')))]));
  draw();
  return h('div', null, h('div.keyhead', null, note, h('button.item', { type: 'button', onclick: () => { Object.assign(b, defaultBindings()); saves.write(); changed('bindings'); draw(); emit('ui', 'back'); note.textContent = 'Back to how they started.'; } }, icon('restart'), h('span', null, 'Reset controls'))), table);
}
