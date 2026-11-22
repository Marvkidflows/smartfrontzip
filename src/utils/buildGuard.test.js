// D-03: the build-guard rules (scripts/buildGuard.mjs).
import { describe, it, expect } from 'vitest';
import { checkBuildEnv, detectPreview, findProductionHosts, isProductionHost, hostOf, DEFAULT_PRODUCTION_HOSTS } from '../../scripts/buildGuard.mjs';

const PROD = 'https://' + DEFAULT_PRODUCTION_HOSTS[0];

describe('build guard (D-03)', () => {
  it('refuses a preview build that targets the production API, whatever VITE_APP_ENV says', () => {
    expect(checkBuildEnv({ appEnv: 'production', apiUrl: PROD, isPreview: true }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: '', apiUrl: PROD, isPreview: true }).errors.length).toBe(1);
  });
  it('refuses local and staging builds that target production, and accepts them against a staging host', () => {
    expect(checkBuildEnv({ appEnv: 'local', apiUrl: PROD }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: 'staging', apiUrl: PROD }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: 'staging', apiUrl: 'https://ssi-staging.example.test' }).errors).toEqual([]);
    expect(checkBuildEnv({ appEnv: 'local', apiUrl: 'http://localhost:8000' }).errors).toEqual([]);
  });
  it('requires an https, non-local API for a production build', () => {
    expect(checkBuildEnv({ appEnv: 'production', apiUrl: '' }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: 'production', apiUrl: 'http://api.example.com' }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: 'production', apiUrl: 'https://localhost:8000' }).errors.length).toBe(1);
    expect(checkBuildEnv({ appEnv: 'production', apiUrl: PROD }).errors).toEqual([]);
  });
  it('a staging build with no API URL fails; an unspecified env only warns', () => {
    expect(checkBuildEnv({ appEnv: 'staging', apiUrl: '' }).errors.length).toBe(1);
    const r = checkBuildEnv({ appEnv: '', apiUrl: PROD });
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBe(1);
  });
  it('detects hosting previews', () => {
    expect(detectPreview({ VERCEL_ENV: 'preview' })).toBe(true);
    expect(detectPreview({ VERCEL_ENV: 'production' })).toBe(false);
    expect(detectPreview({ CF_PAGES: '1', CF_PAGES_BRANCH: 'feature-x' })).toBe(true);
    expect(detectPreview({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main' })).toBe(false);
    expect(detectPreview({})).toBe(false);
  });
  it('finds the production host inside bundle text, case-insensitively', () => {
    expect(findProductionHosts(`var a="${PROD.toUpperCase()}/api"`)).toEqual(DEFAULT_PRODUCTION_HOSTS);
    expect(findProductionHosts('var a="https://staging.example.test"')).toEqual([]);
    expect(isProductionHost('not a url')).toBe(false);
    expect(hostOf('https://A.example.com:8443/x')).toBe('a.example.com');
  });
});
