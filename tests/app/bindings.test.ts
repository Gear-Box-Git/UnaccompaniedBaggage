import { describe, expect, it } from 'vitest';
import { ACTIONS, PAD_ACTIONS, actionFor, bind, cleanBindings, defaultBindings, keyName, padName, padStyle } from '../../src/app/bindings';

const unique = (o: object) => new Set(Object.values(o)).size === Object.values(o).length;
describe('bindings', () => {
  it('starts complete and without clashes', () => {
    const b = defaultBindings();
    expect(Object.keys(b.keys).sort()).toEqual(ACTIONS.map((a) => a.id).sort()); expect(Object.keys(b.pad).sort()).toEqual([...PAD_ACTIONS].sort());
    expect(unique(b.keys) && unique(b.pad)).toBe(true); expect(cleanBindings(b)).toEqual(b);
  });
  it('swaps when a key is already taken', () => {
    const b = defaultBindings();
    expect(bind(b, 'keys', 'rewind', 'Space')).toBe('pause'); expect(b.keys.rewind).toBe('Space'); expect(b.keys.pause).toBe('KeyR'); expect(unique(b.keys)).toBe(true);
    expect(bind(b, 'keys', 'rewind', 'KeyX')).toBe(null); expect(actionFor(b, 'keys', 'KeyX')).toBe('rewind'); expect(actionFor(b, 'keys', 'Space')).toBe(null);
    expect(bind(b, 'keys', 'rewind', 'KeyX')).toBe(null);
  });
  it('keeps menu keys out of reach', () => {
    const b = defaultBindings(), before = structuredClone(b);
    for (const k of ['Escape', 'Tab', 'MetaLeft', 'F5', '']) expect(bind(b, 'keys', 'pause', k)).toBe('no');
    for (const k of ['b9', 'b14', 'x', 'a9']) expect(bind(b, 'pad', 'pause', k)).toBe('no');
    expect(b).toEqual(before);
  });
  it('repairs broken bindings so that everything still has a control', () => {
    for (const bad of [null, 5, {}, { keys: 3 }, { keys: { pause: 'KeyR', rewind: 'KeyR', fast: 'Escape', undo: 9 }, pad: { give: 'b1', close: 'b1' } }, { keys: { left: 'KeyD', openRight: 'KeyD', up: 'KeyA' } }]) {
      const b = cleanBindings(bad);
      expect(Object.keys(b.keys)).toHaveLength(ACTIONS.length); expect(Object.keys(b.pad)).toHaveLength(PAD_ACTIONS.length);
      expect(unique(b.keys) && unique(b.pad)).toBe(true); expect([...Object.values(b.keys), ...Object.values(b.pad)].every(Boolean)).toBe(true);
    }
    expect(cleanBindings({ keys: { pause: 'KeyP' } }).keys.pause).toBe('KeyP');
  });
  it('always lets the d-pad open and choose', () => { const b = defaultBindings(); expect(actionFor(b, 'pad', 'b14')).toBe('openLeft'); expect(actionFor(b, 'pad', 'a0+')).toBe('right'); });
  it('names keys and buttons', () => {
    expect(keyName('Comma')).toBe('Comma'); expect(keyName('Slash', new Map([['Slash', '-']]))).toBe('Minus'); expect(keyName('Semicolon', new Map([['Semicolon', 'ö']]))).toBe('Ö'); expect(keyName('KeyR')).toBe('R'); expect(keyName('ArrowLeft')).toBe('←'); expect(keyName('KeyA', new Map([['KeyA', 'q']]))).toBe('Q');
    expect(padName('b0')).toBe('A'); expect(padName('b0', padStyle('DualSense Wireless Controller'))).toBe('✕'); expect(padName('a2-')).toBe('Right stick ←'); expect(padName('b40')).toBe('Button 40');
  });
});
