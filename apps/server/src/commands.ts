import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { dataDirFromEnv } from './config.ts';
import { backupName, backupTo, DB_FILE, LATEST_SCHEMA_VERSION, openDb, schemaVersion } from './db.ts';
import * as store from './store.ts';

const USAGE = `Usage: plauderkiste <command>

  serve              Start the server (default).
  setup-code         Print a code that creates a new parent account. Valid for 15 minutes.
                     Use it when every passkey is lost.
  backup [file]      Write a consistent copy of the database. Works while the server runs.
  status             Show schema version and how many accounts, profiles and devices exist.
  health             Exit with 0 if the server answers on its port.
`;

type Out = (line: string) => void;

function openExisting(): ReturnType<typeof openDb> {
  const file = join(dataDirFromEnv(), DB_FILE);
  if (!existsSync(file)) {
    throw new Error(`No database at ${file}. Start the server once, or check DATA_DIR.`);
  }
  const db = openDb(file);
  if (schemaVersion(db) === 0) {
    db.close();
    throw new Error(`The database at ${file} is empty. Start the server once.`);
  }
  return db;
}

/** The page that takes the code. The command also works where only the volume is at hand and no address is set. */
function setupAddress(): string {
  const origin = process.env.PUBLIC_URL;
  return origin && URL.canParse(origin) ? new URL('/setup', origin).href : 'the page /setup of your Plauderkiste';
}

async function health(): Promise<boolean> {
  const port = Number(process.env.PORT ?? 8080);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}

/** Runs an operator command and returns the exit code. */
export async function runCommand(command: string, args: string[], out: Out = console.log): Promise<number> {
  switch (command) {
    case 'setup-code': {
      const db = openExisting();
      try {
        const code = store.issueRecoveryCode(db, Date.now());
        out(`Setup code:  ${code}`);
        out(`Valid for 15 minutes. Open ${setupAddress()} and enter it there.`);
      } finally {
        db.close();
      }
      return 0;
    }
    case 'backup': {
      const db = openExisting();
      try {
        const now = Date.now();
        const target = resolve(args[0] ?? join(dataDirFromEnv(), 'backups', backupName('manual', now)));
        if (existsSync(target)) throw new Error(`${target} already exists. Choose another file name.`);
        mkdirSync(dirname(target), { recursive: true });
        backupTo(db, target);
        out(`Backup written to ${target}`);
      } finally {
        db.close();
      }
      return 0;
    }
    case 'status': {
      const db = openExisting();
      try {
        const counts = store.counts(db, Date.now());
        out(`Schema version:  ${schemaVersion(db)} (this release: ${LATEST_SCHEMA_VERSION})`);
        out(`Parent accounts: ${counts.parents} (${counts.passkeys} passkeys)`);
        out(`Child profiles:  ${counts.children}`);
        out(`Paired devices:  ${counts.devices}`);
      } finally {
        db.close();
      }
      return 0;
    }
    case 'health':
      return (await health()) ? 0 : 1;
    case 'help':
    case '--help':
    case '-h':
      out(USAGE);
      return 0;
    default:
      out(`Unknown command: ${command}\n\n${USAGE}`);
      return 2;
  }
}
