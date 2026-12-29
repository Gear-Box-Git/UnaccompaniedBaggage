// Art bench screenshots: node dev/shot.mjs out-dir [--size=1600x900] name="code" ...   (server on 5201)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [dir, ...rest] = process.argv.slice(2), size = /--size=(\d+)x(\d+)/.exec(rest.join(' ')) ?? [0, 1600, 900], jobs = rest.filter((r) => !r.startsWith('--'));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +size[1], height: +size[2] } });
p.on('console', (m) => { if (m.type() !== 'debug' && !/GPU stall|swiftshader|\[vite\]/i.test(m.text())) console.log(m.type(), m.text()); });
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack));
await p.goto('http://localhost:5201/dev/art.html'); await p.waitForFunction('window.ub', null, { timeout: 60000 }); await p.waitForTimeout(500);
for (const j of jobs) {
  const i = j.indexOf('='), r = await p.evaluate(`(async()=>{${j.slice(i + 1)}})()`).catch((e) => console.log(String(e)));
  if (r !== undefined) console.log(j.slice(0, i), JSON.stringify(r));
  await p.waitForTimeout(900); await p.screenshot({ path: `${dir}/${j.slice(0, i)}.png` });
}
await b.close();
