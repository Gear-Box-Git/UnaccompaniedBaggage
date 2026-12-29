/**
 * Level design workbench.
 *   npm run sim -- levels/belts-2.json              replay both answers, check timing slack
 *   npm run sim -- levels/belts-2.json trace gold   print where every bag is, each second
 */
import { readFileSync } from 'node:fs';
import { compileLevel, importLevel } from '../src/sim/level';
import { describe, runScript } from '../src/sim/script';
import { TPS } from '../src/sim/types';

const [file, mode, which = 'gold', every = '1'] = process.argv.slice(2);
const parsed = importLevel(readFileSync(file, 'utf8'));
if (!parsed.level) { console.error(parsed.errors.join('\n')); process.exit(1); }
const L = compileLevel(parsed.level), sol = parsed.level.solutions;
if (mode === 'trace') {
  const lines = which === 'none' ? [] : sol![which as 'gold' | 'ordinary'];
  const r = runScript(L, lines, { onTick: (s) => {
    if (s.tick % Math.round(Number(every) * TPS)) return;
    console.log(`--- ${(s.tick / TPS).toFixed(1)}s`);
    s.bags.forEach((b) => { if (!['queue', 'home', 'lost'].includes(b.phase)) console.log(`  ${b.id + 1} ${b.kind} ${describe(b)}`); });
    s.blocks.forEach((b) => console.log(`  ${b.kind} x=${b.x / 1000} y=${b.y / 1000}`));
    if (s.doors.length) console.log(`  doors ${s.doors.join(' ')}`);
    s.dogs.forEach((d) => console.log(`  dog ${d.phase} x=${d.x / 1000}`));
  } });
  console.log(r.home, 'home of', r.total, r.problem ?? '');
} else {
  const none = runScript(L, []);
  console.log(`no orders: ${none.home}/${none.total} home (need ${none.need})`);
  if (sol) for (const k of ['ordinary', 'gold'] as const) {
    const r = runScript(L, sol[k]);
    console.log(`${k}: ${r.home}/${r.total} home (need ${r.need}) in ${r.seconds.toFixed(1)}s, flight at ${L.def.time}s, ${r.log.length} orders ${r.problem ? '\n  PROBLEM ' + r.problem : ''}`);
    r.state.bags.filter((b) => b.phase !== 'home').forEach((b) => console.log(`  not home: ${b.id + 1} ${describe(b)}`));
    const n = r.log.filter((l) => l.cmd.type !== 'pack').length;
    const goal = (x: typeof r) => (k === 'gold' ? x.gold : x.passed) && !x.problem;
    const tight: string[] = [];
    for (let i = 0; i < n; i++) if (!goal(runScript(L, sol[k], { delay: 15, delayAt: i }))) tight.push(String(i + 1));
    console.log(`  a quarter-second slip breaks: ${tight.length ? 'orders ' + tight.join(', ') : 'nothing'}`);
  }
}
