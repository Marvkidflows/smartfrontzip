// Usage (from the frontend root, after `npm install`; esbuild ships with vite):  node scripts/deposit-browser-check/build.mjs . && node scripts/deposit-browser-check/run.mjs
// Needs `playwright` + a Chromium (npm i -D playwright && npx playwright install chromium). HARNESS_NODE_MODULES overrides the node_modules dir.
import path from 'node:path';
const NM = process.env.HARNESS_NODE_MODULES || path.resolve('node_modules');
const { build } = await import(NM + '/esbuild/lib/main.js');
import fs from 'node:fs';
const REPO = path.resolve(process.argv[2] || '.');
const HERE = new URL('.', import.meta.url).pathname;
const stubs = { 'services/api': 'stub-api.js', 'react-hot-toast': 'stub-toast.js', 'components/PlanTermsNotice': 'stub-notice.js' };
await build({
  entryPoints: [HERE + 'entry.jsx'], bundle: true, outfile: HERE + 'dist/bundle.js', format: 'iife', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'warning',
  nodePaths: [NM], define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => { for (const [k, v] of Object.entries(stubs)) if (a.path.endsWith(k)) return { path: new URL(v, import.meta.url).pathname }; });
  } }],
  alias: { '@repo': REPO },
});
fs.mkdirSync(HERE + 'dist', { recursive: true });
fs.writeFileSync(HERE + 'dist/index.html', '<!doctype html><meta charset=utf-8><div id=root></div><script src="bundle.js"></script>');
