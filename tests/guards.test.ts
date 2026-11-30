// P5: the pre-publish content scan catches stray private material in any
// built file (HTML, JS, SVG, JSON downloads, OG metadata, source maps).

import { describe, expect, it } from 'vitest';
import { FORBIDDEN_PATHS, scanText, tokenHash } from '../scripts/guard-dist.ts';
import { cspFor, inlineScriptHashes } from '../scripts/postbuild.ts';

describe('P5 publish scan', () => {
  const cases: Array<[string, string]> = [
    ['canary', '<meta content="CANARY-NOTES-7f3a9c">'],
    ['windows-path', 'see C:\\Users\\someone\\x.json'],
    ['posix-home', '"file":"/Users/someone/project/x"'],
    ['email', 'contact someone@example.com'],
    ['private-ip', 'http://192.168.1.20/'],
    ['private-host', 'nas.local'],
    ['private-fields', '{"watch_threshold":250000}'],
    ['c2c-item-id', 'mercari m88899347971'],
    ['source-map', '//# sourceMappingURL=index.js.map'],
  ];
  for (const [rule, text] of cases) {
    it(`flags ${rule}`, () => {
      expect(scanText('x', text).join(' ')).toContain(rule);
    });
  }
  it('flags hashed private names without spelling them in this public repo', () => {
    const deny = new Set([tokenHash('example-private-repo')]);
    expect(scanText('x', 'built from Example-Private-Repo today', deny).join(' ')).toContain('private-name');
    expect(scanText('x', 'built from example-public-repo', deny)).toEqual([]);
  });

  it('passes ordinary site text', () => {
    expect(scanText('x', '<p>¥517,800 · CP2K64G56C46U5 · 2026-11-29 15:30（JST）</p>')).toEqual([]);
  });
  it('flags Pages Functions and Worker artifacts', () => {
    for (const p of ['functions/api.js', '_worker.js', '_worker.js/index.js', '_routes.json', 'wrangler.toml', 'wrangler.jsonc']) {
      expect(FORBIDDEN_PATHS.some((re) => re.test(p))).toBe(true);
    }
    expect(FORBIDDEN_PATHS.some((re) => re.test('src/lib/functional.ts'))).toBe(false);
  });
});

describe('CSP hashing', () => {
  it('hashes executable inline scripts only and never allows unsafe-inline', () => {
    const html = '<script>console.log(1)</script><script type="application/ld+json">{}</script><script src="/a.js"></script>';
    const hashes = inlineScriptHashes(html);
    expect(hashes).toHaveLength(1);
    const csp = cspFor(hashes);
    expect(csp).toContain(hashes[0]);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
});
