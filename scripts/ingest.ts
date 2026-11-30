// npm run ingest -- <staged.json> [--data-dir <dir>] [--allow-fixture]
// Gate 2. Exit 0 on written/noop, 1 on rejection (path + rule codes only).

import { readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { ingest } from '../src/lib/ingest-core.ts';
import { loadContracts, loadSchema, ROOT } from '../src/lib/load.ts';
import { ValidationError } from '../src/lib/validate.ts';

const args = process.argv.slice(2);
const flagValue = (flag: string): string | undefined => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const staged = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--data-dir');
const dataDirArg = flagValue('--data-dir') ?? 'data';
const allowFixture = args.includes('--allow-fixture');

if (!staged) {
  console.error('usage: npm run ingest -- <staged.json> [--data-dir <dir>] [--allow-fixture]');
  process.exit(2);
}
const dataDir = isAbsolute(dataDirArg) ? dataDirArg : join(ROOT, dataDirArg);
if (allowFixture && resolve(dataDir) === resolve(join(ROOT, 'data'))) {
  console.error('refused: fixture data may not be ingested into the production data directory');
  process.exit(1);
}

try {
  const result = await ingest({
    stagedText: readFileSync(resolve(staged), 'utf8'),
    dataDir,
    schema: loadSchema(),
    contracts: loadContracts(),
    allowFixture,
  });
  console.log(JSON.stringify(result));
} catch (e) {
  if (e instanceof ValidationError) {
    for (const i of e.issues) console.error(`${i.path} [${i.rule}]`);
    process.exit(1);
  }
  console.error(e instanceof Error ? e.message.replace(/[A-Za-z]:\\[^\s]*/g, '<path>') : 'ingest failed');
  process.exit(1);
}
