// Finds Playwright wherever it is installed: in this project (as in CI) or on the machine.
import { createRequire } from 'node:module';
let found = null;
for (const from of [import.meta.url, '/opt/node22/lib/node_modules/']) try { found ??= createRequire(from)('playwright'); } catch { /* next place */ }
if (!found) throw new Error('Playwright is missing. Run: npm i --no-save playwright && npx playwright install chromium');
export const { chromium } = found;
