import { defineConfig } from 'vite';
/** Art bench server with its own cache, so it can run beside the game's: npx vite --config dev/vite.config.ts --port 5201 --strictPort --bypass-lock */
export default defineConfig({ root: '.', cacheDir: '/tmp/ub-art-cache', server: { hmr: false } });
