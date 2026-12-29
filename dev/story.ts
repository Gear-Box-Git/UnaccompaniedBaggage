/**
 * Looks at story scenes. ?scene=intro&t=6.5 shows one frame (left and right keys step), &play plays it,
 * &sheet=8 or &sheet=1.2,3,4.5 draws a contact sheet, &calm for reduced motion.
 */
import '../src/ui/style.css';
import { GameView } from '../src/render/view';
import { on } from '../src/app/bus';
import { paintMask, playScene, Player, type SceneId } from '../src/story/index';

const q = new URLSearchParams(location.search), id = (q.get('scene') ?? 'intro') as SceneId, calm = q.has('calm');
await document.fonts.load('800 20px "Rubik Variable"');
const canvas = document.getElementById('stage') as HTMLCanvasElement, ui = document.getElementById('ui')!, w = window as unknown as { ub: unknown };
if (q.has('sheet')) canvas.style.cssText = 'width:640px;height:360px';
const view = new GameView(canvas); view.setOptions({ calm, quality: (q.get('quality') ?? 'medium') as 'medium' }); view.resize();
if (q.has('sheet')) {
  const p = new Player(view, id, calm), want = q.get('sheet')!, L = p.scene.length, n = Number(want) || 8;
  const ts = want.includes(',') ? want.split(',').map(Number) : Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * L);
  const cols = Number(q.get('cols') ?? (ts.length > 4 ? 3 : 2)), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = cols * 644; c.height = Math.ceil(ts.length / cols) * 364;
  let calls = 0;
  ts.forEach((t, i) => { p.draw(t); calls = Math.max(calls, view.renderer.info.render.calls); const x = (i % cols) * 644, y = Math.floor(i / cols) * 364; g.drawImage(canvas, x, y, 640, 360); g.fillStyle = '#1d1a26'; g.fillRect(x, y, 62, 24); g.fillStyle = '#fff'; g.font = '700 16px Arial'; g.fillText(t.toFixed(1), x + 8, y + 17); });
  c.style.cssText = 'position:fixed;left:0;top:0'; document.body.append(c); p.free();
  w.ub = { calls, triangles: view.renderer.info.render.triangles, left: { ...view.renderer.info.memory } };
} else if (q.has('play')) {
  const heard: string[] = []; on('music', (m) => heard.push(m)); on('sim', (e) => heard.push(e.events[0].type)); w.ub = { heard, done: false, view };
  void playScene(view, ui, id, { calm }).then(() => Object.assign(w.ub as object, { done: true, left: { ...view.renderer.info.memory } }));
} else {
  const p = new Player(view, id, calm), m = document.createElement('div'); m.style.cssText = 'position:absolute;inset:0'; ui.append(m); let t = Number(q.get('t') ?? 0);
  const show = () => { p.draw(t); paintMask(m, p.mask(t), 1, calm); document.title = `${id} ${t.toFixed(2)}`; };
  window.onkeydown = (e) => { const d = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0; if (d) { t = Math.max(0, t + d * (e.shiftKey ? 10 : 1)); show(); } }; window.onresize = show; show(); w.ub = { p, jump(s: number) { t = s; show(); } };
}
