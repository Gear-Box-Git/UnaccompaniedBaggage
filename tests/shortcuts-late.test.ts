/** Ways round the later levels that players have found before. Each one must stay closed. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileLevel, importLevel } from '../src/sim/level';
import { runScript } from '../src/sim/script';

const run = (id: string, text: string) => runScript(compileLevel(importLevel(readFileSync(`levels/${id}.json`, 'utf8')).level!), text.split(';'));

it('rooftop-1: ladders without balloons leave too many behind', () => {
  for (const [a, b] of [[1, 2], [2, 1], [3, 4], [1, 4]]) {
    expect(run('rooftop-1', `wait ${a} out;pack ${a} ladder;wait ${a} x>=5 right;open ${a} right`).passed).toBe(false);
    const r = run('rooftop-1', `wait ${a} out;pack ${a} ladder;wait ${a} x>=5 right;open ${a} right;wait ${b} out;pack ${b} ladder;wait ${b} x>=13.8 right;open ${b} right`);
    expect(r.problem).toBeNull(); expect(r.passed, `${a} and ${b}`).toBe(false);
  }
});
it('rooftop-2: a spring on the roof, or the umbrella alone, is not enough', () => {
  for (const x of [6, 7.6, 8.5]) for (const item of ['spring', 'umbrella', 'cactus']) expect(run('rooftop-2', `wait 1 out;pack 1 ${item};wait 1 x>=${x};open 1 right`).passed, `${item} at ${x}`).toBe(false);
});
it('rooftop-4: one float without the fan always ends too high, even from the very edge', () => {
  for (const x of [4.6, 5.2, 5.8]) for (let t = 0; t < 4.3; t += 0.4) for (const end of [11.1, 11.6, 12.4]) {
    expect(run('rooftop-4', `wait 1 out;pack 1 balloons;after ${(8 + t).toFixed(1)};wait 1 x>=${x} right;open 1 right;wait 1 x>=${end};close 1`).home, `${x}, ${t}, ${end}`).toBe(0);
  }
}, 60000);
it.each([1, 2, 4, 5, 6])('rooftop-4: bag %i cannot cross on gusts alone, whenever he starts', (bag) => {
  for (let t = 0; t < 17.2; t += 0.2) {
    expect(run('rooftop-4', `wait ${bag} out;pack ${bag} balloons;after ${(2 + t).toFixed(1)};open ${bag} right;wait ${bag} x>=11;close ${bag}`).home, `bag ${bag} after ${t}`).toBe(0);
  }
}, 60000);
it('hold-3: holding everybody at the top with the clock does not work', () => {
  expect(run('hold-3', `wait 1 out;pack 1 clock;open 1 right;${'after 1.2;open 1 right;'.repeat(12)}close 1`).passed).toBe(false);
});
it('hold-4: the cactus alone never saves both Trunks', () => {
  for (let t = 8; t < 15; t += 0.5) expect(run('hold-4', `wait 1 out;pack 1 cactus;wait 1 x<=15;open 1 left;wait 2 out;after ${t};close 1;wait 1 y<=5 ground x<=7.2;open 1 left;after 26;close 1`).passed, `${t}`).toBe(false);
});
