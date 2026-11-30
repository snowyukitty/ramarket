// OS-backed exclusive writer lock. The lock is a listening named pipe (Windows)
// or abstract Unix socket (Linux): only one process can listen on the name, and
// the OS releases it when the process exits, however it exits. There is no
// lock file, so there is no stale-lock recovery that could remove a live
// writer's lock.

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:net';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

export class LockBusyError extends Error {}

export function lockName(dataDir: string): string {
  // Physical identity: junctions, symlinks and case variants of one directory share one lock.
  let physical = resolve(dataDir);
  try {
    physical = realpathSync.native(physical);
  } catch {
    /* not created yet: callers mkdir first */
  }
  const key = process.platform === 'win32' ? physical.toLowerCase() : physical;
  const id = createHash('sha256').update(key).digest('hex').slice(0, 24);
  if (process.platform === 'win32') return `\\\\.\\pipe\\ramarket-ingest-${id}`;
  if (process.platform === 'linux') return `\0ramarket-ingest-${id}`;
  throw new Error('ingest lock: unsupported platform (Windows named pipe or Linux abstract socket required)');
}

export interface HeldLock {
  release(): Promise<void>;
}

export function acquireLock(dataDir: string): Promise<HeldLock> {
  const name = lockName(dataDir);
  return new Promise((resolvePromise, reject) => {
    const server: Server = createServer((sock) => sock.destroy());
    server.once('error', (e: NodeJS.ErrnoException) => {
      reject(e.code === 'EADDRINUSE' || e.code === 'EACCES' ? new LockBusyError('ingest.locked') : e);
    });
    server.listen(name, () => {
      server.unref();
      resolvePromise({
        release: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}
