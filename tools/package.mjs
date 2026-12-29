/**
 * Builds the files people download, for the system this runs on:
 *   node tools/package.mjs web|desktop      (after npm run build)
 * Results go to release/.
 */
import { execFileSync as run } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')), v = pkg.version, what = process.argv[2], out = path.resolve('release'), tmp = path.resolve('out');
const papers = ['PLAYING.md', 'THIRD-PARTY.md'];
mkdirSync(out, { recursive: true });
const zip = (dir, file) => {
  const parent = path.dirname(dir), name = path.basename(dir); rmSync(file, { force: true });
  if (process.platform === 'win32') run(`${process.env.SystemRoot}\\System32\\tar.exe`, ['-a', '-c', '-f', file, name], { cwd: parent, stdio: 'inherit' });
  else if (process.platform === 'darwin') run('ditto', ['-c', '-k', '--keepParent', dir, file]);
  else run('zip', ['-qry', file, name], { cwd: parent });
};

if (what === 'web') {
  const dir = path.join(tmp, `Unaccompanied Baggage ${v}`); rmSync(dir, { recursive: true, force: true });
  cpSync('dist', dir, { recursive: true }); for (const p of papers) cpSync(p, path.join(dir, p));
  zip(dir, path.join(out, `unaccompanied-baggage-${v}-web.zip`));
} else {
  const { packager } = await import('@electron/packager');
  const app = path.join(tmp, 'app'); rmSync(app, { recursive: true, force: true }); mkdirSync(app, { recursive: true });
  cpSync('desktop/main.cjs', path.join(app, 'main.cjs')); cpSync('public/icon.png', path.join(app, 'icon.png')); cpSync('dist', path.join(app, 'game'), { recursive: true });
  writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: v, main: 'main.cjs' }));
  const mac = process.platform === 'darwin', win = process.platform === 'win32', arch = process.env.UB_ARCH || process.arch;
  const [built] = await packager({ dir: app, out: tmp, overwrite: true, asar: true, arch, platform: process.platform, name: pkg.productName, executableName: win || mac ? undefined : 'game', electronVersion: pkg.devDependencies.electron.replace(/^\D/, ''), appBundleId: 'app.unaccompaniedbaggage.game', appCategoryType: 'public.app-category.puzzle-games', icon: win ? 'desktop/icon.ico' : mac ? 'desktop/icon.icns' : undefined, prune: false });
  const os = win ? 'windows' : mac ? 'macos' : 'linux', dir = path.join(tmp, `Unaccompanied Baggage ${v}`); rmSync(dir, { recursive: true, force: true }); renameSync(built, dir);
  for (const p of papers) cpSync(p, path.join(dir, p));
  if (mac) run('codesign', ['--force', '--deep', '--sign', '-', path.join(dir, `${pkg.productName}.app`)], { stdio: 'inherit' });
  if (!win && !mac) {
    // Some Linux systems block the sandbox helper of programs that were not installed by root.
    writeFileSync(path.join(dir, 'unaccompanied-baggage'), '#!/bin/sh\nhere="$(dirname "$(readlink -f "$0")")"\nif [ "$(id -u)" != 0 ] && unshare -Ur true 2>/dev/null; then exec "$here/game" "$@"; fi\nexec "$here/game" --no-sandbox "$@"\n');
    chmodSync(path.join(dir, 'unaccompanied-baggage'), 0o755);
  }
  zip(dir, path.join(out, `unaccompanied-baggage-${v}-${os}-${arch}.zip`));
}
