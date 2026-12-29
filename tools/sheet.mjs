// A picture of every level part-way through its gold answer: node tools/sheet.mjs URL outdir [fraction] [workers]
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [url, out, frac = '0.45', workers = '3', only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ids = readdirSync('levels').map((f) => f.replace('.json', '')).filter((i) => i.startsWith(only));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: Number(workers) }, async () => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('PAGEERROR', e.stack));
  await p.goto(`${url}?test`); await p.waitForFunction('window.ub', null, { timeout: 60000 });
  for (let id; (id = ids.shift());) {
    const t = JSON.parse(readFileSync(`levels/${id}.json`, 'utf8')).time / 2;
    await p.evaluate(([i]) => window.ub.go('play', i), [id]); await p.evaluate((s) => window.ub.jump(s), Math.round(t * Number(frac)));
    await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${id}.jpg`, type: 'jpeg', quality: 80 });
  }
}));
await b.close();
