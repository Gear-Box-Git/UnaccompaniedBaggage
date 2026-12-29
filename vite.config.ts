import { defineConfig, type Plugin } from 'vite';

/** Puts everything in one page, so the game also runs by double-clicking index.html. */
const onePage = (): Plugin => ({
  name: 'one-page', enforce: 'post', apply: 'build',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') return;
    let html = String(page.source);
    for (const [name, f] of Object.entries(bundle)) {
      if (name.endsWith('.js') && f.type === 'chunk') html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${f.code.replaceAll('</script', '<\\/script')}</script>\n</body>`);
      else if (name.endsWith('.css') && f.type === 'asset') html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`);
      else continue;
      delete bundle[name];
    }
    page.source = html;
  },
});
export default defineConfig({ base: './', plugins: [onePage()], build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 1e7, modulePreload: false } });
