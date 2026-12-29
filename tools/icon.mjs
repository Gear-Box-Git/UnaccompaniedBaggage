// Draws the app icon from the game's own bag: node tools/icon.mjs URL-of-dev-server
import { execFileSync as run } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${process.argv[2]}dev/icon.html`); await p.waitForFunction('window.icon', null, { timeout: 60000 });
const png = Buffer.from((await p.evaluate('window.icon')).split(',')[1], 'base64'); await b.close();
mkdirSync('public', { recursive: true }); mkdirSync('/tmp/ic', { recursive: true }); writeFileSync('/tmp/ic/1024.png', png);
const size = (n) => { run('ffmpeg', ['-v', 'error', '-y', '-i', '/tmp/ic/1024.png', '-vf', `scale=${n}:${n}:flags=lanczos`, `/tmp/ic/${n}.png`]); return readFileSync(`/tmp/ic/${n}.png`); };
writeFileSync('public/icon.png', size(512));
// .ico and .icns are both simple boxes around PNG files.
const ico = [16, 32, 48, 256].map((n) => [n, size(n)]), head = Buffer.alloc(6 + 16 * ico.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(ico.length, 4);
let at = head.length; ico.forEach(([n, d], i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(at, o + 12); at += d.length; });
writeFileSync('desktop/icon.ico', Buffer.concat([head, ...ico.map((x) => x[1])]));
const box = (t, d) => { const h = Buffer.alloc(8); h.write(t); h.writeUInt32BE(d.length + 8, 4); return Buffer.concat([h, d]); };
writeFileSync('desktop/icon.icns', box('icns', Buffer.concat([box('ic07', size(128)), box('ic08', size(256)), box('ic09', size(512)), box('ic10', png)])));
rmSync('/tmp/ic', { recursive: true });
