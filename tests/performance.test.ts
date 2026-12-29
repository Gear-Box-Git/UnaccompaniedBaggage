import { expect, it, vi } from 'vitest';
import { applyCommand, createState, step } from '../src/sim/sim';
import { BAG_KINDS, ITEM_KINDS, type SimEvent } from '../src/sim/types';
import { world } from './helpers';
import { randomCommand, rng } from './invariants';

vi.setConfig({ testTimeout: 60_000 });

it('sixty bags with everything out take a sliver of a frame', () => {
  const sky = Array<string>(12).fill('.'.repeat(48));
  const map = [...sky, '#########################.....##################', '####>>>>####<<<<#####vvv#.....##################', '#'.repeat(48)];
  const L = world(map, {
    kinds: Array.from({ length: 60 }, (_, i) => BAG_KINDS[i % 4]), hatch: { x: 1.5, y: 3, dir: 1, interval: 0.25 }, gate: { x: 46.5, y: 3 }, time: 60,
    shelf: Object.fromEntries(ITEM_KINDS.map((k) => [k, 8])), water: [{ x: 25, w: 5, surface: 2.5, current: 0.5 }], dogs: [{ x: 40, y: 3 }],
    winds: [{ x: 0, y: 0, w: 48, h: 15, v: 1, on: 3, off: 2 }], banks: [{ t: 20, v: 1 }, { t: 40, v: -1 }], blocks: [{ kind: 'trolley', x: 34, y: 3 }, { kind: 'crate', x: 36, y: 3 }], doors: [{ x: 38, y: 3, h: 3 }],
  });
  const times: number[] = [];
  for (let go = 0; go < 3; go++) {
    const S = createState(L), rand = rng(5 + go), ev: SimEvent[] = [];
    let spent = 0, n = 0, out = 0;
    while (!S.over) {
      if (S.tick % 200 === 0) for (const b of S.bags) if (b.phase === 'walk' && !b.open && rand() < 0.5) {
        applyCommand(L, S, { type: 'pack', bag: b.id, item: ITEM_KINDS[(b.id + go) % ITEM_KINDS.length] }, ev);
        applyCommand(L, S, { type: 'open', bag: b.id, dir: rand() < 0.5 ? 1 : -1 }, ev);
      }
      if (rand() < 0.02) applyCommand(L, S, randomCommand(rand, 60, ITEM_KINDS), ev);
      const t = performance.now();
      step(L, S, ev);
      spent += performance.now() - t; n++; ev.length = 0;
      out = Math.max(out, S.bags.filter((b) => b.open).length);
    }
    expect(out).toBeGreaterThan(15);
    times.push((spent * 1000) / n);
  }
  const best = Math.min(...times);
  console.log(`60 bags: ${best.toFixed(1)} microseconds a tick`);
  expect(best).toBeLessThan(500);
});
