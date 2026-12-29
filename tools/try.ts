/**
 * Try your own answer to a level, without seeing the written one:
 *   npx vite-node tools/try.ts level.json answer.txt [seconds between reports]
 */
import { readFileSync } from 'node:fs';
import { compileLevel, importLevel } from '../src/sim/level';
import { describe, runScript } from '../src/sim/script';
import { TPS } from '../src/sim/types';
const [file, answer, every = '2'] = process.argv.slice(2), p = importLevel(readFileSync(file, 'utf8'));
if (!p.level) { console.error(p.errors.join('\n')); process.exit(1); }
const L = compileLevel(p.level), lines = readFileSync(answer, 'utf8').split('\n'), seen: string[] = [];
const r = runScript(L, lines, { keepEvents: true, onTick: (s) => { if (s.tick % Math.round(Number(every) * TPS) === 0) seen.push(`${(s.tick / TPS).toFixed(1)}s  ${s.bags.filter((b) => !['queue', 'home', 'lost'].includes(b.phase)).map((b) => `${b.id + 1}:${describe(b)}`).join(' | ')}${s.blocks.map((b) => ` | ${b.kind} x=${b.x / 1000} y=${b.y / 1000}`).join('')}`); } });
console.log(seen.join('\n'));
for (const e of r.events) if (['home', 'splash', 'thump', 'pop', 'throw', 'doggrab', 'dogdrop', 'bonk'].includes(e.type)) console.log(`  ${(e.tick / TPS).toFixed(1)}s bag ${e.bag + 1} ${e.type}`);
console.log(`${r.home}/${r.total} home, needed ${r.need}${r.gold ? ', GOLD' : r.passed ? ', passed' : ''}${r.problem ? `. ${r.problem}` : ''}`);
