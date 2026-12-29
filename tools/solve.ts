/**
 * Searches a level for answers, and for shortcuts past the written ones.
 *   npx vite-node tools/solve.ts levels/x.json [--seconds 40] [--goal gold|pass] [--max-items n] [--max-orders n] [--seed n] [--blind] [--json]
 * It starts from both nothing and the beginnings of the written gold answer; --blind ignores the written answers.
 */
import { list, load, solve, type Goal, type Polished } from './search';

function main(argv: string[]) {
  const file = argv.find((a) => a.endsWith('.json')), opt = (k: string) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; };
  const n = (k: string) => (opt(k) === undefined ? undefined : Number(opt(k)));
  if (!file) { console.error('Say which level: npx vite-node tools/solve.ts levels/belts-2.json [--seconds 40] [--goal gold|pass] [--max-items n] [--max-orders n] [--seed n] [--blind] [--json]'); process.exit(1); }
  const L = load(file), goal = (opt('goal') ?? 'gold') as Goal;
  const r = solve(L, { seconds: n('seconds') ?? 40, goal, maxItems: n('max-items'), maxOrders: n('max-orders'), seed: n('seed'), blind: argv.includes('--blind') });
  if (argv.includes('--json')) { console.log(JSON.stringify(r, (k, v) => (k === 'result' || k === 'orders' && Array.isArray(v) ? undefined : v))); return; }
  console.log(`${r.id}: ${r.playouts} playthroughs in ${r.seconds.toFixed(0)}s (${r.msPerPlayout.toFixed(2)} ms each), at best ${r.bestHome} of ${L.def.bags.length} home by search`);
  if (r.written) console.log(`Written gold answer: ${list(r.written.items)}; ${r.written.orders} orders; ${r.written.seconds.toFixed(1)}s${r.written.ok ? '' : '  DOES NOT WORK'}`);
  const show = (title: string, answers: Polished[]) => {
    console.log(`\n${title}`);
    if (!answers.length) console.log('  none found');
    for (const a of answers) {
      const w = r.written, fewer = w?.ok && title.startsWith('Gold') && (a.items.length < w.items.length || a.orders.length < w.orders);
      console.log(`  ${a.items.length} items (${list(a.items)}), ${a.orders.length} orders, ${a.home} home in ${a.seconds.toFixed(1)}s${fewer ? '  <-- SHORTCUT' : ''}`);
      console.log(`    a quarter-second slip breaks: ${a.brittle.length ? `orders ${a.brittle.join(', ')}` : 'nothing'}${a.allLate ? '' : '; all orders late together: breaks'}; tightest order may move ${a.windows.length ? Math.min(...a.windows).toFixed(2) : '-'}s in all`);
      for (const l of a.lines) console.log(`      ${l}`);
    }
  };
  show(`Gold answers with the fewest items and orders (need all ${L.def.bags.length}):`, r.gold);
  show(`Passing answers with the fewest items and orders (need ${L.def.need}):`, r.pass);
  console.log('\nWith one item fewer on the shelf:');
  for (const c of r.cuts) console.log(`  without one ${c.cut}: ${c.gold ? 'gold found' : 'no gold found'}, ${c.pass ? 'pass found' : 'no pass found'} (${c.playouts} playthroughs)`);
  console.log('\nEverything listed was replayed with runScript, so it is real. "None found" is not proof: the search samples orders on a quarter-second grid, up to a limited number of orders, for a limited time. Try more --seconds or another --seed before trusting a level.');
}
main(process.argv.slice(2));
