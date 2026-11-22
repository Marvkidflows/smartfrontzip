// D-03: run before and after `vite build`.   node scripts/guard-build.mjs            -> checks the environment
//                                            node scripts/guard-build.mjs --dist     -> scans dist/ for the production API host on a non-production build
// Reads VITE_APP_ENV / VITE_API_URL from the process environment first, then from .env, .env.<mode>, .env.local (via Vite's own loader).
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';
import { checkBuildEnv, detectPreview, findProductionHosts, DEFAULT_PRODUCTION_HOSTS } from './buildGuard.mjs';

const args = process.argv.slice(2);
const modeIdx = args.indexOf('--mode');
const mode = modeIdx >= 0 ? args[modeIdx + 1] : (process.env.NODE_ENV === 'development' ? 'development' : 'production');
const fileEnv = loadEnv(mode, process.cwd(), 'VITE_');
const appEnv = process.env.VITE_APP_ENV || fileEnv.VITE_APP_ENV || '';
const apiUrl = process.env.VITE_API_URL || fileEnv.VITE_API_URL || '';
const hosts = (process.env.PRODUCTION_API_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean);
const productionHosts = hosts.length ? hosts : DEFAULT_PRODUCTION_HOSTS;
const isPreview = detectPreview(process.env);

const { errors, warnings, target } = checkBuildEnv({ appEnv, apiUrl, isPreview, productionHosts });
warnings.forEach((w) => console.warn('[build-guard] warning:', w));

if (args.includes('--dist')) {
  if (target === 'production' || target === 'unspecified') process.exit(0);   // nothing to prove for a production build
  const assets = path.join(process.cwd(), 'dist', 'assets');
  const bad = [];
  if (fs.existsSync(assets)) {
    for (const f of fs.readdirSync(assets)) {
      if (!f.endsWith('.js')) continue;
      const found = findProductionHosts(fs.readFileSync(path.join(assets, f), 'utf8'), productionHosts);
      if (found.length) bad.push(`${f}: ${found.join(', ')}`);
    }
  }
  if (bad.length) { console.error('[build-guard] FAILED: the production API host is inside a non-production bundle:\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log(`[build-guard] dist is clean for target "${target}".`);
  process.exit(0);
}

if (errors.length) { errors.forEach((e) => console.error('[build-guard] FAILED:', e)); process.exit(1); }
console.log(`[build-guard] environment OK (target: ${target}).`);
