import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ORIGIN, PORT } from './env.ts';

/**
 * Starts the built server on an empty data directory and reads the setup code from its output,
 * the same way an operator reads it from the container log.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const dataDir = mkdtempSync(join(tmpdir(), 'plauderkiste-e2e-'));
  const env = {
    ...process.env,
    PUBLIC_URL: ORIGIN,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    DATA_DIR: dataDir,
    NODE_OPTIONS: '--disable-warning=ExperimentalWarning',
  };
  const server = spawn(process.execPath, ['apps/server/dist/main.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] });

  const code = await new Promise<string>((resolve, reject) => {
    let log = '';
    const timer = setTimeout(
      () => reject(new Error(`The server printed no setup code within 15 seconds:\n${log}`)),
      15_000,
    );
    server.stdout.on('data', (chunk: Buffer) => {
      log += chunk.toString();
      const match = /Setup code:\s+([0-9A-Z-]+)/.exec(log);
      if (match?.[1]) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    server.once('exit', (exitCode) => {
      clearTimeout(timer);
      reject(new Error(`The server stopped with code ${exitCode}. Did you run "npm run build"?\n${log}`));
    });
  });

  process.env.E2E_SETUP_CODE = code;
  process.env.E2E_DATA_DIR = dataDir;

  return async () => {
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await once(server, 'exit');
    }
    rmSync(dataDir, { recursive: true, force: true });
  };
}
