import { h } from '../app/dom';
import { AREA_INFO } from '../levels';
import { itemIcons, itemName } from '../render/icons';
import { BAG_HEX } from '../render/palette';
import { THEMES } from '../render/themes';
import { LIMITS } from '../sim/level';
import { AREAS, BAG_COLOURS, BAG_KINDS, ITEM_KINDS, type BagKind, type LevelDef } from '../sim/types';
import { MAX_STEPS, addBag, boxOf, canAdd, moveBag, moveThing, removeBag, setShelf, sizeOf, sizeThing, sortSteps, things, type Panel, type Ref, type Side } from './model';
import { bagPicture, hex, icon, type IconName } from './pictures';
import type { Editor } from './editor';

export const BAG_NAMES: Record<BagKind, string> = { regular: 'Regular', little: 'Little one', briefcase: 'Briefcase', trunk: 'Trunk' };
const show = (n: number) => String(Math.round(n * 100) / 100);

/** A labelled number with minus and plus buttons. `key` lets the focus find its way back after a redraw. */
function stepper(key: string, label: string, value: number, o: { min: number; max: number; step: number; unit?: string; whole?: boolean }, set: (v: number) => void) {
  const put = (v: number) => set(Math.round(Math.max(o.min, Math.min(o.max, o.whole ? Math.round(v) : v)) * 1000) / 1000);
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${label}${o.unit ? `, ${o.unit}` : ''}`, 'data-k': `${key}-n`, value: show(value),
    onchange: () => { const v = Number(input.value.trim().replace(',', '.')); if (input.value.trim() !== '' && Number.isFinite(v)) put(v); input.value = show(value); },
    onkeydown: (e: KeyboardEvent) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); put(value + (e.key === 'ArrowUp' ? o.step : -o.step)); } } });
  const button = (d: 1 | -1) => h('button', { type: 'button', 'data-k': `${key}${d}`, 'aria-label': `${label}: ${d > 0 ? 'more' : 'less'}`, 'aria-disabled': (d > 0 ? value >= o.max : value <= o.min) && 'true', onclick: () => put(value + d * o.step) }, icon(d > 0 ? 'plus' : 'minus'));
  return h('div.ed-step', null, h('span', null, label), h('div', null, button(-1), input, button(1)), h('small', null, o.unit ?? ''));
}
/** A row of buttons where one is chosen. */
function choice<V extends string | number>(key: string, label: string, value: V, options: { v: V; text: string; icon?: IconName }[], set: (v: V) => void) {
  return h('div.ed-choice', { role: 'group', 'aria-label': label }, h('span', null, label), h('div', null, options.map((o) => h('button', { type: 'button', 'data-k': `${key}-${o.v}`, 'aria-pressed': o.v === value ? 'true' : 'false', onclick: () => set(o.v) }, o.icon && icon(o.icon), o.text))));
}
const heading = (t: string) => h('h3', null, t);
const act = (key: string, name: IconName, text: string, onclick: () => void, cls = '') => h('button.ed-btn', { type: 'button', class: cls, 'data-k': key, onclick }, icon(name), text);
const small = (key: string, name: IconName, label: string, onclick: () => void, off = false) => h('button.ed-ico', { type: 'button', 'data-k': key, 'aria-label': label, title: label, 'aria-disabled': off && 'true', onclick: () => { if (!off) onclick(); } }, icon(name));

export const PANELS: { id: Panel; name: string; icon: IconName }[] = [{ id: 'thing', name: 'Things', icon: 'crate' }, { id: 'bags', name: 'Bags', icon: 'bag' }, { id: 'shelf', name: 'Shelf', icon: 'shelf' }, { id: 'level', name: 'Level', icon: 'gear' }];
export function panelBody(ed: Editor, p: Panel): HTMLElement[] {
  return p === 'thing' ? (ed.sel ? thing(ed, ed.sel) : allThings(ed)) : p === 'bags' ? bags(ed) : p === 'shelf' ? shelf(ed) : level(ed);
}

function allThings(ed: Editor) {
  const d = ed.doc.def;
  return [h('p', null, 'Click something on the map to change it, or choose it here.'), h('div.ed-list', null, things(d).map((t) => h('button.ed-btn', { type: 'button', 'data-k': `t-${t.kind}-${t.i}`, onclick: () => ed.select(t) }, icon(t.kind === 'block' ? d.blocks![t.i].kind : t.kind), ed.nameOf(t)))),
    h('p', null, 'To add something, choose it on the left and click the map.')];
}

function thing(ed: Editor, ref: Ref) {
  const d = ed.doc.def, { w: W, h: H } = sizeOf(d), out: HTMLElement[] = [], b = boxOf(d, ref), i = ref.i;
  const set = (fn: (d: LevelDef) => void) => ed.edit(fn), move = (x: number, y: number) => set((d) => moveThing(d, ref, x, y));
  out.push(h('div.ed-title', null, h('h2', null, icon(ref.kind === 'block' ? d.blocks![i].kind : ref.kind), ed.nameOf(ref)), small('t-close', 'cross', 'Done with this', () => ed.select(null))));
  const across = (x: number, y: number) => stepper('x', 'Across', x, { min: 0, max: W, step: 0.5 }, (v) => move(v, y)), up = (x: number, y: number, step = 1) => stepper('y', 'Up', y, { min: 0, max: H, step }, (v) => move(x, v));
  switch (ref.kind) {
    case 'hatch': out.push(choice('dir', 'Bags walk', d.hatch.dir, [{ v: -1, text: 'Left', icon: 'left' }, { v: 1, text: 'Right', icon: 'right' }], (v) => set((d) => { d.hatch.dir = v; })),
      stepper('int', 'Between bags', d.hatch.interval, { min: 0.25, max: 30, step: 0.25, unit: 'seconds' }, (v) => set((d) => { d.hatch.interval = v; })), across(d.hatch.x, d.hatch.y), up(d.hatch.x, d.hatch.y)); break;
    case 'gate': out.push(h('p', null, 'Bags who reach this are home.'), across(d.gate.x, d.gate.y)); break;
    case 'block': { const o = d.blocks![i]; out.push(h('p', null, o.kind === 'trolley' ? 'A wall from the side, a step from above. Magnets roll it.' : 'A wall from the side, a step from above. Slides when the plane banks.'), choice('kind', 'Kind', o.kind, [{ v: 'trolley', text: 'Trolley', icon: 'trolley' }, { v: 'crate', text: 'Crate', icon: 'crate' }], (v) => set((d) => { d.blocks![i].kind = v; })), across(o.x, o.y)); break; }
    case 'door': { const o = d.doors![i]; out.push(h('p', null, 'Opens while a magnet is pointed at it.'), across(o.x, o.y), up(o.x, o.y), stepper('h', 'Height', o.h, { min: 1, max: H - o.y, step: 1, whole: true }, (v) => set((d) => { d.doors![i].h = v; }))); break; }
    case 'dog': { const o = d.dogs![i]; out.push(h('p', null, 'Sleeps until an alarm clock wakes him, then takes a bag back to the hatch.'), across(o.x, o.y)); break; }
    case 'wind': {
      const o = d.winds![i], v = Math.abs(o.v);
      out.push(h('p', null, 'Pushes umbrellas, balloons and ducks.'), choice('wd', 'Blows', o.v < 0 ? -1 : 1, [{ v: -1, text: 'Left', icon: 'left' }, { v: 1, text: 'Right', icon: 'right' }], (s) => set((d) => { d.winds![i].v = s * (v || 1); })),
        stepper('v', 'Strength', v, { min: 0, max: 4, step: 0.25 }, (n) => set((d) => { d.winds![i].v = o.v < 0 ? -n : n; })),
        stepper('on', 'Blows for', o.on, { min: 0.5, max: 900, step: 0.5, unit: 'seconds' }, (n) => set((d) => { d.winds![i].on = n; })), stepper('off', 'Rests for', o.off, { min: 0, max: 900, step: 0.5, unit: 'seconds' }, (n) => set((d) => { d.winds![i].off = n; })), stepper('of', 'First gust at', o.offset ?? 0, { min: 0, max: 900, step: 0.5, unit: 'seconds' }, (n) => set((d) => { d.winds![i].offset = n; })),
        ...region(ed, ref)); break;
    }
    case 'water': {
      const o = d.water![i], c = o.current ?? 0;
      out.push(stepper('sf', 'Surface', o.surface, { min: b.y + 0.2, max: H, step: 0.1, unit: 'units up' }, (n) => set((d) => { d.water![i].surface = n; })),
        choice('cd', 'Flows', Math.sign(c), [{ v: -1, text: 'Left', icon: 'left' }, { v: 0, text: 'Still' }, { v: 1, text: 'Right', icon: 'right' }], (s) => set((d) => { if (s) d.water![i].current = s * (Math.abs(c) || 0.5); else delete d.water![i].current; })));
      if (c) out.push(stepper('cu', 'Flow speed', Math.abs(c), { min: 0.1, max: 3, step: 0.1 }, (n) => set((d) => { d.water![i].current = Math.sign(c) * n; })));
      const rise = o.rise ?? [], edit = (fn: (r: NonNullable<typeof o.rise>) => void) => set((d) => { const r = (d.water![i].rise ??= []); fn(r); sortSteps(r); if (!r.length) delete d.water![i].rise; });
      out.push(heading('Rising and falling'), ...rise.map((s, j) => h('div.ed-row', null, stepper(`rt${j}`, 'By second', s.t, { min: 0, max: 900, step: 1 }, (n) => edit((r) => { r[j].t = n; })), stepper(`rs${j}`, 'Surface', s.surface, { min: 0, max: H, step: 0.1 }, (n) => edit((r) => { r[j].surface = n; })), small(`rx${j}`, 'cross', `Remove step ${j + 1}`, () => edit((r) => { r.splice(j, 1); })))));
      if (rise.length < MAX_STEPS) out.push(act('r+', 'plus', 'Add a change', () => edit((r) => { const l = r.at(-1); r.push({ t: Math.min(900, (l?.t ?? 0) + 10), surface: Math.min(H, (l?.surface ?? o.surface) + 1) }); })));
      out.push(...region(ed, ref, true));
    }
  }
  if (ref.kind !== 'hatch' && ref.kind !== 'gate') out.push(h('div.ed-pair', null, canAdd(d, ref.kind) && act('t-copy', 'copy', 'Copy', () => ed.copySelected()), act('t-bin', 'bin', 'Remove', () => ed.removeSelected(), 'hot')));
  return out;
}
function region(ed: Editor, ref: Ref, pool = false) {
  const { w: W, h: H } = sizeOf(ed.doc.def), b = boxOf(ed.doc.def, ref), size = (hx: number, hy: number, x: number, y: number) => ed.edit((d) => sizeThing(d, ref, hx, hy, x, y));
  const across = stepper('x', 'Across', b.x, { min: 0, max: W, step: 0.5 }, (v) => ed.edit((d) => moveThing(d, ref, v, b.y))), wide = stepper('w', 'Width', b.w, { min: 0.5, max: W - b.x, step: 0.5 }, (v) => size(1, 0, b.x + v, 0));
  return [heading('Place and size'), across, wide, ...(pool ? [stepper('bt', 'Bottom', b.y, { min: 0, max: Math.max(0, b.y + b.h - 0.5), step: 0.5 }, (v) => size(0, -1, 0, v))] : [stepper('y', 'Up', b.y, { min: 0, max: H, step: 0.5 }, (v) => ed.edit((d) => moveThing(d, ref, b.x, v))), stepper('h', 'Height', b.h, { min: 0.5, max: H - b.y, step: 0.5 }, (v) => size(0, 1, 0, b.y + v))])];
}

function bags(ed: Editor) {
  const d = ed.doc.def, n = d.bags.length, on = Math.min(ed.bag, n - 1);
  return [h('p', null, n ? 'They leave the hatch from the top of this list down.' : 'Nobody is flying yet.'), needed(ed),
    h('div.ed-bags', { role: 'list' }, d.bags.map((b, i) => {
      const colour = b.colour ?? BAG_COLOURS[i % BAG_COLOURS.length], name = `Bag ${i + 1}, ${colour} ${BAG_NAMES[b.kind]}`;
      return h('div.ed-bagrow', { role: 'listitem', class: i === on ? 'on' : '' },
        h('button.ed-pick', { type: 'button', 'data-k': `b-${i}`, 'aria-label': name, 'aria-expanded': i === on ? 'true' : 'false', onclick: () => { ed.bag = i === on ? -1 : i; ed.redraw(); } }, h('span.num', null, String(i + 1)), bagPicture(b.kind, colour), BAG_NAMES[b.kind]),
        small(`bu-${i}`, 'up', `Move bag ${i + 1} earlier`, () => { ed.bag = i - 1; ed.focusKey = `bu-${i - 1}`; ed.edit((d) => moveBag(d, i, i - 1)); }, i === 0), small(`bd-${i}`, 'down', `Move bag ${i + 1} later`, () => { ed.bag = i + 1; ed.focusKey = `bd-${i + 1}`; ed.edit((d) => moveBag(d, i, i + 1)); }, i === n - 1), small(`bx-${i}`, 'cross', `Remove bag ${i + 1}`, () => ed.edit((d) => removeBag(d, i))),
        i === on && h('div.ed-more', null, h('div.ed-kinds', { role: 'group', 'aria-label': 'Kind' }, BAG_KINDS.map((k) => h('button', { type: 'button', 'data-k': `bk-${k}`, title: BAG_NAMES[k], 'aria-label': BAG_NAMES[k], 'aria-pressed': k === b.kind ? 'true' : 'false', onclick: () => ed.edit((d) => { d.bags[i].kind = k; }) }, bagPicture(k, colour)))),
          h('div.ed-dots', { role: 'group', 'aria-label': 'Colour' }, BAG_COLOURS.map((c) => h('button', { type: 'button', 'data-k': `bc-${c}`, title: c, 'aria-label': c, 'aria-pressed': c === colour ? 'true' : 'false', style: `background:${hex(BAG_HEX[c])}`, onclick: () => ed.edit((d) => { d.bags[i].colour = c; }) }, c === colour && icon('tick'))))));
    })),
    n < LIMITS.maxBags ? h('div.ed-add', { role: 'group', 'aria-label': 'Add a bag' }, heading('Add a bag'), h('div.ed-kinds', null, BAG_KINDS.map((k) => h('button', { type: 'button', 'data-k': `ba-${k}`, onclick: () => { ed.bag = n; ed.edit((d) => addBag(d, { kind: k, colour: BAG_COLOURS[n % BAG_COLOURS.length] })); } }, bagPicture(k, BAG_COLOURS[n % BAG_COLOURS.length]), h('span', null, BAG_NAMES[k]))))) : h('p', null, 'Sixty bags is a full flight.')];
}
const needed = (ed: Editor) => { const d = ed.doc.def, n = d.bags.length; return stepper('need', 'Needed home', d.need, { min: 1, max: Math.max(1, n), step: 1, unit: `of ${n}`, whole: true }, (v) => ed.edit((d) => { d.need = v; })); };

function shelf(ed: Editor) {
  const d = ed.doc.def, pics = itemIcons();
  return [h('p', null, 'What the player can pack, and how many of each.'), h('div.ed-shelf', null, ITEM_KINDS.map((k) => {
    const s = stepper(`s-${k}`, itemName(k), d.shelf[k] ?? 0, { min: 0, max: LIMITS.maxItems, step: 1, whole: true }, (v) => ed.edit((d) => setShelf(d, k, v)));
    s.prepend(h('img', { src: pics[k], alt: '' })); if (!d.shelf[k]) s.classList.add('none'); return s;
  }))];
}

const TILTS = [{ v: -1, text: 'Left side low' }, { v: -0.5, text: 'A bit left' }, { v: 0, text: 'Level' }, { v: 0.5, text: 'A bit right' }, { v: 1, text: 'Right side low' }];
function level(ed: Editor) {
  const d = ed.doc.def, { w, h: H } = sizeOf(d), out: HTMLElement[] = [];
  const name = h('input', { type: 'text', maxlength: 60, 'data-k': 'name', autocomplete: 'off', oninput: () => ed.type((d) => { d.name = name.value; }, 'name'), onblur: () => ed.settle() }); name.value = d.name;
  out.push(h('label.ed-field', null, 'Name', name));
  out.push(heading('Where it is'), h('div.ed-areas', { role: 'group', 'aria-label': 'Where it is' }, AREAS.map((a) => h('button', { type: 'button', 'data-k': `a-${a}`, 'aria-pressed': a === d.area ? 'true' : 'false', style: `--a:${hex(THEMES[a].wall)};--b:${hex(THEMES[a].beam)};--c:${hex(THEMES[a].floor)}`, onclick: () => ed.edit((d) => { d.area = a; }) }, h('i'), AREA_INFO[a].name))));
  out.push(stepper('time', 'Clock', d.time, { min: 10, max: 900, step: 5, unit: 'seconds' }, (v) => ed.edit((d) => { d.time = v; })), needed(ed));
  const side = (s: Side, label: string) => h('div.ed-side', { role: 'group', 'aria-label': label }, h('span', null, label), small(`z-${s}-`, 'minus', `Cut one from the ${s}`, () => ed.resize(s, -1)), small(`z-${s}+`, 'plus', `Add one on the ${s}`, () => ed.resize(s, 1)));
  out.push(heading(`Map size: ${w} by ${H}`), h('div.ed-sides', null, side('left', 'Left'), side('right', 'Right'), side('top', 'Top'), side('bottom', 'Bottom')));
  out.push(heading('Hints, from a nudge to nearly the answer'));
  for (let i = 0; i < 3; i++) { const t = h('textarea', { rows: 2, maxlength: LIMITS.maxText, 'data-k': `hint${i}`, 'aria-label': `Hint ${i + 1}`, placeholder: ['Look at...', 'Try...', 'First, ... then ...'][i], oninput: () => ed.type((d) => { const l = [0, 1, 2].map((j) => (j === i ? t.value : d.hints?.[j] ?? '')); while (l.length && !l.at(-1)!.trim()) l.pop(); if (l.length) d.hints = l; else delete d.hints; }, `hint${i}`), onblur: () => ed.settle() }); t.value = d.hints?.[i] ?? ''; out.push(h('label.ed-field', null, `Hint ${i + 1}`, t)); }
  const banks = d.banks ?? [], edit = (fn: (b: NonNullable<LevelDef['banks']>) => void) => ed.edit((d) => { const b = (d.banks ??= []); fn(b); sortSteps(b); if (!b.length) delete d.banks; });
  out.push(heading('The floor tips'), h('p', null, banks.length ? 'Bags speed up downhill. Crates and trolleys slide.' : 'Make the plane bank, so that floors slope for a while.'), ...banks.map((s, j) => {
    const sel = h('select', { 'aria-label': `Tilt ${j + 1}`, 'data-k': `kv${j}`, onchange: () => edit((b) => { b[j].v = Number(sel.value); }) }, (TILTS.some((t) => t.v === s.v) ? TILTS : [...TILTS, { v: s.v, text: `${show(s.v)} of a tilt` }]).map((t) => h('option', { value: t.v, selected: t.v === s.v }, t.text)));
    return h('div.ed-row', null, stepper(`kt${j}`, 'At second', s.t, { min: 0, max: 900, step: 1 }, (n) => edit((b) => { b[j].t = n; })), sel, small(`kx${j}`, 'cross', `Remove tilt ${j + 1}`, () => edit((b) => { b.splice(j, 1); })));
  }));
  if (banks.length < MAX_STEPS) out.push(act('k+', 'plus', 'Add a tilt', () => edit((b) => { const l = b.at(-1); b.push({ t: Math.min(900, (l?.t ?? 0) + 10), v: l ? (l.v > 0 ? -1 : l.v < 0 ? 0 : 1) : 1 }); })));
  return out;
}
