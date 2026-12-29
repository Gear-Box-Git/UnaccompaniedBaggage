/**
 * Unzips a downloaded release file into an empty folder, starts it and plays a level:
 *   node tools/smoke.mjs release/unaccompanied-baggage-1.0.0-linux-x64.zip [folder for pictures]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = path.resolve(process.argv[2]), pics = path.resolve(process.argv[3] ?? 'out/smoke'), at = mkdtempSync(path.join(tmpdir(), 'ub-smoke-'));
mkdirSync(pics, { recursive: true });
if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', file, '-C', at]); else if (process.platform === 'darwin') execFileSync('ditto', ['-x', '-k', file, at]); else execFileSync('unzip', ['-q', file, '-d', at]);
const dir = path.join(at, readdirSync(at)[0]), tag = path.join(pics, path.basename(file, '.zip'));
let result;
if (file.includes('-web')) {
  let pw; for (const from of ['/opt/node22/lib/node_modules/', path.resolve('x.js')]) try { pw = createRequire(from)('playwright'); break; } catch { /* next */ }
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { if (/^https?:/.test(r.url())) errors.push(`network: ${r.url()}`); });
  await p.goto(`${pathToFileURL(path.join(dir, 'index.html'))}?test`); await p.waitForFunction('window.ub', null, { timeout: 60000 }); await p.waitForTimeout(2000); await p.screenshot({ path: `${tag}-title.png` });
  await p.evaluate('ub.go("play","belts-2")'); await p.evaluate('ub.jump(16,"gold")'); await p.waitForTimeout(1000); await p.screenshot({ path: `${tag}-level.png` });
  await p.evaluate('ub.jump(27.5,"gold"), ub.play.togglePause()'); await p.waitForFunction('!!ub.play.state.over', null, { timeout: 90000 }); const gold = await p.evaluate('ub.play.session.gold'); await p.waitForTimeout(1500); await p.screenshot({ path: `${tag}-results.png` });
  result = { ok: gold && !errors.length, gold, errors }; await b.close();
} else {
  const exe = process.platform === 'win32' ? path.join(dir, 'Unaccompanied Baggage.exe') : process.platform === 'darwin' ? path.join(dir, 'Unaccompanied Baggage.app/Contents/MacOS/Unaccompanied Baggage') : path.join(dir, 'unaccompanied-baggage');
  const headless = process.platform === 'linux' && !process.env.DISPLAY;
  const r = spawnSync(headless ? 'xvfb-run' : exe, headless ? ['-a', '-s', '-screen 0 1280x720x24', exe] : [], { env: { ...process.env, UB_SMOKE: tag }, stdio: ['ignore', 'ignore', 'pipe'], timeout: 240000, encoding: 'utf8' });
  result = existsSync(`${tag}.json`) ? JSON.parse(readFileSync(`${tag}.json`, 'utf8')) : { ok: false, status: r.status, signal: r.signal, stderr: r.stderr?.slice(-1500) };
}
// Small pictures go into the log, where they can be read even if the full ones cannot be fetched.
const { thumbs = {} } = result; delete result.thumbs; for (const [n, d] of Object.entries(thumbs)) console.log(`thumb ${n} ${d}`);
console.log(path.basename(file), JSON.stringify(result));
process.exitCode = result.ok ? 0 : 1;
