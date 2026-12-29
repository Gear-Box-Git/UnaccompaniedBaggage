/** Ways round a level that players have found before. Each one must stay closed. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileLevel, importLevel, parseLevel } from '../src/sim/level';
import { parseCondition, runScript } from '../src/sim/script';

const load = (id: string) => compileLevel(importLevel(readFileSync(`levels/${id}.json`, 'utf8')).level!);
const run = (id: string, text: string) => runScript(load(id), text.split(';'));

it('dutyfree-5: ladders alone cannot leapfrog ahead of the crowd, and a clock near the dog costs a ladder', () => {
  const swap = (b: number, x: number, ring = '') => run('dutyfree-5', `wait 1 out;pack 1 ladder;wait 1 x>=3.5;open 1 right;wait ${b} out;pack ${b} ladder${ring && `;wait ${ring} out;pack ${ring} clock`};wait ${b} x>=${x};open ${b} left${ring && `;open ${ring} right`};after 0.2;close 1;wait 1 x>=14.5;open 1 right${ring && `;close ${ring};wait ${ring} x>=8.4`};wait 10 x>=8.4;close ${b};wait ${b} x>=19.2;open ${b} left;after 0.2;close 1;wait 1 x>=19.2;close ${b}`);
  for (const b of [2, 3, 4]) for (const x of [8, 8.4, 9]) expect(swap(b, x).gold, `bag ${b} at ${x}`).toBe(false);
  expect(swap(2, 8.2, '5').gold).toBe(true); expect(swap(2, 8.2, '4').gold).toBe(false);
});
it.each([
  ['dutyfree-4', 'wait 1 out;pack 1 magnet;wait 1 right x>=7.4 y<=3;open 1 right'],
  ['belts-5', 'wait 1 out;pack 1 ladder;wait 1 x>=14.6;open 1 right;wait 2 out;pack 2 spring;wait 2 left x<=8;open 2 left'],
  ['dutyfree-6', 'wait 1 out;pack 1 ladder;wait 1 x>=10.9;open 1 right'],
])('%s: the short answer is no longer enough', (id, text) => { const r = run(id, text); expect(r.problem).toBeNull(); expect(r.passed).toBe(false); });

it('tips can follow whichever bag was packed, and join two conditions', () => {
  const def = JSON.parse(readFileSync('levels/belts-2.json', 'utf8')), tip = (t: object) => parseLevel({ ...def, tips: [{ text: 'x', ...t }] }).errors;
  expect(tip({ bag: 'packed', when: 'any packed closed x>=5 and home>=2', until: 'any open' })).toEqual([]);
  expect(tip({ bag: 'packed', when: '1 open' })).toHaveLength(1); expect(tip({ bag: 'someone' })).not.toEqual([]);
  expect(tip({ bag: 1, when: 'home>=1 and 9 open' })).toEqual(['Tip: There is no bag 9.']);
  const L = load('belts-2'), both = parseCondition('home>=1 and any open'), seen = { yes: 0, early: 0 };
  runScript(L, L.def.solutions!.ordinary, { onTick: (s) => { if (both(s, L)) seen.yes++; if (both(s, L) && !s.bags.some((b) => b.phase === 'home')) seen.early++; } });
  expect(seen.yes).toBeGreaterThan(0); expect(seen.early).toBe(0);
});
