/**
 * Drives the real interface in a browser: mouse, keyboard, gamepad, touch and two players.
 *   node tests/e2e/ui.mjs [--url http://localhost:5202/] [--shots folder] [--only mouse,keys,pad,touch,two,missed,settings,tips,panic,first,time,journey,unplug,spoken,editor,file,room,shots]
 * Without --url it starts its own server. Exits non-zero if anything is wrong.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '../../tools/playwright.mjs';
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; };
const root = fileURLToPath(new URL('../..', import.meta.url)), only = arg('only')?.split(','), shots = arg('shots');
let url = arg('url'), server = null, failed = 0;
if (!url) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5298', '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' }); url = 'http://localhost:5298/';
  for (let i = 0; i < 60; i++) { if (await fetch(url).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 250)); }
}
if (shots) mkdirSync(shots, { recursive: true });
/** SLOW=3 gives a machine that draws slowly three times as long to answer. What is checked stays the same. */
const SLOW = Number(process.env.SLOW ?? 1);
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
    screen: () => page.evaluate('ub.screen()'), until: (f, a, t = 90000) => page.waitForFunction(f, a, { timeout: t * SLOW, polling: 100 }),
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
    const from = await mid('[data-item=ladder]'), to = await g.where(0); await send('touchStart', [from]); for (let i = 1; i <= 5; i++) await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }]); await send('touchEnd', []); await page.waitForTimeout(80 * SLOW);
    ok('a finger drags the ladder to a bag', (await g.state()).bags[0].items[0] === 'ladder');
    const a = await mid('[data-item=spring]'), p = await g.where(0), q = await g.where(1);
    await send('touchStart', [{ ...a, id: 1 }]); await send('touchMove', [{ x: q.x, y: q.y - 30, id: 1 }]); await send('touchStart', [{ x: q.x, y: q.y - 30, id: 1 }, { ...p, id: 2 }]); await send('touchMove', [{ x: q.x, y: q.y, id: 1 }, { x: p.x + 50, y: p.y, id: 2 }]); await send('touchEnd', [{ x: q.x, y: q.y, id: 1 }]); await send('touchEnd', []); await page.waitForTimeout(80 * SLOW);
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
    await page.locator('[data-item=ladder]').click(); await page.keyboard.press('Comma'); await page.waitForTimeout(80 * SLOW);
    ok('both hold something from one shelf', JSON.stringify(await g.get('ub.play.actors.map((a) => a.held)')) === '["ladder","spring"]');
    await page.keyboard.press('Comma'); await page.keyboard.press('Comma'); ok('nobody can take what the other holds', (await g.get('ub.play.actors[1].held')) !== 'ladder');
    ok('player 2 is shown their keys, by name', /Comma/.test(await page.locator('.second').textContent())); if (shots) await page.screenshot({ path: `${shots}/two.png` });
    for (let i = 0; i < 6 && (await g.get('ub.play.actors[1].bag')) !== 0; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(40); }
    await page.keyboard.press('KeyM'); const p = await g.where(1); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(80 * SLOW);
    const s = await g.state(); ok('each gives theirs to a bag', s.bags[0].items[0] === 'spring' && s.bags[1].items[0] === 'ladder');
    await page.keyboard.down('KeyO'); await page.keyboard.down('KeyA'); ok('both see where theirs would reach', await g.until('ub.play.actors.every((a) => a.aim) && ub.view.ghosts.every((q) => q.busy)', null, 10000).then(() => true, () => false)); if (shots) await page.screenshot({ path: `${shots}/two-aim.png` }); await page.keyboard.press('KeyS'); await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyO'); await page.waitForTimeout(80 * SLOW); ok('player 2 can open him', (await g.state()).bags[0].open);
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
    const t = (await g.state()).tick; ok('the next flight is the main button, and an empty tag says what gold takes', /Next flight/.test(await page.locator('.results .big.gold').innerText()) && /All 7 home earns gold/i.test(await page.locator('.bigtag.empty').innerText()));
    await page.locator('.results .big:has-text("Save the last bag")').click(); await g.until('!ub.play.busy && ub.play.flow === "pause"'); const u = await g.state(); ok('Save the last bag rewinds instead of restarting', u.tick > 0 && u.tick < t && u.over === null && u.bags[0].phase !== 'lost');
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
    await page.reload(); await page.waitForFunction('window.ub', null, { polling: 100, timeout: 30000 * SLOW });
    const s = await g.get('ub.shell.saves.data.settings'); ok('settings are remembered', s.bindings.keys.rewind === 'Space' && s.bindings.keys.pause === 'KeyR' && s.textSize === 1.45 && s.contrast === 'on' && s.clock === false); ok('and used', await g.get('document.documentElement.matches(".calm.contrast") && ub.view.opts.calm'));
    await g.get('ub.go("play", "belts-2")'); await page.keyboard.press('KeyR'); await page.waitForTimeout(300); ok('the new pause key plays', (await g.state()).flow === 'play'); ok('the flight waits', /waits/.test(await page.locator('.pill.clock').innerText()));
    if (shots) await page.screenshot({ path: `${shots}/large-text.png` });
    await page.keyboard.press('Escape'); await page.locator('.pause button:has-text("Settings")').click(); await tab('Playing'); await page.locator('.field:has-text("Flight clock") button:text-is("On")').click(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); ok('the clock comes back mid flight', /leaves/i.test(await page.locator('.pill.clock').innerText()) && (await g.screen()) === 'play');
    await g.get('ub.go("title")'); await page.locator('.title button:has-text("Settings")').click(); await tab('Progress'); await g.get('localStorage.setItem("unaccompanied-baggage-editor", "[1]")'); await page.locator('button:has-text("Erase progress")').click(); ok('erasing asks first', (await g.screen()) === 'confirm'); await page.locator('button:has-text("Erase it")').click();
    ok('progress is gone, settings and half-built levels stay', await g.get('Object.keys(ub.shell.saves.data.levels).length === 0 && localStorage.getItem("unaccompanied-baggage-editor") === "[1]" && ub.shell.saves.data.settings.textSize === 1.45'));
    await g.close();
  },
  /** Tips find whoever was packed, keep off the bags, and their line stops before his face. Dragging promises nothing; opening shows it. */
  async tips() {
    for (const [name, size] of [['wide', [1280, 720]], ['phone', [844, 390]]]) {
      const g = await open({ size }), { page } = g;
      await g.get(`(() => { ub.go('play', 'checkin-1'); const def = structuredClone(ub.play.level.def); def.id = 'my-own'; def.bags.forEach((b, i) => (b.colour = i ? 'blue' : 'red')); def.shelf = { ladder: 3 }; def.tips = []; ub.shell.load(def, 'test'); ub.play.session.advance(360); ub.play.flow = 'pause'; })()`);
      await g.get(`(() => { const o = ub.hud.overlay; o.tips = [{ text: 'Near the wall, flick him towards it', bag: 'packed', when: 'any packed closed', each: [], doneAt: Infinity }]; })()`); await page.waitForTimeout(200 * SLOW);
      ok(`${name}: nothing packed, no tip`, !(await page.locator('.callout').isVisible().catch(() => false)));
      const r = await page.locator('[data-item=ladder]').boundingBox(), p = await g.where(1); await page.mouse.move(r.x + 20, r.y + 20); await page.mouse.down(); await page.mouse.move(p.x, p.y, { steps: 4 }); await page.waitForTimeout(150 * SLOW);
      ok(`${name}: carrying an item over a bag only says he will take it`, /carry it/.test(await page.locator('.carry:visible').innerText()) && !(await g.get('ub.view.ghosts.some((q) => q.busy)'))); await page.mouse.up(); await page.waitForTimeout(700 * SLOW);
      const see = () => g.get(`(() => { const c = document.querySelector('.callout').getBoundingClientRect(), l = document.querySelector('.overlay line:not(.shade)'), v = ub.view, face = (i) => { const w = v.crowd.where(i), a = v.toScreen(w.x - 0.45, w.y + 1), b = v.toScreen(w.x + 0.45, w.y); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
        const over = ub.play.state.bags.filter((b) => v.crowd.where(b.id)).filter((b) => { const f = face(b.id); return c.left < f.r && c.right > f.l && c.top < f.b && c.bottom > f.t; }).length, f = face(1), x = +l.getAttribute('x1'), y = +l.getAttribute('y1'); return { over, inside: x > f.l && x < f.r && y > f.t && y < f.b, near: Math.hypot(x - (f.l + f.r) / 2, y - (f.t + f.b) / 2) < v.scale * 2.2 }; })()`);
      let s = await see(); ok(`${name}: the tip follows bag 2, the one that was packed`, s.near); ok(`${name}: it covers no bag and stays off his face`, s.over === 0 && !s.inside);
      await g.get('ub.play.actors[0].at = null; ub.play.actors[0].bag = 1; ub.play.actors[0].aim = 1'); await page.waitForTimeout(700 * SLOW); s = await see(); ok(`${name}: opening shows the reach, still uncovered`, await g.get('ub.view.ghosts[0].busy') && s.over === 0 && !s.inside); if (shots) await page.screenshot({ path: `${shots}/${name}-tip.png` });
      await g.get('ub.play.actors[0].aim = 0; ub.play.pack(0, "ladder")'); await page.waitForTimeout(500 * SLOW); ok(`${name}: and moves on to whoever is packed next`, (await g.get('ub.hud.overlay.about(ub.hud.overlay.tips[0])')) === 0);
      await g.close();
    }
  },
  /** The last ten seconds: running fast stops, and "run" is offered exactly when it is true. */
  async panic() {
    const g = await open(), { page } = g; await g.get('ub.go("play", "belts-2"); ub.jump(3); ub.play.level.timeTicks = ub.play.state.tick + 11 * 60; ub.play.fast = true; ub.play.flow = "play"'); await g.until('ub.play.session.left <= 10');
    ok('fast-forward stops at ten seconds', !(await g.get('ub.play.fast')) && (await g.get('ub.play.session.left')) > 8); await page.keyboard.press('KeyF'); ok('and can be pressed again', await g.get('ub.play.fast'));
    await g.get('ub.go("play", "belts-2"); ub.jump(3); ub.play.level.timeTicks = ub.play.state.tick + 11 * 60'); await page.waitForTimeout(300 * SLOW); await g.get('ub.view.zoom(0.6, 400, 250); window.near = ub.view.want.h; ub.play.flow = "play"'); await g.until('ub.play.session.left <= 9'); ok('the hurrying clock leaves a zoomed picture alone', await g.get('ub.view.want.h === near'));
    let yes = 0, no = 0, wrong = 0;
    for (const id of ['belts-2', 'rooftop-1', 'checkin-1', 'checkin-2']) for (const left of [3, 6, 9.5]) for (const at of [14, 19, 22, 25, 30, 40]) {
      const r = await g.get(`(() => { ub.go('play', '${id}'); ub.jump(${at}); const p = ub.play; if (p.state.over || !p.openBags.length) return null; p.level.timeTicks = p.state.tick + ${left} * 60; const open = p.openBags.map((b) => b.id), said = p.runners.slice(); p.closeAll(); while (!p.state.over) p.session.advance(1); return { said, open, home: open.filter((i) => p.state.bags[i].phase === 'home') }; })()`);
      if (!r) continue; if (r.said.length) { yes++; if (r.said.join() !== r.home.join()) wrong++; } else no++;
    }
    ok(`what the run button promises comes true (${yes} offered, ${no} not)`, wrong === 0 && yes > 0 && no > 0);
    const at = (sec) => g.get(`ub.go('play', 'belts-2'); ub.jump(20); ub.play.level.timeTicks = ub.play.state.tick + ${sec} * 60`); await at(1.5); await page.waitForTimeout(200);
    ok('too late, it says so instead', !(await page.locator('button:has-text("and run")').isVisible()) && /will not get (him|them) home/.test(await page.locator('.callout').first().innerText()));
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
  /** Every way of moving time lets go when attention goes elsewhere. */
  async time() {
    const g = await open({ query: '' }), { page } = g, at = async (t) => { await g.get(`ub.go("play", "belts-2"); ub.jump(${t})`); await page.waitForTimeout(60); }, blur = () => g.get('window.dispatchEvent(new Event("blur"))'), still = async () => { const a = (await g.state()).tick; await page.waitForTimeout(400); return !(await g.get('ub.play.busy')) && (await g.state()).tick === a; };
    await at(20); await g.get('document.querySelector(".rew").focus({ focusVisible: true })'); await page.keyboard.down('Space'); await page.waitForTimeout(300); ok('Space holds the focused rewind button', await g.get('ub.play.rewinding')); await blur(); ok('looking away lets go of it', await still()); await page.locator('.tc.main').click(); ok('and Play plays', (await g.state()).flow === 'play'); await page.keyboard.up('Space');
    await at(20); const r = await page.locator('.rew').boundingBox(); await page.mouse.move(r.x + 20, r.y + 20); await page.mouse.down(); await page.waitForTimeout(200); ok('the mouse holds it', await g.get('ub.play.rewinding')); await page.keyboard.press('Escape'); ok('the menu stops a held rewind', (await g.screen()) === 'pause' && await still()); await page.mouse.up(); await page.keyboard.press('Escape');
    await at(20); const bar = await page.locator('.timebar').boundingBox(); await page.mouse.move(bar.x + bar.width * 0.3, bar.y + bar.height / 2); await page.mouse.down(); await page.waitForTimeout(80 * SLOW); await blur(); ok('and a drag of the time bar', await still()); await page.mouse.up();
    await g.get('ub.shell.saves.data.settings.rewind = "toggle"'); await at(20); await page.keyboard.press('KeyR'); await page.waitForTimeout(200); ok('one press rewinds', await g.get('ub.play.rewinding')); await page.keyboard.press('Escape'); ok('the menu stops that too', (await g.screen()) === 'pause' && await still()); await page.keyboard.press('Escape');
    await at(2); await page.keyboard.press('KeyR'); await g.until('ub.play.state.tick === 0'); await page.waitForTimeout(100); ok('at the start it stops by itself', await g.get('!ub.play.busy && ub.play.flow === "ready"')); await page.keyboard.press('Space'); await page.waitForTimeout(200); ok('and Space plays', (await g.state()).flow === 'play');
    // With the clock off, an answer still ends when the real flight would have left.
    await g.get('ub.go("title"); ub.shell.saves.data.settings.clock = false; ub.shell.saves.data.levels["belts-2"] = { passed: false, gold: false, home: 0, time: 0, goldTime: 0, hints: 3 }; ub.go("play", "belts-2"); ub.go("hints")');
    const ms = await g.get('(() => { const t = performance.now(); [...document.querySelectorAll(".hints button")].find((b) => /Watch/.test(b.innerText)).click(); return performance.now() - t; })()'); ok(`an answer starts at once with the clock off (${ms | 0} ms)`, ms < 1500 && await g.get('ub.play.replaying'));
    const real = await g.get('ub.play.level.def.time * 60'); ok('and keeps the real time', (await g.get('ub.play.level.timeTicks')) === real); await g.get('ub.play.fast = true'); await g.until('!ub.play.replaying'); ok('then the flight waits again', await g.get(`ub.play.level.timeTicks > ${real} * 10 && ub.play.flow === "ready"`));
    await g.close();
  },
  /** Scenes play once each, none is lost, and two tabs do not undo each other. */
  async journey() {
    const save = { ...passed, seen: ['intro'] }, g = await open({ save, query: '' }), { page } = g;
    const watch = () => g.get('(() => { window.log = []; const f = ub.shell.scene.bind(ub.shell); ub.shell.scene = (i) => { log.push(i); return f(i); }; })()'), skip = async () => { await page.waitForTimeout(1000); await page.keyboard.press('Space'); }, clear = () => g.until('!document.querySelector(".curtain.on")');
    await watch(); await g.get('ub.go("play", "checkin-1"); ub.jump(9999)'); await g.until('ub.screen() === "results"'); await page.waitForTimeout(500);
    await page.keyboard.press('Escape'); await page.waitForTimeout(60); await page.keyboard.press('Escape'); await g.until('ub.screen() === "scene"'); await page.waitForTimeout(600); ok('Escape twice starts one scene', (await g.get('log.join()')) === 'checkin' && (await page.locator('.layer.scene').count()) === 1);
    await skip(); await g.until('ub.screen() === "area"'); ok('and one skip ends it', (await page.locator('.layer.scene').count()) === 0); await clear();
    await g.get('ub.shell.saves.data.seen = ["intro"]; localStorage.setItem("unaccompanied-baggage", JSON.stringify(ub.shell.saves.data))');
    for (const b of ['Continue', 'Departures']) {
      await g.get('localStorage.setItem("unaccompanied-baggage", JSON.stringify({ ...JSON.parse(localStorage.getItem("unaccompanied-baggage")), seen: ["intro"] }))'); await page.reload(); await page.waitForFunction('window.ub', null, { polling: 100, timeout: 30000 * SLOW }); await watch();
      await page.locator(`.title button:has-text("${b}")`).first().dblclick(); await g.until('ub.screen() === "scene"'); await skip(); await g.until(`ub.screen() === "${b === 'Continue' ? 'play' : 'board'}"`); ok(`${b} first shows a scene that was missed`, (await g.get('log.join()')) === 'checkin'); await clear();
    }
    // The first page waits on a still menu, so that two moving title scenes do not fight over a machine without a graphics card.
    await g.get('ub.go("title"); ub.go("board")'); const other = await g.ctx.newPage(); await other.goto(url); await other.waitForFunction('window.ub', null, { polling: 100, timeout: 30000 * SLOW });
    await other.evaluate('ub.shell.saves.result("belts-1", { passed: true, gold: true, home: 6, seconds: 30 }); ub.shell.saves.data.settings.textSize = 1.2; ub.shell.saves.write()'); await g.until('ub.shell.saves.best("belts-1").gold'); ok('a second tab is heard at once', await g.get('document.documentElement.style.getPropertyValue("--scale") === "1.2"'));
    await g.get('ub.shell.saves.result("belts-3", { passed: true, gold: false, home: 5, seconds: 30 })'); const l = await other.evaluate('JSON.parse(localStorage.getItem("unaccompanied-baggage")).levels'); ok('and both keep what they won', l['belts-1'].gold && l['belts-3'].passed && l['checkin-1'].passed);
    await other.close(); await g.close();
  },
  async unplug() {
    const g = await open({ pad: true }), { page } = g, frames = () => page.waitForTimeout(250 * SLOW);
    await g.get('ub.go("play", "belts-2"); window.pad.buttons[7] = { pressed: true, value: 1 }'); await frames(); ok('the right trigger runs fast', await g.get('ub.play.fast')); await g.get('window.old = navigator.getGamepads; navigator.getGamepads = () => [null, null, null, null]'); await frames(); ok('pulling the pad out stops that', !(await g.get('ub.play.fast')));
    await g.get('window.pad.buttons[7] = { pressed: false, value: 0 }; navigator.getGamepads = old; ub.go("two", "belts-2"); ub.jump(12); ub.play.actors[1].bag = ub.play.state.bags.find((b) => b.items.length && b.phase !== "queue" && b.phase !== "home").id'); await frames(); await g.get('window.pad.axes[2] = 1'); await frames(); ok('player 2 aims', (await g.get('ub.play.actors[1].aim')) === 1);
    await g.get('navigator.getGamepads = () => [null, null, null, null]'); await frames(); ok('and lets go when the pad is gone', await g.get('ub.play.actors.every((a) => a.aim === 0)'));
    // Two pads, and the first is pulled out: only what it held is let go.
    await g.get('(() => { const two = { ...window.pad, index: 1, axes: [0, 0, 0, 0], buttons: window.pad.buttons.map(() => ({ pressed: false, value: 0 })) }; window.pad.axes = [0, 0, 0, 0]; window.two = two; navigator.getGamepads = () => [window.pad, two, null, null]; const b = ub.play.state.bags.find((q) => q.items.length && q.phase !== "queue" && q.phase !== "home").id; ub.play.actors.forEach((a) => (a.bag = b)); })()'); await frames(); await g.get('window.pad.axes[2] = 1; window.two.axes[2] = -1'); await frames(); ok('two pads aim for two players', (await g.get('ub.play.actors.map((a) => a.aim).join()')) === '1,-1');
    await g.get('navigator.getGamepads = () => [null, window.two, null, null]'); await frames(); ok('pulling out the first leaves the second alone', (await g.get('ub.play.actors.map((a) => a.aim).join()')) === '0,-1');
    await g.close();
  },
  /** What a screen reader hears, and words that fit the device. */
  async spoken() {
    const g = await open(), { page } = g; await g.get('ub.go("play", "belts-2"); ub.jump(6); ub.play.restart()'); await page.waitForTimeout(400);
    await g.get('(() => { window.said = []; for (const e of document.querySelectorAll(".sr")) new MutationObserver(() => said.push(e.textContent)).observe(e, { childList: true, characterData: true, subtree: true }); })()'); const heard = async (n = 450) => { await page.waitForTimeout(n * SLOW); return g.get('said.splice(0).join(" / ")'); };
    await page.keyboard.press('Space'); await g.when('b[1].phase === "walk"', () => page.keyboard.press('Space')); await heard();
    await page.keyboard.press('ArrowRight'); let t = await heard(); ok(`the chosen bag is named: ${t}`, /^(blue|red|purple|cream|pink|orange|yellow|teal) (little )?(bag|briefcase|trunk) \d+, empty, walking (left|right)\.$/.test(t));
    await page.keyboard.press('KeyD'); t = await heard(); ok(`a refusal says why: ${t}`, t === 'He is empty. Give him something first.');
    const n = (await g.get('ub.play.actors[0].bag')) + 1; await page.keyboard.press('Digit1'); t = await heard(); ok(`packing: ${t}`, t === `Bag ${n} has the ladder.`); await page.keyboard.press('KeyD'); t = await heard(); ok(`opening: ${t}`, t === `Bag ${n} open, right.`); await page.keyboard.press('KeyS'); t = await heard(); ok(`closing: ${t}`, t === `Bag ${n} closed.`);
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight'); t = await g.get('said.length'); await heard(); ok(`running along the bags is quiet until it stops (${t})`, t <= 1);
    await page.keyboard.press('Escape'); const how = () => page.locator('.pause .how').innerText(); ok('with keys, the menu does not speak of a mouse', !/drag|click|flick/i.test(await how())); if (shots) await page.screenshot({ path: `${shots}/pause-keys.png` });
    await page.mouse.move(300, 300); await page.mouse.move(340, 320); await page.waitForTimeout(60); ok('and with the mouse it does', /Drag[^]*Flick[^]*Click/.test(await how())); await page.keyboard.press('Escape');
    // Trying out a home-made level: hints, but no answer to promise and nothing for the save.
    const before = await g.get('localStorage.getItem("unaccompanied-baggage")'); await g.get('ub.shell.load({ ...structuredClone(ub.play.level.def), id: "my-own", hints: ["One", "Two", "Three"] }, "test"); ub.shell.showHints()'); await page.locator('.hints .big.gold').click();
    ok('a trial shows hints and promises no answer', (await page.locator('.hints li.on').count()) === 1 && !/watch/i.test(await page.locator('.hints').innerText())); await g.get('ub.shell.saves.write()'); ok('and leaves the save alone', (await g.get('localStorage.getItem("unaccompanied-baggage")')) === before && !(await g.get('"my-own" in ub.shell.saves.data.levels')));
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
      await g.get('ub.go("play", "belts-2"); ub.jump(27.5)'); await page.keyboard.press('Space'); await g.until('ub.screen() === "results"'); await page.reload(); await page.waitForFunction('window.ub', null, { polling: 100, timeout: 30000 * SLOW });
      ok('saves last from file://', await g.get('location.protocol === "file:" && ub.shell.saves.best("belts-2").gold')); ok('nothing is fetched', !asked.length); await g.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  },
  /** No bar or banner may cover a floor that bags walk on, in any level. */
  async room() {
    for (const [name, size, touch] of [['wide', [1600, 900], false], ['phone', [844, 390], true]].filter(([n]) => !only || !only.some((o) => /^(wide|phone)$/.test(o)) || only.includes(n))) {
      const g = await open({ size, touch }), { page } = g, ids = await g.get('ub.levels()'), bad = [];
      for (const id of ids) {
        await g.get(`ub.go("play", "${id}")`); await page.waitForTimeout(60);
        // With the whole level in view, no floor top, hatch or gate may lie under anything that takes the mouse or shows words.
        const hid = await g.get(`new Promise((r) => { const v = ub.view; let n = 4; const soon = (f) => requestAnimationFrame(() => (n-- ? soon(f) : f())); soon(() => { v.zoom(100, innerWidth / 2, innerHeight / 2); v.cam = { ...v.want }; requestAnimationFrame(() => requestAnimationFrame(() => {
          const L = ub.play.level, d = L.def, solid = (x, y) => y >= 0 && y < L.h && L.cells[y * L.w + x], pts = [[d.hatch.x, d.hatch.y + 1], [d.gate.x, d.gate.y + 1]];
          const lid = (y) => y >= d.hatch.y && y >= d.gate.y && [...Array(L.w).keys()].every((x) => solid(x, y));
          // The bottom of a pond that never drains is no floor.
          const drowned = (x, y) => (d.water ?? []).some((w) => x + .5 > w.x && x + .5 < w.x + w.w && y + 1 < Math.min(w.surface, ...(w.rise ?? []).map((q) => q.surface ?? q.v ?? w.surface)));
          for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (solid(x, y) && !solid(x, y + 1) && !drowned(x, y) && ![...Array(y + 1).keys()].some(lid)) pts.push([x + .5, y + 1], [x + .5, y + 2]);
          const boxes = [...document.querySelectorAll('.top > *, .bottom > *, .banner, .strip .big')].filter((e) => e.offsetParent).map((e) => [e.className, e.getBoundingClientRect()]);
          r(pts.flatMap(([x, y]) => { const p = v.toScreen(x, y); return p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight ? ['off'] : boxes.filter(([, b]) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom).map(([c]) => c + '@' + x + ',' + y); })[0] ?? ''); })); }); })`);
        if (hid) bad.push(`${id} ${hid}`);
      }
      ok(`${name}: the bars are clear of all ${ids.length} levels${bad.length ? `: ${bad.join(', ')}` : ''}`, !bad.length); await g.close();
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
