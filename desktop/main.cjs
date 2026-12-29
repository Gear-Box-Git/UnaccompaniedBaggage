/** Desktop window around the same page the browser version uses. Fully offline. */
const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('node:path'), fs = require('node:fs');
const smoke = process.env.UB_SMOKE;

if (smoke) app.setPath('userData', fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ub-')));
if (smoke) { app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!smoke && !app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_, what, done) => done(what === 'fullscreen' || what === 'clipboard-sanitized-write' || what === 'clipboard-read'));
  session.defaultSession.setPermissionCheckHandler((_, what) => what === 'fullscreen' || what === 'clipboard-sanitized-write' || what === 'clipboard-read');
  // Nothing in the game needs a network, so there isn't one.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => done({ cancel: true }));
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1280, height: 720, minWidth: 800, minHeight: 450, backgroundColor: '#1d1a26', title: 'Unaccompanied Baggage', show: false, icon: path.join(__dirname, 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: !smoke } });
  w.once('ready-to-show', () => { if (!smoke) w.maximize(); w.show(); });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  await w.loadFile(path.join(__dirname, 'game', 'index.html'), smoke ? { query: { test: '1' } } : {});
  if (smoke) await check(w);
});
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());

/** Proves that this very build starts, draws, plays a level to gold and keeps the result. */
async function check(w) {
  const js = (s) => w.webContents.executeJavaScript(s), out = { ok: false, platform: process.platform, arch: process.arch, electron: process.versions.electron, version: app.getVersion() };
  const until = async (s, what, ms = 90000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await js(s)) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`Waited too long for ${what}`); };
  const shot = async (n) => fs.writeFileSync(`${smoke}-${n}.png`, (await w.webContents.capturePage()).toPNG());
  const errors = []; w.webContents.on('render-process-gone', (_, d) => errors.push(d.reason));
  try {
    await until('!!window.ub', 'the game'); await new Promise((r) => setTimeout(r, 2500)); await shot('title');
    out.levels = await js('ub.go("play","belts-2"), document.querySelectorAll(".slot").length'); await js('ub.jump(16,"gold")'); await new Promise((r) => setTimeout(r, 1200)); await shot('level');
    out.gl = await js('(()=>{const g=ub.view.renderer.getContext(),e=g.getExtension("WEBGL_debug_renderer_info");return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):"?"})()');
    await js('ub.jump(27.5,"gold"), ub.play.togglePause()'); await until('!!ub.play && !!ub.play.state.over', 'the end of the level');
    out.gold = await js('ub.play.session.gold'); await new Promise((r) => setTimeout(r, 1500)); await shot('results');
    out.saved = await js('/belts-2/.test(localStorage.getItem("unaccompanied-baggage")||"")');
    out.ok = out.gold && out.saved && errors.length === 0;
  } catch (e) { out.error = String(e); }
  out.errors = errors; fs.writeFileSync(`${smoke}.json`, JSON.stringify(out, null, 1));
  app.exit(out.ok ? 0 : 1);
}
