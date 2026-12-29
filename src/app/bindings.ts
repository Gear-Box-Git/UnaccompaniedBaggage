/** Everything a player can do in a level, and which keys and pad buttons do it. No HTML in here, so it can be tested. */
export const ACTIONS = [
  { id: 'left', name: 'Choose a bag to the left', group: 'bags' },
  { id: 'right', name: 'Choose a bag to the right', group: 'bags' },
  { id: 'up', name: 'Choose a bag above', group: 'bags' },
  { id: 'down', name: 'Choose a bag below', group: 'bags' },
  { id: 'openLeft', name: 'Open him to the left', group: 'bags' },
  { id: 'openRight', name: 'Open him to the right', group: 'bags' },
  { id: 'close', name: 'Close him', group: 'bags' },
  { id: 'itemPrev', name: 'Pick up the item before', group: 'shelf' },
  { id: 'itemNext', name: 'Pick up the next item', group: 'shelf' },
  { id: 'give', name: 'Give him the item, or close him', group: 'shelf' },
  { id: 'item1', name: 'Give him item 1', group: 'shelf', keysOnly: true },
  { id: 'item2', name: 'Give him item 2', group: 'shelf', keysOnly: true },
  { id: 'item3', name: 'Give him item 3', group: 'shelf', keysOnly: true },
  { id: 'item4', name: 'Give him item 4', group: 'shelf', keysOnly: true },
  { id: 'item5', name: 'Give him item 5', group: 'shelf', keysOnly: true },
  { id: 'item6', name: 'Give him item 6', group: 'shelf', keysOnly: true },
  { id: 'item7', name: 'Give him item 7', group: 'shelf', keysOnly: true },
  { id: 'item8', name: 'Give him item 8', group: 'shelf', keysOnly: true },
  { id: 'item9', name: 'Give him item 9', group: 'shelf', keysOnly: true },
  { id: 'pause', name: 'Play or pause', group: 'time' },
  { id: 'rewind', name: 'Rewind', group: 'time' },
  { id: 'fast', name: 'Fast-forward', group: 'time' },
  { id: 'undo', name: 'Undo the last order', group: 'time' },
  { id: 'closeAll', name: 'Close everyone up and run', group: 'time' },
  { id: 'finish', name: 'Leave now', group: 'time' },
  { id: 'hint', name: 'Hint', group: 'time' },
  { id: 'zoomIn', name: 'Look closer', group: 'time', keysOnly: true },
  { id: 'zoomOut', name: 'Look at everything', group: 'time', keysOnly: true },
  { id: 'p2left', name: 'Player 2: bag to the left', group: 'two', keysOnly: true },
  { id: 'p2right', name: 'Player 2: bag to the right', group: 'two', keysOnly: true },
  { id: 'p2up', name: 'Player 2: bag above', group: 'two', keysOnly: true },
  { id: 'p2down', name: 'Player 2: bag below', group: 'two', keysOnly: true },
  { id: 'p2openLeft', name: 'Player 2: open him left', group: 'two', keysOnly: true },
  { id: 'p2openRight', name: 'Player 2: open him right', group: 'two', keysOnly: true },
  { id: 'p2itemNext', name: 'Player 2: pick up an item', group: 'two', keysOnly: true },
  { id: 'p2give', name: 'Player 2: give it, or close him', group: 'two', keysOnly: true },
] as const satisfies readonly { id: string; name: string; group: 'bags' | 'shelf' | 'time' | 'two'; keysOnly?: boolean }[];
export type ActionId = (typeof ACTIONS)[number]['id'];
/** The menu is always Escape and Start, so nobody can lock themselves out of it. */
export type Doing = ActionId | 'menu';
export const PAD_ACTIONS = ACTIONS.filter((a) => !('keysOnly' in a)).map((a) => a.id);
export const actionName = (id: ActionId) => ACTIONS.find((a) => a.id === id)!.name;

export type Side = 'keys' | 'pad';
export interface Bindings { keys: Partial<Record<ActionId, string>>; pad: Partial<Record<ActionId, string>> }

/** Pad inputs are 'b' and a button number, or 'a', an axis number and + or -. */
export const defaultBindings = (): Bindings => ({
  keys: {
    left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', openLeft: 'KeyA', openRight: 'KeyD', close: 'KeyS', itemPrev: 'KeyQ', itemNext: 'KeyE', give: 'Enter',
    item1: 'Digit1', item2: 'Digit2', item3: 'Digit3', item4: 'Digit4', item5: 'Digit5', item6: 'Digit6', item7: 'Digit7', item8: 'Digit8', item9: 'Digit9',
    pause: 'Space', rewind: 'KeyR', fast: 'KeyF', undo: 'KeyZ', closeAll: 'KeyC', finish: 'KeyG', hint: 'KeyH', zoomIn: 'Equal', zoomOut: 'Minus',
    p2left: 'KeyJ', p2right: 'KeyL', p2up: 'KeyI', p2down: 'KeyK', p2openLeft: 'KeyU', p2openRight: 'KeyO', p2itemNext: 'Comma', p2give: 'KeyM',
  },
  pad: {
    left: 'a0-', right: 'a0+', up: 'a1-', down: 'a1+', openLeft: 'a2-', openRight: 'a2+', close: 'b1', itemPrev: 'b4', itemNext: 'b5', give: 'b0',
    pause: 'b3', rewind: 'b6', fast: 'b7', undo: 'b2', closeAll: 'b10', finish: 'b11', hint: 'b8',
  },
});
/** The d-pad always works beside whatever is bound: left and right open, up and down choose. */
export const DPAD: Partial<Record<string, ActionId>> = { b14: 'openLeft', b15: 'openRight', b12: 'up', b13: 'down' };

const RESERVED: Record<Side, RegExp> = { keys: /^(Escape|Tab|Meta.*|OS.*|ContextMenu|F\d+|Alt.*|Control.*|Unidentified|)$/, pad: /^(b9|b1[2-6]|)$/ };
const SHAPE: Record<Side, RegExp> = { keys: /^[A-Za-z0-9]{1,24}$/, pad: /^(b\d{1,2}|a\d[+-])$/ };
export const allowed = (side: Side, code: string) => SHAPE[side].test(code) && !RESERVED[side].test(code);
export const actionsOn = (side: Side): ActionId[] => (side === 'keys' ? ACTIONS.map((a) => a.id) : PAD_ACTIONS);
export const actionFor = (b: Bindings, side: Side, code: string): ActionId | null => actionsOn(side).find((a) => b[side][a] === code) ?? (side === 'pad' ? (DPAD[code] ?? null) : null);

/**
 * Puts `code` on `action`. If something else was using it, the two swap, so nothing is ever left without a control.
 * Returns the action that had to move, or null; or 'no' when the code cannot be used.
 */
export function bind(b: Bindings, side: Side, action: ActionId, code: string): ActionId | null | 'no' {
  if (!allowed(side, code)) return 'no';
  const old = b[side][action], other = actionsOn(side).find((a) => a !== action && b[side][a] === code) ?? null;
  b[side][action] = code;
  if (other) b[side][other] = old;
  return other;
}

/** Rebuilds bindings from a save: keeps what is valid and unique, fills the rest from the defaults. */
export function cleanBindings(raw: unknown): Bindings {
  const d = defaultBindings(), out: Bindings = { keys: {}, pad: {} };
  for (const side of ['keys', 'pad'] as const) {
    const src = (typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)[side] : null) as Record<string, unknown> | null, used = new Set<string>(), left: ActionId[] = [];
    for (const a of actionsOn(side)) {
      const v = typeof src === 'object' && src !== null ? src[a] : undefined;
      if (typeof v === 'string' && allowed(side, v) && !used.has(v)) { out[side][a] = v; used.add(v); } else left.push(a);
    }
    // First everyone whose own default is still free, then the rest take whatever defaults are over.
    const homeless = left.filter((a) => { const v = d[side][a]!; if (used.has(v)) return true; out[side][a] = v; used.add(v); return false; });
    const spare = Object.values(d[side]).filter((v) => !used.has(v));
    homeless.forEach((a, i) => { out[side][a] = spare[i]; });
  }
  return out;
}

const KEY_NAMES: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Escape: 'Esc', Backspace: '⌫', Equal: 'Plus', Minus: 'Minus', Comma: 'Comma', Period: 'Full stop', Slash: 'Slash', Semicolon: 'Semicolon', Quote: 'Quote', BracketLeft: 'Left bracket', BracketRight: 'Right bracket', Backslash: 'Backslash', Backquote: 'Backtick', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', CapsLock: 'Caps' };
/** Little marks are easy to miss or to take for part of the sentence, so they go by name. */
const MARKS: Record<string, string> = { ',': 'Comma', '.': 'Full stop', '/': 'Slash', '\\': 'Backslash', ';': 'Semicolon', ':': 'Colon', "'": 'Quote', '`': 'Backtick', '^': 'Caret', '´': 'Accent', '[': 'Left bracket', ']': 'Right bracket', '-': 'Minus', '=': 'Plus', '+': 'Plus', '<': 'Less than', '!': 'Exclamation mark', '*': 'Star', '$': 'Dollar', '#': 'Hash' };
export const keyName = (code: string, layout?: { get(c: string): string | undefined } | null): string => {
  if (KEY_NAMES[code] && !(layout?.get(code) && /^(Bracket|Semi|Quote|Backs|Backq|Comma|Period|Slash|Equal|Minus)/.test(code))) return KEY_NAMES[code];
  const l = layout?.get(code); if (l) return MARKS[l] ?? l.toUpperCase();
  return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
};
const PADS = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home'],
  sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home'],
  switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home'],
};
export type PadStyle = keyof typeof PADS;
export const padStyle = (id: string): PadStyle => (/sony|playstation|dualshock|dualsense|054c/i.test(id) ? 'sony' : /nintendo|switch|joy-con|057e/i.test(id) ? 'switch' : 'xbox');
export const padName = (code: string, style: PadStyle = 'xbox'): string => {
  const a = /^a(\d)([+-])$/.exec(code);
  if (a) { const n = Number(a[1]); return `${n < 2 ? 'Left' : 'Right'} stick ${n % 2 ? (a[2] === '-' ? '↑' : '↓') : a[2] === '-' ? '←' : '→'}`; }
  return PADS[style][Number(code.slice(1))] ?? `Button ${code.slice(1)}`;
};
