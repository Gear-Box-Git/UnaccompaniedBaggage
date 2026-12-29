import { actionFor, keyName, padName, padStyle, type ActionId, type Bindings, type Doing, type PadStyle, type Side } from './bindings';

export type Device = 'mouse' | 'touch' | 'keys' | 'pad';
export type Nav = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';
export interface InputHost {
  bindings(): Bindings;
  /** Menus take arrows and Enter; levels take actions. */
  inMenu(): boolean;
  /** Returns true if it was used. `who` is the player: 1 for player 2's keys, and for a lone pad beside them. */
  act(a: Doing, down: boolean, who: number, pad: boolean): boolean;
  nav(n: Nav, side: Side): boolean;
  device(d: Device): void;
  /** Any first press: browsers only allow sound after one. */
  touched(): void;
}
const NAV_KEYS: Record<string, Nav> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'back' };
const NAV_PAD: Record<string, Nav> = { b12: 'up', b13: 'down', b14: 'left', b15: 'right', 'a1-': 'up', 'a1+': 'down', 'a0-': 'left', 'a0+': 'right', b0: 'ok', b1: 'back', b9: 'back' };
const REPEATS = new Set<string>(['left', 'right', 'up', 'down', 'p2left', 'p2right', 'p2up', 'p2down', 'itemNext', 'itemPrev', 'p2itemNext', 'zoomIn', 'zoomOut']);
const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && !/^(range|checkbox|radio|button)$/.test(t.type));
const onButton = () => { const e = document.activeElement; return e instanceof HTMLButtonElement && e.matches(':focus-visible'); };

interface Pressed { act: Doing | null; /** Whose press it was. Settled once, so that letting go reaches the same player even after a pad is pulled out. */ who: number; nav: Nav | null; next: number; /** Frames held: a hitch must not count as holding on. */ held: number }

/** Keyboard and gamepads. The mouse and touch are handled where the things they touch are. */
export class Input {
  device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  pads: PadStyle[] = [];
  /** Set while a new key or button is being chosen in settings. */
  capture: ((side: Side, code: string) => void) | null = null;
  /** False while the editor looks after its own keys. Pads still move around its buttons. */
  keyboard = true;
  private keys = new Map<string, Doing>(); private pad = new Map<string, Pressed>();
  private layout: { get(c: string): string | undefined } | null = null;

  constructor(private readonly host: InputHost) {
    window.addEventListener('keydown', (e) => this.key(e)); window.addEventListener('keyup', (e) => this.keyUp(e.code));
    window.addEventListener('blur', () => this.release());
    const point = (e: PointerEvent) => this.use(e.pointerType === 'touch' ? 'touch' : 'mouse');
    window.addEventListener('pointerdown', (e) => { point(e); host.touched(); }, true);
    window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || Math.abs(e.movementX) + Math.abs(e.movementY) > 2) point(e); }, true);
    const kb = (navigator as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard;
    try { void kb?.getLayoutMap?.().then((m) => (this.layout = m), () => {}); } catch { /* not allowed in some frames: names fall back to the key's place */ }
  }
  private use(d: Device) { if (d !== this.device) { this.device = d; this.host.device(d); } }

  private key(e: KeyboardEvent) {
    if (this.capture) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.capture('keys', e.code); return; }
    if (!this.keyboard || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    this.host.touched();
    const menu = this.host.inMenu();
    if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') this.use('keys');
    // A HUD button reached with Tab keeps its own Enter and Space.
    if ((e.code === 'Enter' || e.code === 'Space') && (menu || onButton())) return;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) { if (menu) this.host.nav('back', 'keys'); else this.host.act('menu', true, 0, false); } return; }
    const a = actionFor(this.host.bindings(), 'keys', e.code);
    if (a && (!e.repeat || REPEATS.has(a))) {
      const two = a.startsWith('p2');
      if (this.host.act(two ? solo(a) : a, true, two ? 1 : 0, false)) { this.keys.set(e.code, a); e.preventDefault(); return; }
    }
    const n = menu ? NAV_KEYS[e.code] : undefined;
    if (n && this.host.nav(n, 'keys')) e.preventDefault();
    else if (/^(Space|Arrow|Page|Home|End|Backspace)/.test(e.code) && !menu) e.preventDefault();
  }
  private keyUp(code: string) {
    const a = this.keys.get(code); if (!a) return;
    this.keys.delete(code);
    const two = a.startsWith('p2'); this.host.act(two ? solo(a as ActionId) : a, false, two ? 1 : 0, false);
  }
  /** Lets go of everything. A pad button still down does nothing more until it is pressed again. */
  release() {
    for (const c of [...this.keys.keys()]) this.keyUp(c);
    for (const p of this.pad.values()) { const a = p.act; p.act = p.nav = null; if (a) this.host.act(a, false, p.who, true); }
  }

  /** Reads every pad once a frame. */
  poll(now: number) {
    let list: (Gamepad | null)[] = [];
    try { list = navigator.getGamepads?.() ? [...navigator.getGamepads()] : []; } catch { return; }
    const pads = list.filter((p): p is Gamepad => !!p && p.connected !== false);
    this.pads = pads.map((p) => padStyle(p.id));
    // A pad keeps its own number, so that pulling one out does not pass its presses to the other.
    pads.forEach((p, n) => {
      const i = p.index ?? n, who = pads.length > 1 ? Math.min(1, n) : 1;
      p.buttons.forEach((b, j) => this.edge(i, `b${j}`, b.pressed || b.value > 0.4, now, who));
      p.axes.slice(0, 4).forEach((v, j) => { for (const s of [-1, 1]) { const code = `a${j}${s < 0 ? '-' : '+'}`, was = this.pad.has(`${i}:${code}`); this.edge(i, code, v * s > (was ? 0.35 : 0.55), now, who); } });
    });
    if (this.pad.size) { const here = new Set(pads.map((p, n) => String(p.index ?? n))); for (const [k, p] of [...this.pad]) if (!here.has(k.split(':')[0])) { this.pad.delete(k); if (p.act) this.host.act(p.act, false, p.who, true); } }
  }
  private edge(i: number, code: string, down: boolean, now: number, who: number) {
    const id = `${i}:${code}`, was = this.pad.get(id);
    if (down && !was) {
      const p: Pressed = { act: null, who, nav: null, next: now + 0.42, held: 0 }; this.pad.set(id, p);
      if (this.capture) { this.capture('pad', code); return; }
      this.use('pad'); this.host.touched(); this.fire(p, code);
    } else if (down && was && ++was.held > 6 && now > was.next && !this.capture) {
      if (was.nav && was.nav !== 'ok' && was.nav !== 'back') { was.next = now + 0.13; this.host.nav(was.nav, 'pad'); } else if (was.act && REPEATS.has(was.act)) { was.next = now + 0.17; this.host.act(was.act, true, was.who, true); }
    } else if (!down && was) { this.pad.delete(id); if (was.act) this.host.act(was.act, false, was.who, true); }
  }
  private fire(p: Pressed, code: string) {
    const a = actionFor(this.host.bindings(), 'pad', code), menu = this.host.inMenu(), n = NAV_PAD[code];
    if (menu && n) { p.nav = n; this.host.nav(n, 'pad'); return; }
    if (code === 'b9') { this.host.act('menu', true, p.who, true); return; }
    if (!a) return;
    p.act = a; if (!this.host.act(a, true, p.who, true)) p.act = null;
  }

  /** What to press for an action on the device in use, or null for mouse and touch. */
  glyph(a: Doing, d: Device = this.device): string | null {
    const b = this.host.bindings();
    if (d === 'pad') { const c = a === 'menu' ? 'b9' : b.pad[a]; return c ? padName(c, this.pads[0]) : null; }
    if (d === 'keys') return a === 'menu' ? 'Esc' : b.keys[a] ? this.keyLabel(b.keys[a]!) : null;
    return null;
  }
  keyLabel(code: string) { return keyName(code, this.layout); }
  padStyle(): PadStyle { return this.pads[0] ?? 'xbox'; }
}
/** Player 2's keys do the same things under the plain names. */
const solo = (a: ActionId) => a.slice(2) as Doing;

/** Moves focus to the nearest control in a direction. Sliders use left and right themselves. */
export function moveFocus(root: HTMLElement, n: Nav): boolean {
  const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select, textarea, a[href], [tabindex="0"]')].filter((e) => e.offsetParent !== null && !e.closest('[inert]'));
  const cur = document.activeElement as HTMLElement | null;
  if (!all.length) return false;
  if (!cur || !all.includes(cur)) { focus(root.querySelector<HTMLElement>('[data-first]:not(:disabled)') ?? all[0]); return true; }
  if (cur instanceof HTMLInputElement && cur.type === 'range' && (n === 'left' || n === 'right')) {
    const step = (Number(cur.max) - Number(cur.min)) / 20; cur.value = String(Number(cur.value) + (n === 'right' ? step : -step)); cur.dispatchEvent(new Event('input', { bubbles: true })); return true;
  }
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, vertical = n === 'up' || n === 'down', sign = n === 'down' || n === 'right' ? 1 : -1;
  let best: HTMLElement | null = null, bd = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const q = e.getBoundingClientRect(), along = vertical ? (sign > 0 ? q.top - r.bottom : r.top - q.bottom) : sign > 0 ? q.left - r.right : r.left - q.right;
    if (along < -Math.min(vertical ? q.height : q.width, vertical ? r.height : r.width) * 0.5) continue;
    // How far sideways, with nothing to pay while the two overlap.
    const off = vertical ? Math.max(0, q.left - r.right, r.left - q.right) : Math.max(0, q.top - r.bottom, r.top - q.bottom);
    const mid = vertical ? Math.abs(q.left + q.width / 2 - cx) : Math.abs(q.top + q.height / 2 - cy);
    if (!vertical && off > 0) continue;
    const d = Math.max(0, along) + off * 3 + mid * 0.12;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return false;
  focus(best);
  return true;
}
export function focus(e: HTMLElement | null | undefined) { e?.focus({ focusVisible: true } as FocusOptions); e?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
