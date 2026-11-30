// Pre-publish safety gate on the built dist/. Fails (exit 1) on:
// - Pages Functions / Worker / routing / wrangler artifacts (zero metered compute);
// - files outside the extension allowlist (source maps, sources, stray JSON);
// - private-data and canary patterns in any text file (P5);
// - inline scripts not covered by the CSP hashes in _headers;
// - external script/style/font/image origins, unsafe outbound links;
// - per-page JS budget (< 60 KB gzip) and HTML+CSS budget (< 200 KB).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from '../src/lib/load.ts';
import { inlineScriptHashes, walk } from './postbuild.ts';

const DIST = join(ROOT, 'dist');
const failures: string[] = [];
const fail = (msg: string) => failures.push(msg);

export const FORBIDDEN_PATHS = [/(^|\/)functions(\/|$)/, /(^|\/)_worker\.js(\/|$)/, /(^|\/)_routes\.json$/, /(^|\/)wrangler\.(toml|json|jsonc)$/];

export const LEAK_PATTERNS: Array<[string, RegExp]> = [
  ['windows-path', /\b[A-Za-z]:\\(?:[^\\\s"'<>]+\\)/],
  ['posix-home', /\/(?:Users|home)\/[a-z0-9._-]+\//i],
  ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(?:com|net|org|jp|io|dev|co)\b/],
  ['private-ip', /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d{1,3}\.\d{1,3}\b/],
  ['private-host', /\b[a-z0-9-]+\.(?:local|lan|internal|ts\.net)\b/i],
  ['canary', /CANARY/],
  ['private-fields', /watch_threshold|hardware_hold|safety_hold|order_id|seller_handle|verbatim_title/],
  ['c2c-item-id', /\bm\d{11}\b|\b[a-z]\d{10}\b|\bz\d{9}\b/],
  ['source-map', /sourceMappingURL=/],
];

const ALLOWED_EXT = new Set(['.html', '.css', '.js', '.json', '.svg', '.png', '.ico', '.woff2', '.woff', '.txt', '.xml', '.webmanifest']);
const TEXT_EXT = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml', '.webmanifest']);

function ext(f: string): string {
  const b = basename(f);
  if (b === '_headers' || b === '_redirects') return b;
  const i = b.lastIndexOf('.');
  return i < 0 ? '' : b.slice(i);
}

function rel(f: string): string {
  return relative(DIST, f).split(sep).join('/');
}

/**
 * Private workspace names (internal repositories, account slugs) are listed
 * only as salted hashes, so this public repository never spells them out.
 * Extend with: sha256('ramarket-deny-v1:' + lowercase token).slice(0, 24).
 */
export const PRIVATE_TOKEN_HASHES: ReadonlySet<string> = new Set([
  'c90f037ae93a1e1ea2f6e283', '02c49bd9507dfae0e697071d', '63e01f0b6ea162104f9d6243',
  '6483736738bb93242d9c7e46', '99e6b507522524fe38268cff', 'bba4bf6bca3e93afb60128f1',
  '0256b82f679182bdc8b0c4df', '9d390af3b7b8c65abb146ec8', 'b02a6d1405a14247942e852a',
  'ec76d71cd20c31fb534887a1', '0618be63db89bf136b2a8aa7', '8272c828c2bcdb8ee0cf4bbf',
]);

export function tokenHash(token: string): string {
  return createHash('sha256').update(`ramarket-deny-v1:${token.toLowerCase()}`).digest('hex').slice(0, 24);
}

export function scanText(name: string, text: string, denyHashes: ReadonlySet<string> = PRIVATE_TOKEN_HASHES): string[] {
  const hits: string[] = [];
  for (const [rule, re] of LEAK_PATTERNS) if (re.test(text)) hits.push(`${name}: ${rule}`);
  const seen = new Set<string>();
  for (const m of text.matchAll(/[A-Za-z0-9][A-Za-z0-9_-]{3,40}/g)) {
    const tok = m[0].toLowerCase();
    if (seen.has(tok)) continue;
    seen.add(tok);
    if (denyHashes.has(tokenHash(tok))) {
      hits.push(`${name}: private-name`);
      break;
    }
  }
  return hits;
}

function main(): void {
  if (!existsSync(DIST)) {
    console.error('guard-dist: dist/ missing; run the build first');
    process.exit(1);
  }
  const files = walk(DIST);
  for (const f of files) {
    const r = rel(f);
    for (const re of FORBIDDEN_PATHS) if (re.test(r)) fail(`${r}: forbidden Pages Functions/Worker artifact`);
    const e = ext(f);
    if (e !== '_headers' && !ALLOWED_EXT.has(e)) fail(`${r}: extension not in publish allowlist`);
    if (e === '.json' && !r.startsWith('data/') && r !== 'manifest.webmanifest') fail(`${r}: JSON outside data/`);
    if (TEXT_EXT.has(e) || e === '_headers') for (const hit of scanText(r, readFileSync(f, 'utf8'))) fail(hit);
  }
  for (const d of ['functions', '_worker.js']) if (existsSync(join(DIST, d))) fail(`${d}: present in dist`);

  const headersPath = join(DIST, '_headers');
  const headers = existsSync(headersPath) ? readFileSync(headersPath, 'utf8') : '';
  if (!headers) fail('_headers missing');
  const csp = /Content-Security-Policy: (.*)/.exec(headers)?.[1] ?? '';
  if (/script-src[^;]*'unsafe-inline'/.test(csp)) fail('_headers: script-src allows unsafe-inline');
  if (!/frame-ancestors 'none'/.test(csp)) fail('_headers: missing frame-ancestors');

  const html = files.filter((f) => f.endsWith('.html'));
  if (!html.some((f) => rel(f) === '404.html')) fail('404.html missing (unknown paths would fall back to index)');
  for (const f of html) {
    const r = rel(f);
    const text = readFileSync(f, 'utf8');
    for (const h of inlineScriptHashes(text)) if (!csp.includes(h)) fail(`${r}: inline script not covered by CSP (${h})`);
    for (const m of text.matchAll(/<(script|link|img|source|iframe)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)) {
      const tag = (m[1] ?? '').toLowerCase();
      const url = m[2] ?? '';
      const isLinkNav = tag === 'link' && !/rel=["'](?:stylesheet|preload|modulepreload|icon|manifest)/i.test(m[0]);
      if (/^(https?:)?\/\//i.test(url) && !isLinkNav) fail(`${r}: external ${tag} ${url}`);
      if (tag === 'iframe') fail(`${r}: iframe not allowed`);
    }
    for (const m of text.matchAll(/\bhref=["'](\/[^"'#?]*)/g)) {
      const target = join(DIST, decodeURIComponent(m[1] ?? '/'));
      const ok = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')));
      if (!ok) fail(`${r}: broken internal link ${m[1]}`);
    }
    for (const m of text.matchAll(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>/gi)) {
      const a = m[0];
      const url = new URL(m[1] ?? '');
      if (url.hostname === 'ramarket.pages.dev') continue;
      if (!/rel=["'][^"']*noopener[^"']*noreferrer[^"']*["']/.test(a)) fail(`${r}: external link without noopener noreferrer`);
      if (/[?&](tag|ref|aff|affiliate|utm_[a-z]+|ascsubtag)=/i.test(url.search)) fail(`${r}: affiliate/tracking parameter in link`);
    }

    // Budgets: module graph reachable from this page's scripts.
    const seen = new Set<string>();
    const queue = [...text.matchAll(/<script\b[^>]*\bsrc=["'](\/[^"']+\.js)["']/gi)].map((m) => m[1]);
    for (const m of text.matchAll(/<link\b[^>]*rel=["']modulepreload["'][^>]*href=["'](\/[^"']+\.js)["']/gi)) queue.push(m[1]);
    for (const m of text.matchAll(/component-url=["'](\/[^"']+\.js)["']|renderer-url=["'](\/[^"']+\.js)["']/gi)) queue.push((m[1] ?? m[2]) as string);
    let jsGz = 0;
    while (queue.length) {
      const u = queue.pop() as string;
      if (seen.has(u)) continue;
      seen.add(u);
      const p = join(DIST, u);
      if (!existsSync(p)) continue;
      const src = readFileSync(p);
      jsGz += gzipSync(src).length;
      for (const im of src.toString('utf8').matchAll(/(?:import|from)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js|\/_astro\/[^"']+\.js)["']/g)) {
        const spec = im[1] as string;
        queue.push(spec.startsWith('/') ? spec : '/' + rel(join(dirname(p), spec)));
      }
    }
    const inlineJs = [...text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('');
    jsGz += inlineJs ? gzipSync(inlineJs).length : 0;
    if (jsGz >= 60 * 1024) fail(`${r}: JS budget ${jsGz} B gzip >= 60 KB`);
    let htmlCss = statSync(f).size;
    for (const m of text.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/[^"']+\.css)["']/gi)) {
      const p = join(DIST, m[1] ?? '');
      if (existsSync(p)) htmlCss += statSync(p).size;
    }
    if (htmlCss >= 200 * 1024) fail(`${r}: HTML+CSS ${htmlCss} B >= 200 KB`);
  }

  if (failures.length) {
    console.error(`guard-dist: ${failures.length} failure(s)`);
    for (const m of failures) console.error('  ' + m);
    process.exit(1);
  }
  console.log(`guard-dist: ok (${files.length} files, ${html.length} pages)`);
}

if (import.meta.main) main();
