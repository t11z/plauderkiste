import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { DB_FILE, migrate, openDb } from './db.ts';
import * as memories from './memory-store.ts';
import * as rooms from './room-store.ts';
import * as store from './store.ts';

const PURGE_INTERVAL = 15 * 60_000;

/** The setup code goes to the log as plain text: whoever can read the container log owns the instance. */
function printSetupBanner(origin: string, code: string): void {
  const lines = [
    'Plauderkiste is not set up yet.',
    `Open:        ${origin}`,
    `Setup code:  ${code}`,
    'The code changes every time the server starts.',
  ];
  const rule = '-'.repeat(Math.max(...lines.map((line) => line.length)) + 2);
  process.stdout.write(`\n${rule}\n${lines.map((line) => ` ${line}`).join('\n')}\n${rule}\n\n`);
}

export async function serve(): Promise<void> {
  const config = loadConfig();
  mkdirSync(config.dataDir, { recursive: true });
  const db = openDb(join(config.dataDir, DB_FILE));
  const migration = migrate(db, { backupDir: join(config.dataDir, 'backups') });
  const app = await buildApp({ config, db, now: Date.now, logger: true });
  if (migration.from !== migration.to) {
    app.log.info({ from: migration.from, to: migration.to, backup: migration.backup }, 'database schema updated');
  }

  // Rooms live in memory, so a session that was open when the last process stopped is over.
  rooms.closeOpenSessions(db, Date.now());
  const purge = () => {
    store.purgeExpired(db, Date.now());
    rooms.purgeVerbatim(db, Date.now());
    rooms.purgeUsage(db, Date.now());
    memories.purgeMemory(db, Date.now());
  };
  purge();
  // Sessions that ended without a digest, because the server was stopped or the provider failed, get theirs now.
  void app.rooms.digester.catchUp();
  const timer = setInterval(purge, PURGE_INTERVAL);
  timer.unref();

  let stopping = false;
  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    app.log.info({ signal }, 'shutting down');
    clearInterval(timer);
    app.close().then(
      () => db.close(),
      (error) => {
        app.log.error(error);
        process.exitCode = 1;
      },
    );
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));

  await app.listen({ port: config.port, host: config.host });
  const code = store.issueFirstSetupCode(db, Date.now());
  if (code) printSetupBanner(config.origin, code);
}
