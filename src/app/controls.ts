import { inPlay, slotsFree } from '../sim/sim';
import type { ItemKind } from '../sim/types';
import type { Doing } from './bindings';
import { emit } from './bus';
import type { Actor, Play } from './play';

export interface ControlHost { hint(): void; menu(): void; toggleRewind(): boolean; say(text: string, bag?: number): void }

function pickUp(play: Play, a: Actor, k: ItemKind | null) {
  a.held = k; a.at = null; a.aim = 0; emit('ui', k ? 'grab' : 'drop');
  const b = play.state.bags[a.bag];
  if (k && (!b || !inPlay(b))) play.cycle(a, 1, (q) => slotsFree(q) > 0);
}
function give(play: Play, a: Actor, k: ItemKind) {
  if (a.bag < 0) { pickUp(play, a, k); return; }
  if (play.pack(a.bag, k)) a.held = null;
}

/** What keys and pad buttons do in a level. Opening happens on letting go, so holding shows where it would reach. */
export function doAction(play: Play, a: Actor, act: Doing, down: boolean, pad: boolean, host: ControlHost): boolean {
  if (!down) {
    if (act === 'openLeft' || act === 'openRight') { const d = act === 'openLeft' ? -1 : 1; if (a.aim === d) { a.aim = 0; play.flick(a.bag, d); } } else if (act === 'rewind') { if (!host.toggleRewind()) play.holdRewind(false); } else if (act === 'fast' && pad) play.fast = false;
    return true;
  }
  const n = /^item(\d)$/.exec(act);
  if (n) { const k = play.shelf[Number(n[1]) - 1]; if (!k || play.spare(k, a) < 1) { emit('ui', 'deny'); if (k) host.say('None left on the shelf.'); } else give(play, a, k); return true; }
  switch (act) {
    case 'left': play.steer(a, -1, 0); break;
    case 'right': play.steer(a, 1, 0); break;
    case 'up': play.steer(a, 0, 1); break;
    case 'down': play.steer(a, 0, -1); break;
    case 'openLeft': case 'openRight': {
      const b = play.state.bags[a.bag], d = act === 'openLeft' ? -1 : 1;
      if (!b) { play.cycle(a, 1, (q) => q.items.length > 0); break; }
      if (b.items.length) { a.aim = d; a.at = null; } else play.flick(a.bag, d);
      break;
    }
    case 'close': if (a.aim) a.aim = 0; else if (a.held) pickUp(play, a, null); else if (a.bag >= 0) play.tap(a.bag); break;
    case 'give': if (a.held) give(play, a, a.held); else if (a.bag >= 0) play.tap(a.bag); else play.cycle(a, 1); break;
    case 'itemNext': case 'itemPrev': {
      const list: (ItemKind | null)[] = [null, ...play.shelf.filter((k) => play.spare(k, a) > 0)], i = list.indexOf(a.held);
      if (list.length < 2) emit('ui', 'deny'); else pickUp(play, a, list[(i + (act === 'itemNext' ? 1 : -1) + list.length) % list.length]);
      break;
    }
    case 'pause': play.togglePause(); break;
    case 'rewind': if (host.toggleRewind()) play.holdRewind(!play.rewinding); else play.holdRewind(true); break;
    case 'fast': if (play.busy) break; play.fast = pad || !play.fast; if (play.fast && (play.flow === 'pause' || play.flow === 'ready')) play.togglePause(); break;
    case 'undo': play.undo(); break;
    case 'closeAll': if (play.openBags.length) play.closeAll(); else emit('ui', 'deny'); break;
    case 'finish': if (!play.canFinish || !play.finish()) { emit('ui', 'deny'); host.say(`Not yet. You need ${play.level.def.need} home first.`); } break;
    case 'hint': host.hint(); break;
    case 'menu': host.menu(); break;
    case 'zoomIn': case 'zoomOut': {
      const v = play.view, w = v.crowd.where(a.bag), p = w && act === 'zoomIn' ? v.toScreen(w.x, w.y + 0.5) : { x: v.canvas.clientWidth / 2, y: v.canvas.clientHeight / 2 };
      v.zoom(act === 'zoomIn' ? 0.8 : 1.25, p.x, p.y); break;
    }
    default: return false;
  }
  return true;
}
