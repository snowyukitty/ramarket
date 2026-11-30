// Runs after `astro build`:
// 1. hash every inline <script> in dist HTML and emit a strict CSP that allows
//    'self' plus exactly those hashes (no 'unsafe-inline' for scripts);
// 2. write dist/_headers (security headers, immutable /_astro/*, CORS on /data/*);
// 3. publish downloadable data: immutable historical snapshots + a pointer.
//    Point-in-time files are never copied (owner decision: no downloads).

import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadPublished, ROOT } from '../src/lib/load.ts';
import { dataDir } from '../src/data/site.ts';

const DIST = join(ROOT, 'dist');

export function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

export const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;

export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const m of html.matchAll(INLINE_SCRIPT)) {
    const attrs = m[1] ?? '';
    if (/type=["']?application\/(ld\+)?json/i.test(attrs)) continue; // data blocks never execute
    hashes.push(`'sha256-${createHash('sha256').update(m[2] ?? '', 'utf8').digest('base64')}'`);
  }
  return hashes;
}

export function cspFor(hashes: string[]): string {
  const scriptSrc = ["'self'", ...[...new Set(hashes)].sort()].join(' ');
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

function main(): void {
  const htmlFiles = walk(DIST).filter((f) => f.endsWith('.html'));
  const hashes = htmlFiles.flatMap((f) => inlineScriptHashes(readFileSync(f, 'utf8')));

  const published = loadPublished(dataDir());
  if (!published) throw new Error('postbuild: no published snapshot');
  const fixture = published.historical.dataset === 'fixture';

  // Downloads: every immutable historical snapshot + a historical-only pointer.
  const outData = join(DIST, 'data');
  mkdirSync(join(outData, 'snapshots'), { recursive: true });
  const srcSnapshots = join(dataDir(), 'snapshots');
  for (const f of readdirSync(srcSnapshots)) {
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z-[0-9a-f]{8}\.json$/.test(f)) copyFileSync(join(srcSnapshots, f), join(outData, 'snapshots', f));
  }
  const { latest } = published;
  writeFileSync(
    join(outData, 'latest.json'),
    JSON.stringify({ snapshot_id: latest.snapshot_id, generated_at: latest.generated_at, path: latest.path, sha256: latest.sha256, dataset: latest.dataset }, null, 2) + '\n',
  );
  for (const name of ['ramarket.snapshot.v1.schema.json', 'public-sources.v1.json', 'references.v1.json', 'catalog.v1.json']) {
    mkdirSync(join(outData, 'contracts'), { recursive: true });
    copyFileSync(join(ROOT, 'contracts', name), join(outData, 'contracts', name));
  }

  const headers = [
    '/*',
    `  Content-Security-Policy: ${cspFor(hashes)}`,
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Content-Type-Options: nosniff',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    ...(fixture ? ['  X-Robots-Tag: noindex'] : []),
    '',
    '/_astro/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/data/*',
    '  Cache-Control: public, max-age=300',
    '  Access-Control-Allow-Origin: *',
    '  X-Robots-Tag: noindex',
    '',
  ].join('\n');
  writeFileSync(join(DIST, '_headers'), headers);
  console.log(
    `postbuild: ${htmlFiles.length} pages, ${new Set(hashes).size} inline script hash(es), data ${relative(DIST, outData)} (${published.historical.dataset})`,
  );
}

if (import.meta.main) main();
