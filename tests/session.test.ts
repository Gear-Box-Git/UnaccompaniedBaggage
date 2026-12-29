import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLevel, importLevel } from '../src/sim/level';
import { runScript } from '../src/sim/script';
import { Session } from '../src/sim/session';

const def = importLevel(readFileSync('levels/belts-2.json', 'utf8')).level!;
const L = compileLevel(def), run = runScript(L, def.solutions!.gold);

const play = (s: Session, until = Infinity) => {
  for (const l of run.log) {
    if (l.tick < s.state.tick || (l.tick === s.state.tick && s.log.includes(l))) continue;
    if (l.tick >= until) break;
    s.advance(l.tick - s.state.tick); s.order(l.cmd);
  }
  s.advance(Math.min(until, 99999) - s.state.tick);
};

describe('rewind', () => {
  it('goes back to exactly the state that was there, from any tick', () => {
    const s = new Session(L), seen: string[] = [];
    let i = 0;
    while (!s.state.over) {
      seen[s.state.tick] = JSON.stringify(s.state);
      while (i < run.log.length && run.log[i].tick === s.state.tick) s.order(run.log[i++].cmd);
      s.advance(1);
    }
    expect(s.gold).toBe(true);
    for (let t = s.state.tick - 1; t >= 0; t -= 7) { s.rewindTo(t); expect(JSON.stringify(s.state)).toBe(seen[t]); }
  });
  it('works after failing, and the same orders then give the same ending', () => {
    const s = new Session(L);
    s.advance(99999);
    expect(s.state.over).toBeTruthy(); expect(s.home).toBe(0);
    s.rewindTo(0); play(s);
    expect(s.gold).toBe(true);
    const end = JSON.stringify(s.state);
    s.rewindTo(1000); play(s);
    expect(JSON.stringify(s.state)).toBe(end);
  });
  it('undoes the last order, and orders given on the current tick', () => {
    const s = new Session(L);
    s.advance(90);
    const before = JSON.stringify(s.state);
    expect(s.order({ type: 'pack', bag: 0, item: 'spring' })).toBe(true);
    expect(s.undo()).toBe(true);
    expect(JSON.stringify(s.state)).toBe(before);
    expect(s.undo()).toBe(false);
  });
});
