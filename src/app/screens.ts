import { AREAS, BAG_COLOURS, TPS, type AreaId, type BagColour, type LevelDef } from '../sim/types';
import { AREA_INFO, levelsOf } from '../levels';
import { SCENES, type SceneId } from '../story';
import { STICKERS, stickerIcon } from '../render/stickers';
import { emit } from './bus';
import { CREDITS } from './credits';
import { clock, h, plural } from './dom';
import { bagPic, icon } from './icons';
import { STATUS_TEXT, type Progress } from './progress';
import { portrait } from './portraits';
import type { Saves } from './save';
import type { Session } from '../sim/session';
import { button, fades, flap, goldTag, panelHead } from './ui';

const LOGO: [string, BagColour][] = [['B', 'blue'], ['A', 'red'], ['G', 'yellow'], ['G', 'teal'], ['A', 'pink'], ['G', 'orange'], ['E', 'purple']];
/** The name, with BAGGAGE spelt by seven bags on the march. */
export const logo = () => h('h1.logo', { 'aria-label': 'Unaccompanied Baggage' }, h('span.un', { 'aria-hidden': 'true' }, 'Unaccompanied'), h('span.bags', { 'aria-hidden': 'true' }, ...LOGO.map(([letter, c], i) => { const b = bagPic(c, 'regular', { letter, walk: true }); b.style.setProperty('--i', String(i)); return b; })));

export interface TitleActions { play(): void; departures(): void; two(): void; editor(): void; stickers(): void; settings(): void; credits(): void; quit: (() => void) | null }
export function titleScreen(o: { started: boolean; resume: LevelDef | null; fresh: boolean; on: TitleActions }): HTMLElement {
  const small = (text: string, ic: Parameters<typeof icon>[0], f: () => void, dot = false) => h('button.item', { type: 'button', onclick: () => { emit('ui', 'press'); f(); } }, icon(ic), h('span', null, text), dot ? h('i.dot', { role: 'img', 'aria-label': 'new' }) : null);
  return h('main.title', null, logo(), h('nav', { 'aria-label': 'Main menu' },
    button(o.started ? 'Continue' : 'Play', o.on.play, { cls: 'gold huge', first: true, ic: 'play', sub: o.started ? o.resume?.name : undefined }),
    o.started ? small('Departures', 'plane', o.on.departures) : null, small('Two players', 'two', o.on.two), small('Level editor', 'editor', o.on.editor), small('Stickers', 'sticker', o.on.stickers, o.fresh), small('Settings', 'gear', o.on.settings), small('Credits', 'heart', o.on.credits), o.on.quit ? small('Quit', 'quit', o.on.quit) : null));
}

export function boardScreen(p: Progress, two: boolean, pick: (a: AreaId) => void, back: () => void, last: AreaId | undefined): HTMLElement {
  const note = h('p.note', { role: 'status' }), focusOn = last && p.open(last) ? last : [...AREAS].reverse().find((a) => p.open(a))!;
  const rows = AREAS.map((a, i) => {
    const s = p.status(a), n = p.count(a), open = p.open(a), normal = p.normal(a), rescue = p.rescue(a), saves = p.isGold, from = AREAS[i - 1];
    const b = h('button.row', { type: 'button', class: open ? s : `shut ${s}`, 'data-first': a === focusOn, 'aria-label': `${AREA_INFO[a].name}, ${p.passes(a)} of ${n} passed, ${STATUS_TEXT[s]}, ${plural(normal.filter((l) => saves(l)).length, 'gold tag')}` },
      h('b.c1', null, flap(AREA_INFO[a].name, i * 60)), h('b.c2', null, flap(`${p.passes(a)} of ${n}`, i * 60 + 120)), h('b.c3', null, flap(STATUS_TEXT[s], i * 60 + 200)),
      h('span.c4', { 'aria-hidden': 'true' }, ...(normal.length ? normal.map((l) => goldTag(saves(l))) : Array.from({ length: n }, () => goldTag(false))), rescue ? goldTag(saves(rescue), true) : null));
    b.onclick = () => {
      if (open) { emit('ui', 'press'); pick(a); return; }
      emit('ui', 'deny'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
      note.textContent = p.open(from) ? `${AREA_INFO[a].name} opens after ${plural(p.needed(from), 'more flight')} from ${AREA_INFO[from].name}.` : `${AREA_INFO[a].name} opens later. One gate at a time.`;
    };
    return b;
  });
  return h('main.board.panel', null, panelHead(two ? 'Departures for two' : 'Departures', back, h('span.golds', null, `Gold tags: ${p.gold} of ${p.total}`)), h('div.rows', null, ...rows), note);
}

export function areaScreen(p: Progress, saves: Saves, a: AreaId, pick: (l: LevelDef) => void, back: () => void): HTMLElement {
  const list = levelsOf(a), note = h('p.note', { role: 'status' }), firstNew = list.find((l) => p.playable(l) && !saves.best(l.id).passed) ?? list[0];
  const rows = list.map((l, i) => {
    const b = saves.best(l.id), open = p.playable(l), text = b.passed ? 'Boarded' : open ? 'Now boarding' : 'Gate closed';
    const el = h('button.row', { type: 'button', class: `level ${b.passed ? 'boarded' : open ? 'open' : 'shut'}`, 'data-first': l === firstNew, 'aria-label': `${l.rescue ? 'Rescue: ' : ''}${l.name}, ${b.home ? `best ${b.home} of ${l.bags.length} home, ` : ''}${text}${b.gold ? ', gold tag' : ''}` },
      h('b.c0', null, l.rescue ? icon('heart') : String(i + 1)), h('b.c1', null, flap(l.name, i * 50)), h('b.c2', null, flap(b.home ? `${b.home} of ${l.bags.length}` : `${l.bags.length} bags`, i * 50 + 100)), h('b.c3', null, flap(text, i * 50 + 160)), h('span.c5', null, b.passed ? clock(b.gold ? b.goldTime : b.time) : l.rescue ? 'Rescue' : ''), h('span.c4', { 'aria-hidden': 'true' }, goldTag(b.gold, l.rescue)));
    el.onclick = () => {
      if (open) { emit('ui', 'press'); pick(l); return; }
      emit('ui', 'deny'); el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); note.textContent = `The rescue flight opens after ${plural(p.needed(a), 'more pass', 'more passes')} here.`;
    };
    return el;
  });
  return h('main.board.panel', null, panelHead(AREA_INFO[a].name, back, h('span.golds', null, AREA_INFO[a].gate)), h('div.rows', null, ...rows, list.length ? null : h('p.empty', null, 'No flights from here yet.')), note);
}

export interface ResultActions { next: (() => void) | null; save(): void; hold(): void; again(): void; leave(): void; watch: (() => void) | null; leaveName: string }
/** Hold to rewind; a quick press goes back to just before things went wrong. */
function rewindButton(text: string, cls: string, on: ResultActions, first: boolean): HTMLElement {
  let t = 0; const b = h('button.big', { type: 'button', class: cls, 'data-first': first }, icon('rewind'), h('span', null, text), h('kbd', { 'data-act': 'rewind' }));
  b.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); t = window.setTimeout(() => { t = 0; on.hold(); }, 220); };
  b.onpointerup = () => { if (t) { clearTimeout(t); t = 0; on.save(); } }; b.onpointerleave = b.onpointercancel = () => { if (t) { clearTimeout(t); t = 0; } };
  b.onclick = (e) => { if (e.detail === 0) on.save(); };
  return b;
}
export function resultsScreen(s: Session, news: { faster: boolean; lines: string[]; /** Enough flights from here have been flown, so there is time to look back. */ areaDone: boolean }, on: ResultActions): HTMLElement {
  const { bags } = s.state, n = bags.length, left = n - s.home, secs = bags.reduce((t, b) => (b.phase === 'home' ? Math.max(t, b.doneAt) : t), 0) / TPS, home = bags.filter((b) => b.phase === 'home').sort((a, b) => a.doneAt - b.doneAt);
  const parade = h('div.parade', { 'aria-hidden': 'true', style: `--n:${Math.min(20, n)}` }, ...[...home, ...bags.filter((b) => b.phase !== 'home')].slice(0, 20).map((b, i) => { const g = b.phase !== 'home', p = portrait({ colour: b.colour, kind: b.kind, mood: g ? 'sad' : 'happy' }); if (g) p.classList.add('left'); p.style.setProperty('--i', String(i)); return p; }));
  const save = s.gold ? null : on.next && !news.areaDone ? 'white' : 'gold', next = on.next ? button('Next flight', on.next, { cls: save === 'gold' ? 'white' : 'gold', ic: 'next', first: save !== 'gold' }) : null, rescue = save ? rewindButton(left === 1 ? 'Save the last bag' : 'Save the rest', save, on, save === 'gold') : null;
  return h('section.panel.results', { role: 'dialog', 'aria-modal': 'true', class: s.gold ? 'gold' : '', 'aria-label': s.gold ? 'Everyone is home' : 'Passed' },
    s.gold ? h('div.bigtag', { 'aria-hidden': 'true' }, h('span', null, 'All', h('br'), 'home')) : h('div.bigtag.empty', null, h('span', null, `All ${n} home earns gold`)),
    h('h1', { tabindex: '-1' }, s.gold ? 'Everyone is home!' : 'And they are off!'),
    h('p.sum', null, s.gold ? 'A gold tag for all of you.' : `${s.home} of ${n} home. ${left === 1 ? 'One is still waiting for a lift.' : `${left} are still waiting for a lift.`}`), parade,
    h('p.facts', null, h('span', null, 'Time ', h('b.num', null, clock(secs))), news.faster ? h('span.new', null, 'Your quickest yet') : null, ...news.lines.map((l) => h('span.new', null, l))),
    h('div.acts', null, next, rescue, button('Again', on.again, { ic: 'restart' }), on.watch ? button('Watch', on.watch, { ic: 'eye', label: 'Watch it done' }) : null, button(on.leaveName, on.leave, { ic: 'plane' })));
}
export function missedScreen(s: Session, need: number, hold: boolean, on: ResultActions): HTMLElement {
  const { bags } = s.state, n = bags.length, more = need - s.home, late = bags.filter((b) => b.phase !== 'home').slice(0, 7);
  return h('section.panel.results.missed', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Missed flight' }, h('div.napping', { 'aria-hidden': 'true' }, ...late.map((b, i) => portrait({ colour: b.colour, kind: b.kind, mood: i % 2 ? 'sulky' : 'sleepy' }))),
    h('h1', { tabindex: '-1' }, hold ? 'Down we go without them' : 'The flight left without us'), h('p.sum', null, `${s.home} of ${n} made it. You needed ${more} more. Everyone else is safe in Lost Property.`),
    h('div.acts', null, rewindButton('Hold to rewind', 'gold', on, true), button('Start again', on.again, { ic: 'restart' }), on.watch ? button('Watch', on.watch, { ic: 'eye', label: 'Watch it done' }) : null, button(on.leaveName, on.leave, { ic: 'plane' })), h('p.note', null, 'Let go when it looks right, and try something else.'));
}

export function pauseScreen(name: string, area: string, on: { resume(): void; again(): void; hints(): void; settings(): void; leave(): void; leaveName: string }, controls: [string, string][]): HTMLElement {
  return h('section.panel.pause', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' }, h('div.half', null, h('h1', { tabindex: '-1' }, name), h('p.sum', null, area),
    button('Carry on', on.resume, { cls: 'gold', ic: 'play', first: true }), button('Start again', on.again, { ic: 'restart' }), button('Hints', on.hints, { ic: 'hint' }), button('Settings', on.settings, { ic: 'gear' }), button(on.leaveName, on.leave, { ic: 'plane' })),
  h('div.half.how', null, h('h2', null, 'How to'), howTo(controls)));
}
export const howTo = (controls: [string, string][]) => h('dl', null, ...controls.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));

export function hintScreen(l: LevelDef, shown: number, answer: 'now' | 'later' | 'never', /** Closing this lets time run on. */ runs: boolean, on: { more(): void; watch(): void; close(): void }): HTMLElement {
  const all = l.hints ?? [], left = all.length - shown, canWatch = answer === 'now';
  return h('section.panel.hints', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Hints' }, h('h1', { tabindex: '-1' }, 'Hints'),
    all.length ? h('ol', null, ...all.map((t, i) => h('li', { class: i < shown ? 'on' : '' }, i < shown ? t : i === shown ? 'Ready when you are' : ''))) : h('p.sum', null, 'No hints for this flight.'),
    h('div.acts', null, left > 0 ? button(shown ? 'One more' : 'Show the first', on.more, { cls: 'gold', ic: 'hint', first: true }) : null, canWatch ? button('Watch it done', on.watch, { ic: 'eye' }) : null, button('Back to it', on.close, { ic: runs ? 'play' : 'back', first: left <= 0, cls: left > 0 ? 'white' : 'gold' })),
    all.length && !canWatch ? h('p.note', null, answer === 'later' ? 'Hints are free. After the last one you can watch it done.' : 'Hints are free.') : null);
}

export function stickersScreen(saves: Saves, gold: number, back: () => void, changed: () => void): HTMLElement {
  let colour: BagColour = 'blue'; const { worn } = saves.data, name = h('p.note', { role: 'status' });
  const bags = h('div.wardrobe', { role: 'group', 'aria-label': 'Bags' }), grid = h('div.stickers', { role: 'group', 'aria-label': 'Stickers' });
  const has = (id: string) => (STICKERS.find((s) => s.id === id)?.gold ?? 999) <= gold;
  const draw = (keep = false) => {
    const focused = keep ? (document.activeElement as HTMLElement | null)?.dataset.key : undefined;
    bags.replaceChildren(...BAG_COLOURS.map((c) => { const id = worn[c], on = id && has(id) ? STICKERS.find((s) => s.id === id) : undefined, b = h('button.wear', { type: 'button', 'data-key': c, 'aria-pressed': String(c === colour), 'aria-label': `The ${c} bag${on ? `, wearing ${on.name}` : ''}` }, bagPic(c), on ? h('img', { src: stickerIcon(on.id), alt: '' }) : null); b.onclick = () => { colour = c; emit('ui', 'move'); draw(true); }; return b; }));
    grid.replaceChildren(...STICKERS.map((s) => {
      const ok = has(s.id), on = worn[colour] === s.id, b = h('button.sticker', { type: 'button', 'data-key': s.id, class: ok ? '' : 'shut', 'aria-pressed': String(ok && on), 'aria-label': ok ? s.name : `${s.name}, needs ${plural(s.gold, 'gold tag')}` }, h('img', { src: stickerIcon(s.id), alt: '' }), h('small', null, ok ? s.name : [icon('tag'), String(s.gold)]));
      b.onclick = () => {
        if (!ok) { emit('ui', 'deny'); name.textContent = `${s.name} arrives with ${plural(s.gold, 'gold tag')}. You have ${gold}.`; return; }
        if (on) delete worn[colour]; else worn[colour] = s.id;
        emit('ui', on ? 'back' : 'star'); name.textContent = on ? `The ${colour} bag took it off.` : `The ${colour} bag loves it.`; saves.write(); changed(); draw(true);
      };
      return b;
    }));
    if (focused) [...bags.children, ...grid.children].find((e): e is HTMLElement => e instanceof HTMLElement && e.dataset.key === focused)?.focus();
  };
  draw(); (bags.firstElementChild as HTMLElement).dataset.first = '';
  name.textContent = gold ? 'Choose a bag, then a sticker.' : 'Bring everyone home on a flight to earn your first sticker.';
  return h('main.panel.sheet.stickerbook', null, panelHead('Stickers', back, h('span.golds', null, `Gold tags: ${gold}`)), fades(h('div.scroll', null, bags, grid)), name);
}

const SCENE_NAMES: Record<SceneId, string> = { intro: 'Lost Property', checkin: 'Through check-in', belts: 'Off the belts', dutyfree: 'Past the shops', wetfloor: 'Out of the water', rooftop: 'Up to the plane', ending: 'Arrivals', goldending: 'Every single bag' };
export function creditsScreen(seen: SceneId[], watch: (s: SceneId) => void, back: () => void): HTMLElement {
  return h('main.panel.sheet.credits', null, panelHead('Credits', back), fades(h('div.scroll', { tabindex: '0', 'aria-label': 'Credits' }, h('div.cols', null,
    h('div', null, h('p.lead', null, 'Unaccompanied Baggage'), ...CREDITS.made.map((t) => h('p', null, t)), h('h2', null, 'With thanks to'), h('ul.libs', null, ...CREDITS.others.map((o) => h('li', null, h('b', null, o.name), ` ${o.what}`, h('small', null, `${o.by}. ${o.licence}.`)))), h('p', null, CREDITS.thanks)),
    h('div', null, h('h2', null, 'Watch again'), h('div.scenes', null, ...SCENES.map((s) => { const ok = seen.includes(s); return h('button.item', { type: 'button', disabled: !ok, onclick: () => { emit('ui', 'press'); watch(s); } }, icon(ok ? 'film' : 'lock'), h('span', null, ok ? SCENE_NAMES[s] : 'Not seen yet')); })))))));
}
export function confirmScreen(title: string, text: string, yes: string, no: string, f: () => void, close: () => void): HTMLElement {
  return h('section.panel.confirm', { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title }, h('h1', { tabindex: '-1' }, title), h('p.sum', null, text), h('div.acts', null, button(no, close, { cls: 'white', first: true }), button(yes, () => { close(); f(); }, { cls: 'hot' })));
}
