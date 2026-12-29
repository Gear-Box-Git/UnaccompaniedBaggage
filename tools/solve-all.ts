/**
 * Runs the solver over every level and writes tools/reports/solver.md.
 *   npx vite-node tools/solve-all.ts [--seconds 30] [name ...]
 * Naming levels (or areas) refreshes only their rows.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AREAS } from '../src/sim/types';
import { list, load, solve, type Polished } from './search';

const args = process.argv.slice(2), at = args.indexOf('--seconds'), seconds = at < 0 ? 30 : Number(args.splice(at, 2)[1]);
const OUT = 'tools/reports/solver.md', rows = new Map<string, string>();
const ids = readdirSync('levels').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const rank = (id: string) => AREAS.findIndex((a) => id.startsWith(a)) * 100 + (Number(id.split('-')[1]) || 99);
const say = (a: Polished | undefined) => (a ? `${list(a.items)}; ${a.orders.length} orders${a.brittle.length ? ' (tight)' : ''}` : 'none found');

for (const id of [...ids].sort((a, b) => rank(a) - rank(b))) {
  if (args.length && !args.some((a) => id.startsWith(a))) continue;
  try {
    const L = load(`levels/${id}.json`), r = solve(L, { seconds, goal: 'gold' }), w = r.written, notes: string[] = [];
    const cheap = r.gold[0], quick = [...r.gold].sort((a, b) => a.orders.length - b.orders.length)[0];
    if (!w?.ok) notes.push('written gold answer does not work');
    if (w?.ok && cheap && cheap.items.length < w.items.length) notes.push(`**gold with fewer items, not needed: ${list(w.items.filter((k, i) => w.items.slice(0, i + 1).filter((x) => x === k).length > cheap.items.filter((x) => x === k).length))}**`);
    if (w?.ok && quick && quick.orders.length < w.orders) notes.push(`gold with ${w.orders - quick.orders.length} fewer orders`);
    if (!r.pass.length) notes.push('no pass found');
    const spare = r.cuts.filter((c) => c.gold).map((c) => c.cut);
    if (spare.length) notes.push(`gold found with one fewer on the shelf: ${spare.join(', ')}`);
    rows.set(id, `| ${id} | ${w ? `${list(w.items)}; ${w.orders} orders` : 'not written'} | ${!cheap || (w?.ok && cheap.items.length === w.items.length && cheap.orders.length === w.orders) ? 'no cheaper than written' : say(cheap)}${quick !== cheap ? `, or ${say(quick)}` : ''} | ${say(r.pass[0])} | ${[...notes, `${r.playouts} playthroughs`].join('; ')} |`);
    console.log(rows.get(id));
    for (const g of new Set([cheap, quick])) if (g && w && (g.items.length < w.items.length || g.orders.length < w.orders)) console.log(`   ${g.lines.join(' / ')}`);
  } catch (e) { console.log(`${id}: ${(e as Error).message}`); }
}
// Rows made earlier, or meanwhile by another run, are kept.
if (existsSync(OUT)) for (const l of readFileSync(OUT, 'utf8').split('\n')) { const m = /^\| ([a-z]+-\w+) \|/.exec(l); if (m && !rows.has(m[1])) rows.set(m[1], l); }
mkdirSync('tools/reports', { recursive: true });
writeFileSync(OUT, `# Solver report

Made by \`npx vite-node tools/solve-all.ts\`. Every answer shown was replayed with the real rules. "None found" and "no shortcut found" mean only that a short random search did not come across one. "Tight" means some order cannot slip a quarter of a second.

| Level | Written gold | Cheapest gold found | Cheapest pass found | Notes |
|---|---|---|---|---|
${[...rows].filter(([id]) => ids.includes(id)).sort(([a], [b]) => rank(a) - rank(b)).map(([, l]) => l).join('\n')}
`);
