// Takes screenshots of the running game: node tools/shot.mjs URL out-prefix "js to run" [seconds...]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [url, out, code = '', ...times] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(m.type(), m.text()); });
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack));
await p.goto(url); await p.waitForFunction('window.ub', null, { timeout: 60000 }); await p.waitForTimeout(1500);
if (code) await p.evaluate(code);
for (const [i, t] of (times.length ? times : ['0']).entries()) {
  if (Number(t)) await p.evaluate(`window.ub.jump?.(${t})`);
  await p.waitForTimeout(700); await p.screenshot({ path: `${out}-${i}.png` });
}
await b.close();
