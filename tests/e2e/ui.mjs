/**
 * Drives the real interface in a browser: mouse, keyboard, gamepad, touch and two players.
 *   node tests/e2e/ui.mjs [--url http://localhost:5202/] [--shots folder] [--only mouse,keys,pad,touch,two,missed,settings,first,editor,file,room,shots]
 * Without --url it starts its own server. Exits non-zero if anything is wrong.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; };
const root = fileURLToPath(new URL('../..', import.meta.url)), only = arg('only')?.split(','), shots = arg('shots');
let url = arg('url'), server = null, failed = 0;
if (!url) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5298', '--strictPort'], { cwd: root, stdio: 'ignore' }); url = 'http://localhost:5298/';
  for (let i = 0; i < 60; i++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 250)); }
}
if (shots) mkdirSync(shots, { recursive: true });
let browser = null; const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ok = (what, yes) => { if (yes) console.log(`  ok  ${what}`); else { failed++; console.log(`  NO  ${what}`); } };
/** Check-in passed, so that belts are open. */
const passed = { version: 1, seen: ['intro', 'checkin'], levels: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`checkin-${n}`, { passed: true, home: 5, time: 40 }])), settings: { quality: 'low' } };

async function open({ size = [960, 540], save = passed, touch = false, pad = false, query = '?test', at = url } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(({ s, p }) => {
    if (s && !localStorage.getItem('unaccompanied-baggage')) localStorage.setItem('unaccompanied-baggage', JSON.stringify(s));
    if (p) { window.pad = { id: 'Test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; navigator.getGamepads = () => [window.pad, null, null, null]; }
  }, { s: save, p: pad });
  const page = await ctx.newPage(), bad = [];
  page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
  await page.goto(`${at}${query}`); await page.waitForFunction('window.ub', null, { timeout: 60000 });
  const g = {
    page, bad, ctx, close: async () => { ok(`no errors in the console${bad.length ? `: ${bad.slice(0, 3).join(' | ')}` : ''}`, !bad.length); await ctx.close(); },
    screen: () => page.evaluate('ub.screen()'), until: (f, a, t = 90000) => page.waitForFunction(f, a, { timeout: t, polling: 'raf' }),
    get: (js) => page.evaluate(js), state: () => page.evaluate(() => ({ tick: ub.play.state.tick, flow: ub.play.flow, home: ub.play.session.home, over: ub.play.state.over, bags: ub.play.state.bags.map((b) => ({ phase: b.phase, items: [...b.items], open: b.open, x: b.x / 1000 })) })),
    where: (i) => page.evaluate((n) => { const w = ub.view.crowd.where(n); return ub.view.toScreen(w.x, w.y + 0.5); }, i),
    /** Runs until a bag meets a test, then stops time. */
    async when(js, pause) { await this.until(`(() => { const b = ub.play.state.bags, s = ub.play.session; if (!(${js})) return false; return true; })()`); await pause(); await this.until('ub.play.flow === "pause"'); if (process.env.TRACE) console.log(js, JSON.stringify(await this.state())); },
  };
  return g;
}
/** The gold answer to Mind the Gap, told as things to wait for and things to do. */
async function gold(g, on) {
  await g.when('b[0].phase === "walk"', on.pause); await on.pack(0, 'spring'); ok('bag 1 has the spring', (await g.state()).bags[0].items[0] === 'spring'); await on.play();
  await g.when('b[1].phase === "walk"', on.pause); await on.pack(1, 'ladder'); ok('bag 2 has the ladder', (await g.state()).bags[1].items[0] === 'ladder'); await on.play();
  await g.when('b[0].x >= 6300', on.pause); await on.open(0, 1); ok('bag 1 is open', (await g.state()).bags[0].open); await on.play();
  await g.when('b[1].x >= 11000 && b[1].phase === "walk"', on.pause); await on.open(1, -1); ok('bag 2 is open', (await g.state()).bags[1].open); await on.play();
  await g.when('s.home >= 5', on.pause); await on.close(0); ok('bag 1 is closed', !(await g.state()).bags[0].open); await on.play();
  await g.when('b[0].x >= 12000', on.pause); await on.close(1); await on.play();
  await g.until('ub.screen() === "results"');
  const s = await g.state(); ok('all seven are home', s.home === 7);
  ok('the gold tag is saved', await g.get('JSON.parse(localStorage.getItem("unaccompanied-baggage")).levels["belts-2"].gold === true'));
}

const tests = {
  async mouse() {
    const g = await open(), { page } = g, tap = async (s) => page.locator(s).click();
    await tap('.title button:has-text("Departures")'); ok('the board opens', (await g.screen()) === 'board');
    await tap('.row:has-text("Rooftop")'); ok('a closed gate says why', /opens/.test(await page.locator('.board .note').innerText()) && (await g.screen()) === 'board');
    await tap('.row:has-text("Baggage belts")'); ok('the area opens', (await g.screen()) === 'area');
    await tap('.row:has-text("Mind the Gap")'); ok('the level opens', (await g.screen()) === 'play');
    const drag = async (a, b, steps = 6) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps }); await page.mouse.up(); };
    // Straight to the button's place: looking it up each time is slower than the bags are.
    const r0 = await page.locator('.tc.main').boundingBox(), toggle = () => page.mouse.click(r0.x + r0.width / 2, r0.y + r0.height / 2); await toggle();
    await gold(g, {
      pause: toggle, play: toggle,
      async pack(i, item) {
        const r = await page.locator(`[data-item=${item}]`).boundingBox(), from = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        if (item === 'spring') await drag(from, await g.where(i)); else { await page.mouse.click(from.x, from.y); const p = await g.where(i); await page.mouse.move(p.x, p.y, { steps: 3 }); await page.mouse.click(p.x, p.y); }
      },
      async open(i, d) { const p = await g.where(i); await drag(p, { x: p.x + d * 60, y: p.y + 4 }); }, async close(i) { const p = await g.where(i); await page.mouse.click(p.x, p.y); },
    });
    if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/gold.png` }); }
    const end = (await g.state()).tick; await page.keyboard.down('KeyR'); await page.waitForTimeout(1200); const mid = await g.state(); await page.keyboard.up('KeyR'); await page.waitForTimeout(200); const after = await g.state();
    ok('holding R on the results goes back', (await g.screen()) === 'play' && mid.tick < end && after.flow === 'pause' && after.over === null);
    const bar = await page.locator('.timebar').boundingBox(); await drag({ x: bar.x + bar.width * 0.4, y: bar.y + bar.height / 2 }, { x: bar.x + bar.width * 0.2, y: bar.y + bar.height / 2 });
    const back = await g.state(); ok('the time bar goes back', Math.abs(back.tick - 720) < 25);
    await drag({ x: bar.x + bar.width * 0.2, y: bar.y + bar.height / 2 }, { x: bar.x + bar.width * 0.95, y: bar.y + bar.height / 2 }); ok('and forward again to where it was', (await g.state()).home >= after.home);
    await g.close();
  },
  async keys() {
    const g = await open(), { page } = g, k = async (c) => { await page.keyboard.press(c); await page.waitForTimeout(40); };
    const seek = async (text, dirs = ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) => { for (let i = 0; i < 24; i++) { if ((await g.get('document.activeElement?.closest("button")?.innerText ?? ""')).replace(/\s+/g, ' ').includes(text)) return true; await k(dirs[i % dirs.length]); } return false; };
    ok('arrows reach Departures', await seek('Departures')); await k('Enter'); ok('Enter opens the board', (await g.screen()) === 'board');
    ok('focus can be seen', await g.get('document.activeElement.matches(":focus-visible")'));
    ok('arrows reach Baggage belts', await seek('Baggage belts', ['ArrowUp'])); await k('Enter'); ok('arrows reach the level', await seek('Mind the Gap', ['ArrowDown'])); await k('Enter');
    ok('the level opens', (await g.screen()) === 'play');
    const choose = async (i) => { for (let n = 0; n < 16; n++) { if ((await g.get('ub.play.actors[0].bag')) === i) return; await k(n < 8 ? 'ArrowRight' : 'ArrowLeft'); } ok(`bag ${i + 1} can be chosen`, false); };
    await k('Space');
    await gold(g, {
      pause: () => k('Space'), play: () => k('Space'), pack: async (i, item) => { await choose(i); if (item === 'ladder') await k('Digit1'); else { while ((await g.get('ub.play.actors[0].held')) !== item) await k('KeyE'); await choose(i); await k('Enter'); } },
      open: async (i, d) => { await choose(i); const c = d > 0 ? 'KeyD' : 'KeyA'; await page.keyboard.down(c); await page.waitForTimeout(150); ok('holding shows where it reaches', (await g.get('ub.play.actors[0].aim')) === d); await page.keyboard.up(c); await page.waitForTimeout(60); }, close: async (i) => { await choose(i); await k('KeyS'); },
    });
    ok('the results have focus', await g.get('!!document.activeElement.closest(".results")'));
    await k('Escape'); ok('Escape leaves', (await g.screen()) === 'area'); await k('Escape'); await k('Escape'); ok('and leaves again', (await g.screen()) === 'title');
    await g.close();
  },
  async pad() {
    const g = await open({ pad: true }), { page } = g;
    const set = (js) => g.get(`(() => { const p = window.pad; ${js} })()`), frames = () => g.get('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');
    // Pressed and let go inside the page, so that a slow test machine does not turn a press into a hold.
    const press = (on, off) => g.get(`(async () => { const p = window.pad, two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); ${on}; await two(); ${off}; await two(); })()`);
    const b = (n) => press(`p.buttons[${n}] = { pressed: true, value: 1 }`, `p.buttons[${n}] = { pressed: false, value: 0 }`), ax = (n, v) => press(`p.axes[${n}] = ${v}`, `p.axes[${n}] = 0`);
    for (let i = 0; i < 20 && !(await g.get('document.activeElement?.closest("button")?.innerText ?? ""')).includes('Departures'); i++) await ax(1, 1);
    await b(0); ok('A opens the board', (await g.screen()) === 'board');
    for (let i = 0; i < 9 && !(await g.get('document.activeElement?.ariaLabel ?? ""')).includes('Baggage belts'); i++) await b(12);
    await b(0); for (let i = 0; i < 9 && !(await g.get('document.activeElement?.ariaLabel ?? ""')).includes('Mind the Gap'); i++) await b(13);
    await b(0); ok('the level opens', (await g.screen()) === 'play'); ok('buttons wear pad names', (await page.locator('.tc.main kbd').innerText()) === 'Y');
    const choose = async (i) => { for (let n = 0; n < 16; n++) { if ((await g.get('ub.play.actors[0].bag')) === i) return; await ax(0, n < 8 ? 1 : -1); } ok(`bag ${i + 1} can be chosen`, false); };
    await b(3);
    await gold(g, {
      pause: () => b(3), play: () => b(3), pack: async (i, item) => { for (let n = 0; n < 5 && (await g.get('ub.play.actors[0].held')) !== item; n++) await b(5); await choose(i); await b(0); },
      open: async (i, d) => { await choose(i); if (d > 0) await ax(2, 1); else await b(14); }, close: async (i) => { await choose(i); await b(1); },
    });
    const end = (await g.state()).tick; await set('p.buttons[6] = { pressed: true, value: 1 }'); await page.waitForTimeout(1300); await set('p.buttons[6] = { pressed: false, value: 0 }'); await frames(); await frames();
    const s = await g.state(); ok('the left trigger rewinds from the results', (await g.screen()) === 'play' && s.tick < end && s.flow === 'pause');
    await g.get('ub.go("title"); ub.go("editor")'); await page.locator('button:has-text("New level")').click(); await b(1); ok('in the editor, B closes a box', (await g.screen()) === 'editor' && !(await page.locator('dialog[open]').count()));
    await page.locator('button:has-text("New level")').click(); await page.locator('dialog button:has-text("Gap")').click(); await b(9); ok('Start leaves the workbench, with the level kept', await page.locator('.ed-home').isVisible() && await g.get('ub.shell.saves.custom().length') === 1); await b(9); ok('and then the editor', (await g.screen()) === 'title'); await g.get('ub.go("play", "belts-2")');
    await b(9); ok('Start pauses', (await g.screen()) === 'pause'); await b(1); ok('B goes back', (await g.screen()) === 'play');
    await g.close();
  },
  async touch() {
    const g = await open({ size: [844, 390], touch: true }), { page } = g, cdp = await g.ctx.newCDPSession(page);
    await page.locator('.title button:has-text("Continue")').tap(); ok('Continue starts a level', (await g.screen()) === 'play');
    await g.get('ub.go("play", "belts-2")'); await page.waitForTimeout(300);
    const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id: p.id ?? id })) }), mid = async (s) => { const r = await page.locator(s).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const small = await g.get('[...document.querySelectorAll(".hud button")].filter((e) => e.offsetParent && Math.min(e.offsetWidth, e.offsetHeight) < 42).length'); ok('every button is big enough for a thumb', small === 0);
    await page.locator('.tc.main').tap(); await g.when('b[1].phase === "walk"', () => page.locator('.tc.main').tap());
    const from = await mid('[data-item=ladder]'), to = await g.where(0); await send('touchStart', [from]); for (let i = 1; i <= 5; i++) await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }]); await send('touchEnd', []); await page.waitForTimeout(80);
    ok('a finger drags the ladder to a bag', (await g.state()).bags[0].items[0] === 'ladder');
    const a = await mid('[data-item=spring]'), p = await g.where(0), q = await g.where(1);
    await send('touchStart', [{ ...a, id: 1 }]); await send('touchMove', [{ x: q.x, y: q.y - 30, id: 1 }]); await send('touchStart', [{ x: q.x, y: q.y - 30, id: 1 }, { ...p, id: 2 }]); await send('touchMove', [{ x: q.x, y: q.y, id: 1 }, { x: p.x + 50, y: p.y, id: 2 }]); await send('touchEnd', [{ x: q.x, y: q.y, id: 1 }]); await send('touchEnd', []); await page.waitForTimeout(80);
    const s = await g.state(); ok('two fingers do two things at once', s.bags[1].items[0] === 'spring' && s.bags[0].open);
    const w = await mid('.rew'); await send('touchStart', [w]); await page.waitForTimeout(500); await send('touchEnd', []); await page.waitForTimeout(100); ok('holding the button rewinds', (await g.state()).tick < s.tick);
    ok('nothing scrolls', await g.get('scrollX === 0 && scrollY === 0 && document.documentElement.scrollWidth <= innerWidth'));
    await g.close();
  },
  async two() {
    const g = await open(), { page } = g;
    await page.locator('.title button:has-text("Two players")').click(); await page.locator('.row:has-text("Baggage belts")').click(); await page.locator('.row:has-text("Mind the Gap")').click();
    ok('there are two players', (await g.get('ub.play.actors.length')) === 2);
    await page.locator('.tc.main').click(); await g.when('b[1].phase === "walk"', () => page.locator('.tc.main').click());
    await page.locator('[data-item=ladder]').click(); await page.keyboard.press('Comma'); await page.waitForTimeout(80);
    ok('both hold something from one shelf', JSON.stringify(await g.get('ub.play.actors.map((a) => a.held)')) === '["ladder","spring"]');
    await page.keyboard.press('Comma'); await page.keyboard.press('Comma'); ok('nobody can take what the other holds', (await g.get('ub.play.actors[1].held')) !== 'ladder');
    if (shots) await page.screenshot({ path: `${shots}/two.png` });
    for (let i = 0; i < 6 && (await g.get('ub.play.actors[1].bag')) !== 0; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(40); }
    await page.keyboard.press('KeyM'); const p = await g.where(1); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(80);
    const s = await g.state(); ok('each gives theirs to a bag', s.bags[0].items[0] === 'spring' && s.bags[1].items[0] === 'ladder');
    await page.keyboard.down('KeyO'); await page.keyboard.down('KeyA'); await page.waitForTimeout(120); ok('both see where theirs would reach', await g.get('ub.play.actors.every((a) => a.aim) && ub.view.ghosts.every((q) => q.busy)')); if (shots) await page.screenshot({ path: `${shots}/two-aim.png` }); await page.keyboard.press('KeyS'); await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyO'); await page.waitForTimeout(80); ok('player 2 can open him', (await g.state()).bags[0].open);
    await g.close();
  },
  async missed() {
    const g = await open(), { page } = g; await g.get('ub.go("play", "belts-2")');
    await page.keyboard.press('KeyF'); await g.until('ub.screen() === "missed"'); ok('losing everyone misses the flight', true); if (shots) await page.screenshot({ path: `${shots}/missed.png` });
    const s = await g.state(), r = await page.locator('.missed .big.gold').boundingBox(); await page.mouse.move(r.x + 40, r.y + 20); await page.mouse.down(); await page.waitForTimeout(900); const m = await g.state(); await page.mouse.up(); await page.waitForTimeout(150);
    ok('holding its main button rewinds', m.tick < s.tick && (await g.screen()) === 'play' && (await g.state()).flow === 'pause');
    await page.keyboard.press('KeyG'); ok('leaving early is refused before enough are home', (await g.state()).over === null);
    // The plain answer, then close the gate early and use Save the last bag.
    await g.get('ub.jump(20, "ordinary")'); await page.keyboard.press('Space'); await g.until('ub.play.canFinish || ub.play.state.over'); await page.keyboard.press('KeyG'); await g.until('ub.screen() === "results"'); ok('six home is a pass', (await g.state()).home === 6);
    if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/passed.png` }); }
    const t = (await g.state()).tick; await page.locator('.results .big.gold').click(); await g.until('!ub.play.busy && ub.play.flow === "pause"'); const u = await g.state(); ok('Save the last bag rewinds instead of restarting', u.tick > 0 && u.tick < t && u.over === null && u.bags[0].phase !== 'lost');
    const n = await g.get('ub.play.session.log.length'); await page.keyboard.press('KeyZ'); await g.until('!ub.play.busy'); ok('undo takes back one order', (await g.get('ub.play.session.log.length')) === n - 1);
    await g.close();
  },
  async settings() {
    const g = await open(), { page } = g, tab = (t) => page.locator(`.tabs button:has-text("${t}")`).click();
    await page.locator('.title button:has-text("Settings")').click(); await tab('Controls');
    const row = page.locator('.bindrow:has(span:text-is("Rewind"))'); await row.locator('.key').first().click(); await page.waitForTimeout(60); await page.keyboard.press('Space'); await page.waitForTimeout(60);
    ok('a taken key swaps and says so', /Play or pause/.test(await page.locator('.keyhead .note').innerText())); ok('the menu stays open', (await g.screen()) === 'settings');
    await tab('Picture'); await page.locator('.field:has-text("Text size") button:has-text("Largest")').click(); await page.locator('.field:has-text("High contrast") button:text-is("On")').click(); await page.locator('.field:has-text("Less movement") button:text-is("On")').click();
    if (shots) await page.screenshot({ path: `${shots}/settings-large.png` });
    await tab('Playing'); await page.locator('.field:has-text("Flight clock") button:text-is("Off")').click();
    await page.reload(); await page.waitForFunction('window.ub');
    const s = await g.get('ub.shell.saves.data.settings'); ok('settings are remembered', s.bindings.keys.rewind === 'Space' && s.bindings.keys.pause === 'KeyR' && s.textSize === 1.45 && s.contrast === 'on' && s.clock === false); ok('and used', await g.get('document.documentElement.matches(".calm.contrast") && ub.view.opts.calm'));
    await g.get('ub.go("play", "belts-2")'); await page.keyboard.press('KeyR'); await page.waitForTimeout(300); ok('the new pause key plays', (await g.state()).flow === 'play'); ok('the flight waits', /waits/.test(await page.locator('.pill.clock').innerText()));
    if (shots) await page.screenshot({ path: `${shots}/large-text.png` });
    await page.keyboard.press('Escape'); await page.locator('.pause button:has-text("Settings")').click(); await tab('Playing'); await page.locator('.field:has-text("Flight clock") button:text-is("On")').click(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); ok('the clock comes back mid flight', /leaves/i.test(await page.locator('.pill.clock').innerText()) && (await g.screen()) === 'play');
    await g.get('ub.go("title")'); await page.locator('.title button:has-text("Settings")').click(); await tab('Progress'); await g.get('localStorage.setItem("unaccompanied-baggage-editor", "{}")'); await page.locator('button:has-text("Erase progress")').click(); ok('erasing asks first', (await g.screen()) === 'confirm'); await page.locator('button:has-text("Erase it")').click();
    ok('progress is gone, settings stay', await g.get('Object.keys(ub.shell.saves.data.levels).length === 0 && localStorage.getItem("unaccompanied-baggage-editor") === null && ub.shell.saves.data.settings.textSize === 1.45'));
    await g.close();
  },
  /** The way a new player really starts, with scenes, curtains and pausing in the background all on. */
  async first() {
    const g = await open({ save: {}, query: '' }), { page } = g;
    await page.locator('.title .huge').click(); await g.until('ub.screen() === "scene"'); await page.waitForTimeout(1200); await page.keyboard.press('Space'); await g.until('ub.screen() === "play"'); ok('Play shows the opening, then the first flight', await g.get('ub.play.level.def.id === "checkin-1" && ub.shell.saves.data.seen.includes("intro")'));
    await g.until('!document.querySelector(".curtain.on")'); await page.keyboard.press('Space'); await g.until('ub.play.state.tick > 30'); await g.get('window.dispatchEvent(new Event("blur"))'); ok('looking away pauses', (await g.state()).flow === 'pause');
    await page.keyboard.press('KeyH'); ok('hints open', (await g.screen()) === 'hints'); for (let i = 0; i < 3; i++) await page.locator('.hints .big.gold').click(); ok('three hints, then the answer', await page.locator('.hints button:has-text("Watch it done")').isVisible());
    await page.locator('.hints button:has-text("Watch it done")').click(); await g.until('ub.play.replaying && ub.play.state.tick > 60'); await page.keyboard.press('KeyF'); await g.until('!ub.play.replaying'); ok('after watching it is your turn, with nothing won', (await g.state()).flow === 'ready' && await g.get('!ub.shell.saves.best("checkin-1").passed'));
    await g.close();
  },
  async editor() {
    const g = await open(), { page } = g; await page.locator('.title button:has-text("Level editor")').click(); await page.locator('button:has-text("New level")').click(); await page.locator('button:has-text("Blank")').click(); await page.waitForTimeout(400);
    await page.locator('.editor button:has-text("Test")').first().click(); await g.until('ub.screen() === "play"'); await page.keyboard.press('KeyF'); await g.until('ub.screen() === "results" || ub.screen() === "missed"'); ok('a new level can be tried', true);
    await page.locator('button:has-text("Back to the editor")').click(); await page.waitForTimeout(300); ok('and leads back to the editor', (await g.screen()) === 'editor' && await page.locator('.editor').isVisible()); if (shots) await page.screenshot({ path: `${shots}/editor.png` });
    await g.close();
  },
  /** The built game is one page that also runs by double-clicking it. */
  // (No save is planted here: on file:// a script that runs that early sees empty storage after a reload.)
  async file() {
    const dir = mkdtempSync(join(tmpdir(), 'ub-build-')), r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--emptyOutDir'], { cwd: root, encoding: 'utf8' });
    ok(`it builds into one file${r.status ? `: ${r.stderr.slice(-300)}` : ''}`, r.status === 0 && readdirSync(dir).filter((f) => /\.(js|css|html)$/.test(f) || f === 'assets').join() === 'index.html');
    try {
      const g = await open({ at: pathToFileURL(join(dir, 'index.html')).href, save: null }), { page } = g, asked = []; page.on('request', (q) => { if (/^https?:/.test(q.url())) asked.push(q.url()); });
      await g.get('ub.go("play", "belts-2"); ub.jump(27.5)'); await page.keyboard.press('Space'); await g.until('ub.screen() === "results"'); await page.reload(); await page.waitForFunction('window.ub');
      ok('saves last from file://', await g.get('location.protocol === "file:" && ub.shell.saves.best("belts-2").gold')); ok('nothing is fetched', !asked.length); await g.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  },
  /** No bar or banner may cover a floor that bags walk on, in any level. */
  async room() {
    for (const [name, size, touch] of [['wide', [1600, 900], false], ['phone', [844, 390], true]]) {
      const g = await open({ size, touch }), { page } = g, ids = await g.get('ub.levels()'), bad = [];
      for (const id of ids) {
        await g.get(`ub.go("play", "${id}")`); await page.waitForTimeout(60);
        const gap = await g.get(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
          const L = ub.play.level, v = ub.view; let low = 1e9; for (let y = 0; y < L.h && low > 1e8; y++) for (let x = 0; x < L.w; x++) if (L.cells[y * L.w + x]) { low = y + 1; break; }
          r(Math.min(...[...document.querySelectorAll('.bottom, .banner, .strip .big, .tc')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().top)) - v.toScreen(L.w / 2, low).y); })))`);
        if (gap < 0) bad.push(`${id} ${gap | 0}`);
      }
      ok(`${name}: the bottom strip is clear of all ${ids.length} levels${bad.length ? `: ${bad.join(', ')}` : ''}`, !bad.length); await g.close();
    }
  },
  /** Every screen at both sizes, for looking at; also checks that nothing pokes out of the window. */
  async shots() {
    for (const [name, size, touch] of [['wide', [1600, 900], false], ['phone', [844, 390], true]]) {
      const g = await open({ size, touch }), { page } = g;
      const see = async (n, js) => { await g.get(js); await page.waitForTimeout(1100); const out = await g.get('[...document.querySelectorAll("#ui button, #ui .panel, .pill")].filter((e) => { const r = e.getBoundingClientRect(); return e.offsetParent && !e.closest(".scroll, .panel .rows") && r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((e) => e.className + " " + e.innerText.slice(0, 20))'); ok(`${name} ${n} fits${out.length ? `: ${out.join(', ')}` : ''}`, !out.length); if (shots) await page.screenshot({ path: `${shots}/${name}-${n}.png` }); };
      await see('title', 'ub.screen()'); await see('board', 'ub.go("board")'); await see('area', 'ub.go("area", "belts")'); await see('play', 'ub.go("play", "belts-2")'); await see('mid', 'ub.jump(12)'); await see('pause', 'ub.shell.showPause()'); await see('hints', 'ub.go("play"); ub.go("hints")');
      for (const s of ['settings', 'stickers', 'credits']) await see(s, `ub.go("title"); ub.go("${s}")`);
      await see('controls', 'ub.go("title"); ub.go("settings"); document.querySelectorAll(".tabs button")[3].click()');
      await see('panic', 'ub.go("play", "belts-2"); ub.jump(20); ub.play.level.timeTicks = 60 * 27; ub.play.flick(0, 1)');
      await see('missed', 'ub.play.fast = true; ub.play.flow = "play"; new Promise((r) => { const i = setInterval(() => { if (ub.screen() !== "play") { clearInterval(i); r(); } }, 100); })');
      await see('results', 'ub.go("play", "belts-2"); ub.jump(28); ub.play.flow = "play"; new Promise((r) => { const i = setInterval(() => { if (ub.screen() !== "play") { clearInterval(i); r(); } }, 100); })');
      await g.close();
    }
  },
};
try { for (const [name, f] of Object.entries(tests)) if (!only || only.includes(name)) { console.log(name); browser = await launch(); try { await f(); } catch (e) { failed++; console.log(`  NO  stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`); } await browser.close().catch(() => {}); } } finally { server?.kill(); }
console.log(failed ? `${failed} wrong` : 'all good'); process.exit(failed ? 1 : 0);
