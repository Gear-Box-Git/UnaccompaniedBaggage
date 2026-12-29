/** Ways round a level that players have found before. Each one must stay closed. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileLevel, importLevel, parseLevel } from '../src/sim/level';
import { parseCondition, runScript } from '../src/sim/script';

const load = (id: string) => compileLevel(importLevel(readFileSync(`levels/${id}.json`, 'utf8')).level!);
const run = (id: string, text: string) => runScript(load(id), text.split(';'));

it('dutyfree-5: ladders alone are never enough, and a clock near the dog costs a ladder', () => {
  const go = (a: number, z: number, ring = 0) => run('dutyfree-5', `wait 1 out;pack 1 ladder;wait 2 out;pack 2 ladder;wait 1 x>=${a};open 1 right${ring ? `;wait ${ring} out;pack ${ring} clock` : ''};wait 2 x>=9.05;open 2 left${ring ? `;open ${ring} right` : ''};close 1;wait 1 x>=${z};open 1 right${ring ? `;close ${ring};wait ${ring} x>=9.4` : ''};wait 10 x>=9.1;close 2;wait 2 x>=20.1;open 2 left;after 0.1;close 1;wait 1 x>=20.2;close 2`);
  for (const a of [3.8, 4.7, 4.85, 4.97]) for (const z of [15.42, 15.6]) expect(go(a, z).passed, `${a}, ${z}`).toBe(false);
  expect(go(3.8, 15.7, 7).gold).toBe(true); expect(go(3.8, 15.7, 6).gold).toBe(true); expect(go(3.8, 15.7, 4).passed).toBe(false);
});
it.each([
  ['dutyfree-4', 'wait 1 out;pack 1 magnet;wait 1 right x>=7.4 y<=3;open 1 right'],
  ['dutyfree-4', 'wait 1 out;pack 1 magnet;wait 1 x>=7.3 y<=3 right;open 1 right;after 2.8;close 1;wait 1 x>=8.6;open 1 right;wait 9 x>=10.1 y<=3.1;close 1'],
  ['dutyfree-5', 'wait 1 out;pack 1 ladder;wait 2 out;pack 2 ladder;wait 1 x>=4.8;open 1 right;wait 2 x>=15.8;open 2 right'],
  ['belts-5', 'wait 1 out;pack 1 ladder;wait 1 x>=14.6;open 1 right;wait 2 out;pack 2 spring;wait 2 left x<=8;open 2 left'],
  ['dutyfree-6', 'wait 1 out;pack 1 ladder;wait 1 x>=10.9;open 1 right'],
])('%s: the short answer is no longer enough', (id, text) => { const r = run(id, text); expect(r.problem).toBeNull(); expect(r.passed).toBe(false); });

it('dutyfree-1: whoever falls into a hole leaves it, so no trolley ever sits on him', () => {
  const L = load('dutyfree-1'), r = runScript(L, L.def.solutions!.ordinary), late = r.state.bags.find((b) => b.phase === 'lost')!;
  expect(late.lost).toBe('fall'); expect(r.state.over).toBe('all-done');
});

it('tips can follow whichever bag was packed, and join two conditions', () => {
  const def = JSON.parse(readFileSync('levels/belts-2.json', 'utf8')), tip = (t: object) => parseLevel({ ...def, tips: [{ text: 'x', ...t }] }).errors;
  expect(tip({ bag: 'packed', when: 'any packed closed x>=5 and home>=2', until: 'any open' })).toEqual([]);
  expect(tip({ bag: 'packed', when: '1 open' })).toHaveLength(1); expect(tip({ bag: 'someone' })).not.toEqual([]);
  expect(tip({ bag: 1, when: 'home>=1 and 9 open' })).toEqual(['Tip: There is no bag 9.']);
  const L = load('belts-2'), both = parseCondition('home>=1 and any open'), seen = { yes: 0, early: 0 };
  runScript(L, L.def.solutions!.ordinary, { onTick: (s) => { if (both(s, L)) seen.yes++; if (both(s, L) && !s.bags.some((b) => b.phase === 'home')) seen.early++; } });
  expect(seen.yes).toBeGreaterThan(0); expect(seen.early).toBe(0);
});
