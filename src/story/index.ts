import { emit } from '../app/bus';
import { TPS, type SimEvent, type SimState } from '../sim/types';
import type { GameView } from '../render/view';
import { Stage, type Cue, type Scene, type Script } from './stage';
import { c01, inn, out } from './time';
import { intro } from './scenes/intro';
import { checkin } from './scenes/checkin';
import { belts } from './scenes/belts';
import { dutyfree } from './scenes/dutyfree';
import { wetfloor } from './scenes/wetfloor';
import { rooftop } from './scenes/rooftop';
import { ending } from './scenes/ending';
import { goldending } from './scenes/goldending';
/**
 * Wordless scenes. intro: Lost Property wakes up. One short scene after each area is first passed.
 * ending: the plane lands, arrivals. goldending: every single bag, all the way home.
 */
export const SCENES = ['intro', 'checkin', 'belts', 'dutyfree', 'wetfloor', 'rooftop', 'ending', 'goldending'] as const;
export type SceneId = (typeof SCENES)[number];
const SCRIPTS: Record<SceneId, Script> = { intro, checkin, belts, dutyfree, wetfloor, rooftop, ending, goldending };

/** A scene that can be drawn at any second, in any order. */
export class Player {
  readonly stage: Stage; readonly scene: Scene;
  constructor(readonly view: GameView, id: SceneId, readonly calm: boolean) {
    this.stage = new Stage(calm, view.scene.environment, view.opts.quality); this.scene = SCRIPTS[id](this.stage);
  }
  draw(t: number) {
    this.scene.frame(t); this.stage.camera.aspect = this.view.camera.aspect; this.stage.shoot(this.scene, t);
    this.view.renderScene(this.stage.scene, this.stage.camera);
  }
  /** How the picture is masked at t: 0 dark, 1 fully open, closing on (x, y). */
  mask(t: number): Mask {
    const { length, iris = {} } = this.scene, closing = t > length - 1.1, [x, y] = (closing ? iris.out : iris.in) ?? [0.5, 0.5];
    if (iris.soft) return { open: Math.min(c01(t / 0.9), c01((length - t - 0.15) / 1.5)), x, y, soft: true };
    return { open: Math.min(out(c01(t / 0.9)), 1 - inn(c01((t - length + 1.1) / 0.95))), x, y };
  }
  free() { this.stage.free(); }
}

const CSS = `.story{position:absolute;inset:0;pointer-events:auto;overflow:hidden;cursor:default}.story .mask{position:absolute;inset:0}.story .bar{position:absolute;left:0;right:0;height:6.5%;background:#1d1a26}
#ui .story button{position:absolute;right:24px;bottom:calc(6.5% + 16px);background:#1d1a26;color:#fff;font-weight:700;padding:10px 20px;border-radius:12px;opacity:.72}#ui .story button:hover,#ui .story button:focus-visible{opacity:1}`;

/** Plays a scene on the shared canvas; resolves when it ends or is skipped. `ui` is an empty layer for a skip button and letterbox. */
export async function playScene(view: GameView, ui: HTMLElement, id: SceneId, opts: { calm: boolean }): Promise<void> {
  const root = document.createElement('div'); root.className = 'story';
  root.innerHTML = `<style>${CSS}</style><div class="mask"></div><div class="bar" style="top:0"></div><div class="bar" style="bottom:0"></div><button type="button">Skip</button>`;
  const mask = root.querySelector('.mask') as HTMLElement, skip = root.querySelector('button')!;
  mask.style.background = '#1d1a26'; ui.append(root); 
  const player = new Player(view, id, opts.calm), { length, cues } = player.scene;
  view.renderer.compile(player.stage.scene, player.stage.camera);
  await new Promise<void>((done) => {
    let t = 0, last = performance.now(), left = 0, held = true, raf = 0; const due = cues.slice().sort((a, b) => a[0] - b[0]);
    const stop = () => { if (!left) left = performance.now(); };
    const key = (e: KeyboardEvent) => { if (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'PrintScreen'].includes(e.key) || /^(Audio|Media|Volume|F\d)/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); stop(); };
    const click = (e: Event) => { e.stopPropagation(); stop(); };
    window.addEventListener('keydown', key, true); root.addEventListener('pointerdown', click);
    skip.onclick = click;
    const frame = (now: number) => {
      t += Math.min(0.25, Math.max(0, now - last) / 1000); last = now;
      // A button still held from the menu must be let go before it can skip.
      const down = [...(navigator.getGamepads?.() ?? [])].some((g) => g?.buttons.some((b) => b.pressed)); if (down && !held) stop(); held = down;
      const quit = left ? 1 - c01((now - left) / 260) : 1;
      while (due.length && due[0][0] <= t) say(due.shift()!, player, t);
      player.draw(Math.min(t, length)); paintMask(mask, player.mask(t), quit, opts.calm);
      emit('flow', { state: asState(player, t), mode: 'play', secondsLeft: 999, done: false });
      if (t >= length || quit <= 0) { window.removeEventListener('keydown', key, true); cancelAnimationFrame(raf); return done(); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
  root.remove(); player.free();
}

function asState(p: Player, t: number): SimState { return { tick: Math.floor(t * TPS), bags: p.stage.cast.asBags(), blocks: [], doors: [], dogs: [], shelf: {} as SimState['shelf'], over: null }; }
function say([, what]: Cue, p: Player, t: number) {
  if ('music' in what) return emit('music', what.music);
  const state = asState(p, t), b = state.bags.find((q) => q.kind === (what.bag ?? 'regular')) ?? state.bags[0], e: SimEvent = { type: what.sound, tick: state.tick, bag: b?.id ?? 0, x: b?.x ?? 0, y: b?.y ?? 0, value: what.value };
  emit('sim', { events: [e], state });
}
interface Mask { open: number; x: number; y: number; soft?: boolean }
export function paintMask(el: HTMLElement, m: Mask, quit = 1, calm = false) {
  if (calm || m.soft || quit < 1) { el.style.background = '#1d1a26'; el.style.opacity = String(1 - Math.min(m.open, quit)); return; }
  el.style.opacity = '1';
  el.style.background = m.open >= 1 ? 'none' : m.open <= 0 ? '#1d1a26' : `radial-gradient(circle at ${m.x * 100}% ${m.y * 100}%, transparent ${m.open * 72}vmax, #1d1a26 calc(${m.open * 72}vmax + 2px))`;
}
