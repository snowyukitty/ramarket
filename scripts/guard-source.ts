// Repository-level guard, run before tests/build and before every push:
// no Pages Functions / Worker / wrangler bindings anywhere in the tree, and no
// private-data patterns in tracked or about-to-be-tracked files.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../src/lib/load.ts';
import { FORBIDDEN_PATHS, scanText } from './guard-dist.ts';

const failures: string[] = [];
const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

// The guard and leak tests must spell the patterns they look for.
const SELF = new Set(['scripts/guard-dist.ts', 'scripts/guard-source.ts', 'tests/helpers.ts', 'tests/gate2.test.ts', 'tests/ingest.test.ts', 'tests/guards.test.ts']);

for (const f of listed) {
  for (const re of FORBIDDEN_PATHS) if (re.test(f)) failures.push(`${f}: forbidden Pages Functions/Worker/wrangler file`);
  if (f.startsWith('mcps/')) failures.push(`${f}: generated MCP cache must not be tracked`);
  if (SELF.has(f) || !existsSync(join(ROOT, f))) continue;
  if (/\.(png|ico|woff2?|jpg|webp)$/i.test(f)) continue;
  const text = readFileSync(join(ROOT, f), 'utf8');
  for (const hit of scanText(f, text)) {
    // Store item ids are public route parts in fixtures; C2C ids never are.
    failures.push(hit);
  }
}

if (failures.length) {
  console.error(`guard-source: ${failures.length} failure(s)`);
  for (const m of failures) console.error('  ' + m);
  process.exit(1);
}
console.log(`guard-source: ok (${listed.length} files)`);
