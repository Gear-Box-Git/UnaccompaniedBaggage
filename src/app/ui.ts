import { emit } from './bus';
import { h } from './dom';
import { icon, type IconId } from './icons';

/** Small pieces that every menu is made of. */
export const button = (text: string, f: () => void, o: { ic?: IconId; cls?: string; first?: boolean; sub?: string; label?: string; disabled?: boolean } = {}) =>
  h('button.big', { type: 'button', class: o.cls ?? 'white', 'data-first': o.first, 'aria-label': o.label, disabled: o.disabled, onclick: () => { emit('ui', 'press'); f(); } }, o.ic ? icon(o.ic) : null, h('span', null, text, o.sub ? h('small', null, o.sub) : null));

/** Text whose letters turn over one after another, like an old departures board. Screen readers get the plain text. */
export function flap(text: string, delay = 0): HTMLElement {
  return h('span.flap', null, h('span.sr', null, text), h('span', { 'aria-hidden': 'true' }, ...text.split(/(\s)/).map((w, i, all) => (/^\s$/.test(w) ? ' ' : h('span.word', null, ...[...w].map((c, j) => h('i', { style: `--d:${Math.min(900, delay + (all.slice(0, i).join('').length + j) * 22)}ms` }, c)))))));
}
export const goldTag = (on: boolean, rescue = false) => h('i.tag', { class: `${on ? 'on' : ''}${rescue ? ' rescue' : ''}` }, rescue ? icon('heart') : null);
/** Fades the edge of a list where there is more of it to scroll to. */
export function fades(el: HTMLElement): HTMLElement {
  const look = () => { el.classList.toggle('more-up', el.scrollTop > 4); el.classList.toggle('more-down', el.scrollHeight - el.scrollTop - el.clientHeight > 4); }, size = new ResizeObserver(look);
  size.observe(el); new MutationObserver(() => { size.disconnect(); size.observe(el); for (const c of el.children) size.observe(c); look(); }).observe(el, { childList: true });
  for (const c of el.children) size.observe(c);
  el.addEventListener('scroll', look, { passive: true }); return el;
}

export function slider(name: string, value: number, set: (v: number) => void): HTMLElement {
  const out = h('output', null, `${Math.round(value * 100)}%`), i = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(value * 100), 'aria-label': name });
  i.style.setProperty('--v', `${Math.round(value * 100)}%`);
  i.oninput = () => { const v = Number(i.value) / 100; out.textContent = `${i.value}%`; i.style.setProperty('--v', `${i.value}%`); set(v); };
  i.onchange = () => emit('ui', 'move');
  return h('div.field', null, h('span.name', null, name), h('div.slide', null, i, out));
}
export function choice<T>(name: string, note: string, options: [T, string][], value: T, set: (v: T) => void): HTMLElement {
  const all = options.map(([v, text]) => {
    const b = h('button.opt', { type: 'button', 'aria-pressed': String(v === value) }, text);
    b.onclick = () => { all.forEach((o) => o.setAttribute('aria-pressed', String(o === b))); emit('ui', 'press'); set(v); };
    return b;
  });
  return h('div.field', { role: 'group', 'aria-label': name }, h('span.name', null, name, note ? h('small', null, note) : null), h('div.opts', null, ...all));
}
export const panelHead = (title: string, back: () => void, right?: Node | null, backName = 'Back') =>
  h('header.head', null, h('button.back', { type: 'button', 'aria-label': backName, title: backName, onclick: () => { emit('ui', 'back'); back(); } }, icon('back')), h('h1', { tabindex: '-1' }, title), right ?? null);
