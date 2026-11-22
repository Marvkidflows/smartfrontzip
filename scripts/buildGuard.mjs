// D-03: pure rules that stop a preview / staging / local build from being pointed at the PRODUCTION API (and a production build from pointing at localhost).
// No I/O here so it can be unit-tested; scripts/guard-build.mjs does the reading and exiting.

export const DEFAULT_PRODUCTION_HOSTS = ['newsmartglobal-bd-production.up.railway.app'];

export function hostOf(url) {
  try { return new URL(String(url)).hostname.toLowerCase(); } catch { return ''; }
}

export function isProductionHost(url, productionHosts = DEFAULT_PRODUCTION_HOSTS) {
  const h = hostOf(url);
  return h !== '' && productionHosts.some((p) => h === p.toLowerCase());
}

/** A hosting-platform preview is never production, whatever VITE_APP_ENV says (Vercel preview deployments; Cloudflare Pages non-production branches). */
export function detectPreview(env = {}, productionBranch = 'main') {
  if (env.VERCEL_ENV === 'preview') return true;
  if (env.CF_PAGES && env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== (env.PRODUCTION_BRANCH || productionBranch)) return true;
  return false;
}

/** Returns { errors: string[], warnings: string[], target } for a build. */
export function checkBuildEnv({ appEnv, apiUrl, isPreview = false, productionHosts = DEFAULT_PRODUCTION_HOSTS } = {}) {
  const errors = [];
  const warnings = [];
  const declared = String(appEnv || '').toLowerCase();
  const target = declared || (isPreview ? 'staging' : 'unspecified');
  const url = String(apiUrl || '').trim();
  const prodHost = isProductionHost(url, productionHosts);
  const nonProd = isPreview || ['local', 'development', 'staging', 'test'].includes(declared);

  if (nonProd && prodHost) {
    errors.push(`A ${isPreview ? 'preview' : declared} build must not use the production API (${hostOf(url)}). Set VITE_API_URL to the ${isPreview ? 'staging' : declared} API.`);
  }
  if (declared === 'production' && !isPreview) {
    if (!url) errors.push('A production build needs VITE_API_URL (there is no silent fallback to localhost in production).');
    else if (!/^https:\/\//i.test(url)) errors.push('A production build must use an https:// API URL.');
    else if (/^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(hostOf(url))) errors.push('A production build must not point at localhost.');
  }
  if (declared === 'staging' && !url) errors.push('A staging build needs VITE_API_URL pointing at the staging API.');
  if (!declared && !isPreview) warnings.push('VITE_APP_ENV is not set. Set it to local, staging or production so these checks can protect the build.');
  return { errors, warnings, target };
}

/** Which production hosts appear in built JavaScript text (used on a non-production build). */
export function findProductionHosts(text, productionHosts = DEFAULT_PRODUCTION_HOSTS) {
  const lower = String(text).toLowerCase();
  return productionHosts.filter((h) => lower.includes(h.toLowerCase()));
}
