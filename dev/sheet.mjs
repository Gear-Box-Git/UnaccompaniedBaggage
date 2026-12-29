// Contact sheets of story scenes: node dev/sheet.mjs out.png "scene=intro&sheet=8" [out2.png "..."]...
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const jobs = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (let i = 0; i < jobs.length; i += 2) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|deprecated/i.test(m.text())) console.log(m.type(), m.text()); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.stack));
  await p.goto(`http://localhost:5207/dev/story.html?${jobs[i + 1]}`);
  try { await p.waitForFunction('window.ub', null, { timeout: 30000 }); } catch { console.log('timed out', jobs[i + 1]); await p.close(); continue; }
  const sheet = jobs[i + 1].includes('sheet='), h = await p.evaluate("(() => { const c = [...document.querySelectorAll('canvas')].pop(); return [c.width, c.height]; })()");
  if (sheet) { await p.setViewportSize({ width: h[0], height: h[1] }); console.log(jobs[i + 1], JSON.stringify(await p.evaluate('window.ub'))); }
  await p.screenshot({ path: jobs[i] }); await p.close();
}
await b.close();
