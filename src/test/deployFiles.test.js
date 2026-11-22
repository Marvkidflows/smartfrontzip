// LOCATION: src/test/deployFiles.test.js   (NEW FILE)
// Guards the Hostinger deployment: the SPA rewrite rules must live in public/ (Vite copies public/ into dist/, but NOT the project root), otherwise a
// refresh or a direct link to /admin/dashboard, /registration/dashboard etc. returns a server 404.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const htaccess = () => readFileSync('public/.htaccess', 'utf8');

describe('Hostinger deployment files', () => {
  it('ships an .htaccess in public/ so every build contains it', () => {
    expect(existsSync('public/.htaccess')).toBe(true);
  });

  it('sends every non-file path to index.html (single-page-app routing)', () => {
    const t = htaccess();
    expect(t).toMatch(/RewriteEngine On/);
    expect(t).toMatch(/RewriteCond %\{REQUEST_FILENAME\} !-f/);
    expect(t).toMatch(/RewriteCond %\{REQUEST_FILENAME\} !-d/);
    expect(t).toMatch(/RewriteRule \. \/index\.html \[L\]/);
  });

  it('does not let index.html be cached long-term (stale index.html => blank page after a deploy)', () => {
    expect(htaccess()).toMatch(/FilesMatch "\^index\\\.html\$"[\s\S]*Cache-Control "no-cache/);
  });

  it('keeps every directive inside an IfModule so a missing Apache module cannot cause a 500', () => {
    const lines = htaccess().split('\n').filter((l) => /^\s*(Rewrite|Header|Expires)/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    // each directive line is indented => it is inside a block
    lines.forEach((l) => expect(l).toMatch(/^\s{2,}/));
  });
});

// D-23: Cloudflare Pages needs its own two files; without _redirects a deep link returns a 404 there.
describe('Cloudflare Pages deployment files', () => {
  const redirects = () => readFileSync('public/_redirects', 'utf8');
  const headers = () => readFileSync('public/_headers', 'utf8');

  it('ships _redirects and _headers in public/ so every build contains them', () => {
    expect(existsSync('public/_redirects')).toBe(true);
    expect(existsSync('public/_headers')).toBe(true);
  });
  it('rewrites every path to index.html with status 200 (a rewrite, not a redirect)', () => {
    expect(redirects()).toMatch(/^\/\*\s+\/index\.html\s+200\s*$/m);
  });
  it('keeps index.html revalidated and lets hashed assets be cached long-term', () => {
    expect(headers()).toMatch(/\/index\.html\s*\n\s+Cache-Control: no-cache, must-revalidate/);
    expect(headers()).toMatch(/\/assets\/\*\s*\n\s+Cache-Control: public, max-age=31536000, immutable/);
  });
  it('does not set a Content-Security-Policy that has not been tested against the site', () => {
    // Ignore comment lines: the file's own explanatory comment mentions the header by name.
    expect(headers().split('\n').filter((l) => !l.trim().startsWith('#')).join('\n')).not.toMatch(/Content-Security-Policy/i);
  });
  it('keeps the Vercel rewrite and the Hostinger .htaccess in place', () => {
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites[0].destination).toBe('/index.html');
    expect(existsSync('public/.htaccess')).toBe(true);
  });
});
