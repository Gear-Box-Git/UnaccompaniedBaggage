import '../src/ui/style.css';
import { openEditor } from '../src/editor';
import { GameView } from '../src/render/view';
import { compileLevel, parseLevel } from '../src/sim/level';
import { runScript } from '../src/sim/script';
import type { LevelDef } from '../src/sim/types';

/** The editor with a make-believe game around it: levels in localStorage, and tests that end when window.bench.end is called. */
const KEY = 'bench-levels', view = new GameView(document.getElementById('stage') as HTMLCanvasElement), ui = document.getElementById('ui')!;
if (new URLSearchParams(location.search).has('low')) {
  // For driving it by script on a machine without a graphics card: plain picture, twice a second.
  view.setOptions({ quality: 'low' });
  const draw = view.renderer.render.bind(view.renderer); let last = 0, on = false;
  view.renderer.render = (s, c) => {
    // A picture can take several passes: let through all of them or none.
    if (!on && performance.now() - last > 500) { on = true; queueMicrotask(() => { on = false; last = performance.now(); }); }
    if (on) draw(s, c);
  };
}
const bench = { view, tested: null as LevelDef | null, exits: 0, end: (_: { passed: boolean; gold: boolean }) => {}, run: (lines: string[]) => { const r = runScript(compileLevel(bench.tested!), lines); return { passed: r.passed, gold: r.gold, problem: r.problem }; } };
(window as unknown as { bench: typeof bench }).bench = bench;
const open = () => openEditor({
  view, ui,
  load: () => { try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[]).flatMap((r) => parseLevel(r).level ?? []); } catch { return []; } },
  save: (l) => localStorage.setItem(KEY, JSON.stringify(l)),
  test: (l) => new Promise((done) => { bench.tested = l; ui.textContent = 'Testing'; bench.end = (r) => { ui.textContent = ''; done(r); }; }),
  exit: () => { bench.exits++; ui.textContent = 'Left the editor'; },
});
void document.fonts.load('800 20px "Rubik Variable"').then(open);
