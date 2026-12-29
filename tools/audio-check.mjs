// Renders every tune, effect, loop and footstep offline in a headless browser and checks the result: node tools/audio-check.mjs [--full] [--out folder]
// --full plays each tune all the way round. --out also saves the tunes as WAV files, to listen to.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? '/opt/node22/lib/node_modules/')('playwright');
const full = process.argv.includes('--full'), out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, configFile: false, cacheDir: '/tmp/ub-audio-cache', logLevel: 'error', server: { port: 5203, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
await server.listen();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await browser.newPage();
const bad = [], check = (ok, what) => { if (!ok) bad.push(what); };
page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
const run = (f, ...a) => page.evaluate(([f, a]) => window.bench[f](...a), [f, a]);
const line = (id, s) => console.log(`${id.padEnd(18)} peak ${String(s.peak).padStart(6)}  loudness ${String(s.rms).padStart(6)}  loudest ${String(s.loudest).padStart(6)} dB  longest gap ${s.gap.toFixed(2)} s${s.dropped ? `  ${s.dropped} notes dropped` : ''}`);
/** What every sound must satisfy: heard, never clipped, no standing offset. */
const sane = (id, s) => { check(Number.isFinite(s.rms), `${id}: not a number`); check(s.peak < -0.4, `${id}: peak ${s.peak} dB`); check(s.peak > -42, `${id}: silent`); check(s.dc < 0.002, `${id}: offset ${s.dc}`); check(s.high < 0.25, `${id}: too much treble, ${s.high}`); };
const save = async (id) => {
  if (!out) return;
  const pcm = Buffer.from(await page.evaluate(() => window.bench.wav()), 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  mkdirSync(out, { recursive: true }); writeFileSync(`${out}/${id}.wav`, Buffer.concat([h, pcm]));
};
try {
  await page.goto('http://localhost:5203/dev/audio.html'); await page.waitForFunction('window.bench', null, { timeout: 60000 });
  const b = await page.evaluate(() => { const { tunes, sounds, loops, kinds, surfaces, lengths } = window.bench; return { tunes, sounds, loops, kinds, surfaces, lengths }; });
  const long = b.tunes.filter((t) => !['pass', 'gold', 'missed'].includes(t)), loud = [];
  console.log('Tunes');
  for (const id of b.tunes) {
    const cue = !long.includes(id), s = await run('tune', id, cue ? b.lengths[id] + 0.6 : full ? b.lengths[id] + 5 : 30);
    line(id, s); sane(id, s); await save(id);
    if (!cue) { loud.push(s.rms); check(s.gap < 0.6, `${id}: ${s.gap.toFixed(2)} s of silence`); check(s.rms > -25 && s.rms < -16, `${id}: loudness ${s.rms}`); check(s.dropped === 0, `${id}: ran out of voices ${s.dropped} times`); }
  }
  check(Math.max(...loud) - Math.min(...loud) < 4, `tunes differ in loudness by ${(Math.max(...loud) - Math.min(...loud)).toFixed(1)} dB`);
  console.log('\nJoins');
  for (const id of long) { const s = await run('seam', id, 6); line(`${id} join`, s); sane(`${id} join`, s); check(s.gap < 0.6, `${id} join: gap ${s.gap}`); check(s.jump < 0.45, `${id} join: click ${s.jump.toFixed(2)}`); }
  console.log('\nTime stopped, rewound, last ten seconds');
  const plan = [{ mode: 'ready', until: 2 }, { mode: 'play', until: 5 }, { mode: 'pause', until: 8 }, { mode: 'rewind', until: 11 }, { mode: 'pause', until: 12 }, { mode: 'fast', until: 14 }, { mode: 'play', until: 24 }];
  for (const id of ['checkin', 'wetfloor', 'hold']) { const s = await run('flow', id, plan, 24); line(`${id} moods`, s); sane(`${id} moods`, s); check(s.gap < 0.8, `${id} moods: gap ${s.gap}`); await save(`${id}-moods`); }
  console.log('\nFanfares');
  for (const [name, cue] of [['passed', 'pass'], ['gold', 'gold'], ['missed', 'missed']]) { const s = await run('verdict', name); line(`${name} and after`, s); sane(name, s); check(s.gap < 1, `${name}: gap ${s.gap}`); check(s.heard.join() === `checkin,${cue},checkin`, `${name}: heard ${s.heard}`); await save(`${name}-after`); }
  console.log('\nEffects');
  for (const id of b.sounds) { const s = await run('sound', id, id === 'bank' ? 50 : 3); line(id, s); sane(id, s); check(s.loudest < -11, `${id}: too loud, ${s.loudest}`); }
  for (const id of b.loops) { const s = await run('loop', id, 0.2); line(`loop ${id}`, s); sane(`loop ${id}`, s); check(s.gap < 0.3, `loop ${id}: gap ${s.gap}`); }
  console.log('\nFootsteps');
  const steps = {};
  for (const k of b.kinds) { const s = (steps[k] = await run('walk', [k], 4)); line(k, s); sane(k, s); }
  const many = await run('walk', Array.from({ length: 60 }, (_, i) => ['regular', 'little', 'briefcase'][i % 3]), 4), withTrunk = await run('walk', [...Array.from({ length: 59 }, (_, i) => ['regular', 'little', 'briefcase'][i % 3]), 'trunk'], 4);
  line('sixty bags', many); line('and one Trunk', withTrunk);
  check(many.loudest - steps.regular.loudest < 14, 'a crowd is too loud'); check(withTrunk.peak > many.peak + 2, 'a Trunk is lost in the crowd'); check(steps.trunk.loudest > steps.regular.loudest + 5, 'a Trunk is not heavy enough');
  console.log('\nEverything at once');
  const riot = await run('riot', 9.5); line('riot', riot); sane('riot', riot); await save('riot');
  const cost = await run('cost', 240);
  console.log(`\nCost on the main thread: ${cost.mean.toFixed(2)} ms a frame, worst ${cost.worst.toFixed(1)} ms`); check(cost.mean < 1.5, `costs ${cost.mean.toFixed(2)} ms a frame`);
} finally { await browser.close(); await server.close(); }
console.log(bad.length ? `\n${bad.length} problems\n- ${bad.join('\n- ')}` : '\nAll good.');
process.exit(bad.length ? 1 : 0);
