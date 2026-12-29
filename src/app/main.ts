import '../ui/style.css';
import { compileLevel, importLevel } from '../sim/level';
import { GameView } from '../render/view';
import { Hud } from './hud';
import { Play } from './play';
import raw from '../../levels/belts-2.json';

await document.fonts.load('800 20px "Rubik Variable"');
const canvas = document.getElementById('stage') as HTMLCanvasElement, ui = document.getElementById('ui')!;
const view = new GameView(canvas), L = compileLevel(importLevel(JSON.stringify(raw)).level!);
view.load(L);
const play = new Play(L, view), hud = new Hud(play, ui);
window.addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); play.togglePause(); } if (e.code === 'KeyR') play.holdRewind(true); if (e.code === 'KeyF') play.fast = !play.fast; });
window.addEventListener('keyup', (e) => { if (e.code === 'KeyR') play.holdRewind(false); });
let last = performance.now();
const frame = (t: number) => { const dt = Math.min(0.25, (t - last) / 1000); last = t; play.frame(dt, t / 1000); hud.update(t / 1000); requestAnimationFrame(frame); };
requestAnimationFrame(frame);
(window as unknown as { ub: unknown }).ub = { play, view, hud };
import { runScript } from '../sim/script';
/** For tests and screenshots: jump to a second of the written answer. */
Object.assign((window as unknown as { ub: object }).ub, { jump(sec: number, which: 'gold' | 'ordinary' = 'gold') {
  const log = runScript(L, L.def.solutions![which]).log; play.restart(); const s = play.session;
  for (const l of log) { if (l.tick > sec * 60) break; s.advance(l.tick - s.state.tick); s.order(l.cmd); }
  s.advance(sec * 60 - s.state.tick); play.flow = 'pause';
} });
