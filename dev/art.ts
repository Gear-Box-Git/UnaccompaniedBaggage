/** Art bench: any level at any second, line-ups of items and bags, big crowds. Not shipped. */
import { compileLevel, type Level } from '../src/sim/level';
import { parseScript, runScript } from '../src/sim/script';
import { Session } from '../src/sim/session';
import { bankAt } from '../src/sim/sim';
import { BAG_COLOURS, BAG_KINDS, ITEM_KINDS, SUB, type BagKind, type Dir, type ItemKind, type LevelDef, type SimEvent } from '../src/sim/types';
import { GameView } from '../src/render/view';
import { SAMPLES } from './samples';

const files = import.meta.glob('../levels/*.json', { eager: true, import: 'default' }) as Record<string, LevelDef>;
const levels = [...SAMPLES, ...Object.values(files)];
await document.fonts.load('800 20px "Rubik Variable"');
const view = new GameView(document.getElementById('stage') as HTMLCanvasElement);
let L: Level, s: Session, playing = false, custom: ((dt: number, now: number) => void) | null = null, hold: ((now: number) => void) | null = null, clock = 0;
const fresh = (id: string) => {
  const d = levels.find((l) => l.id === id); if (!d) throw new Error(`No level ${id}`);
  custom = null; hold = null; view.crowd.marks.clear(); L = compileLevel(d); s = new Session(L); view.load(L, d.area === 'hold' ? 'Straps' : 'Gate 7'); view.clearPreview();
};
const ub = {
  view, levels: levels.map((l) => l.id), get s() { return s; },
  /** Level at a second of its written answer (or of nothing at all). */
  show(id: string, sec = 0, which: 'gold' | 'ordinary' = 'gold', run = 0) {
    fresh(id); const sol = L.def.solutions?.[which] ?? [], log = sol.length ? runScript(L, sol).log : []; void parseScript;
    for (const l of log) { if (l.tick > sec * 60) break; s.advance(l.tick - s.state.tick); s.order(l.cmd); }
    s.advance(Math.round(sec * 60) - s.state.tick);
    if (run) { const ev: SimEvent[] = []; for (let i = 0; i < run; i++) { ev.length = 0; s.advance(1, ev); view.react(ev, (k) => s.state.bags[k]); view.render(s.state, 1 / 60, clock += 1 / 60, 1, bankAt(L, s.state.tick) / 1000); } }
  },
  /** Every item on one kind of bag, all packed or all open. */
  lineup(kind: BagKind = 'regular', open = false, dir: Dir = 1, id = 'x-flat', age = 60) {
    fresh(id); s.advance(1); const S = s.state;
    const row = S.bags[0]; S.bags = ITEM_KINDS.map((k, i) => ({ ...row, id: i, kind, colour: BAG_COLOURS[i % 8], phase: 'walk', x: (2 + i * (L.w - 4) / 8) * SUB, y: L.hatch.y, items: kind === 'trunk' ? [k, ITEM_KINDS[(i + 4) % 9]] : [k], open, openDir: dir, openFor: open ? age : 0, dir }));
  },
  kinds(state: 'walk' | 'open' | 'sulk' | 'frozen' | 'fall' | 'dizzy' = 'walk') {
    fresh('x-flat'); s.advance(1); const S = s.state, row = S.bags[0];
    S.bags = Array.from({ length: 8 }, (_, i) => ({ ...row, id: i, kind: BAG_KINDS[i % 4], colour: BAG_COLOURS[i], phase: state === 'fall' ? 'air' : 'walk', vy: state === 'fall' ? -100 : 0, peak: L.hatch.y + 3500, x: (2 + i * 2.5) * SUB, y: L.hatch.y + (state === 'fall' ? 1200 : 0), items: state === 'open' || state === 'sulk' ? [ITEM_KINDS[i]] as ItemKind[] : [], open: state === 'open' || state === 'sulk', openDir: i % 2 ? 1 : -1, openFor: state === 'sulk' ? 900 : 40, frozen: state === 'frozen' ? 200 : 0, dir: 1 }));
    if (state === 'dizzy') hold = () => S.bags.forEach((b) => view.crowd.dizzy(b.id));
  },
  /** Sixty bags on two floors, `part` of them carrying something and some open. */
  crowd(n = 60) {
    fresh('x-crowd'); s.advance(1); const S = s.state, row = S.bags[0];
    S.bags = Array.from({ length: n }, (_, i) => ({ ...row, id: i, kind: BAG_KINDS[i % 7 === 3 ? 1 : i % 9 === 4 ? 2 : i % 11 === 5 ? 3 : 0], colour: BAG_COLOURS[i % 8], phase: 'walk', x: (1 + ((i * 0.9) % 26)) * SUB, y: i % 2 ? 7000 : 3000, dir: i % 3 ? 1 : -1, items: i % 2 ? [ITEM_KINDS[i % 9]] : [], open: i % 6 === 1, openFor: 60, openDir: 1 }));
  },
  /** Preview of an item from the first bag that is out. */
  preview(id: string, sec: number, bag: number, item: ItemKind, dir: Dir) {
    ub.show(id, sec); const b = s.state.bags[bag - 1]; hold = () => { view.crowd.marks.clear(); view.crowd.marks.set(b.id, 0xffd21f); view.preview(s.state, b, dir, [item]); };
  },
  at(id: string, sec: number, bag: number, x: number, y: number) { ub.show(id, sec); Object.assign(s.state.bags[bag - 1], { x: x * SUB, y: y * SUB, phase: 'walk' }); },
  async title() { const { TitleScene } = await import('../src/render/title'); const t = new TitleScene(view); custom = (dt, now) => t.update(dt, now); },
  play(on = true) { playing = on; },
  tick(n: number) { for (let i = 0; i < n; i++) { clock += 1 / 60; frameOnce(1 / 60); } },
  opts(o: object) { view.setOptions(o); },
};
let carry = 0;
function frameOnce(dt: number) {
  if (custom) return custom(dt, clock);
  if (!s) return;
  if (playing) { carry += dt * 60; const ev: SimEvent[] = []; s.advance(Math.floor(carry), ev); carry %= 1; view.react(ev, (k) => s.state.bags[k]); }
  hold?.(clock);
  view.render(s.state, dt, clock, playing ? 1 : 0, bankAt(L, s.state.tick) / 1000);
}
ub.show('belts-2', 7.6);
let last = performance.now();
const loop = (t: number) => { const dt = Math.min(0.1, (t - last) / 1000); last = t; clock += dt; frameOnce(dt); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
const bar = document.getElementById('bar')!;
if (new URLSearchParams(location.search).has('bar')) for (const [n, f] of [...levels.map((l) => [l.id, () => ub.show(l.id, 6)] as const), ['packed', () => ub.lineup()], ['open', () => ub.lineup('regular', true)], ['crowd', () => ub.crowd()], ['title', () => ub.title()], ['play', () => ub.play(!playing)]] as const) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; bar.append(b); }
(window as unknown as { ub: unknown }).ub = ub;
Object.assign(ub, {
  /** Runs a level on from a second in steps, for looking at a motion frame by frame. */
  async strip(id: string, sec: number, every: number, n: number, crop: [number, number, number, number]) {
    ub.show(id, sec); const all = runScript(L, L.def.solutions!.gold).log, out = document.createElement('canvas'), g = out.getContext('2d')!; out.width = crop[2] * n; out.height = crop[3]; const hold0 = custom; custom = () => {};
    for (let i = 0; i < n; i++) { for (let k = 0; k < every; k++) { const ev: SimEvent[] = []; for (const l of all) if (l.tick === s.state.tick && !s.log.includes(l) && l.tick > sec * 60) s.order(l.cmd, ev); s.advance(1, ev); view.react(ev, (q) => s.state.bags[q]); view.render(s.state, 1 / 60, clock += 1 / 60, 1, 0); } g.drawImage(view.canvas, crop[0], crop[1], crop[2], crop[3], i * crop[2], 0, crop[2], crop[3]); }
    custom = hold0; out.style.cssText = 'position:fixed;left:0;top:0;max-width:100%;height:auto;z-index:5'; document.body.append(out); setTimeout(() => out.remove(), 8000);
  },
});
