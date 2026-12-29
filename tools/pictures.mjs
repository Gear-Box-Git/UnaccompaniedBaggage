// The pictures in the README, taken from the running game: node tools/pictures.mjs URL
import { chromium } from './playwright.mjs';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(`${process.argv[2]}?test`); await p.waitForFunction('window.ub');
const shot = async (n) => { await p.screenshot({ path: `docs/pictures/${n}.jpg`, type: 'jpeg', quality: 86 }); };
await p.waitForTimeout(3500); await shot('title');
for (const [id, t] of [['belts-2', 11], ['checkin-4', 16], ['dutyfree-rescue', 20], ['wetfloor-5', 20], ['rooftop-2', 18], ['hold-rescue', 30]]) {
  await p.evaluate(([i, s]) => { ub.go('play', i); ub.jump(s); }, [id, t]); await p.waitForTimeout(700); await p.keyboard.press('Space'); await p.waitForTimeout(500); await shot(id); await p.keyboard.press('Space');
}
await b.close();
