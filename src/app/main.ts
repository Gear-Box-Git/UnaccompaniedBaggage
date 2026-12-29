import '../ui/style.css';
import { LEVELS } from '../levels';
import { readyPortraits } from './portraits';
import { Shell } from './shell';

/** `?test` skips scenes, curtains and pausing in the background, for automated checks. */
const testing = new URLSearchParams(location.search).has('test'), canvas = document.getElementById('stage') as HTMLCanvasElement, ui = document.getElementById('ui')!;
try {
  await Promise.race([Promise.all([document.fonts.load('800 20px "Rubik Variable"'), document.fonts.load('900 20px "Rubik Variable"')]), new Promise((r) => setTimeout(r, 4000))]);
  const shell = new Shell(canvas, ui, testing); readyPortraits();
  // The first picture can take a few seconds to prepare. The words go once it is on the screen.
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('wait')?.remove()));
  (window as unknown as { ub: unknown }).ub = {
    screen: () => shell.screen(), go: (s: string, arg?: string) => shell.go(s, arg), jump: (t: number, w?: 'gold' | 'ordinary') => shell.jump(t, w),
    load: shell.load.bind(shell), shell, levels: () => LEVELS.map((l) => l.id), get play() { return shell.play; }, get hud() { return shell.hud; }, view: shell.view,
  };
} catch (e) {
  console.error(e); document.getElementById('wait')?.remove();
  const p = document.createElement('p'); p.className = 'sorry'; p.setAttribute('role', 'alert');
  p.textContent = 'The picture could not start. This game needs a browser with WebGL 2 switched on.'; ui.append(p);
}
