import { defineConfig } from '@playwright/test';
import { ORIGIN } from './e2e/env.ts';

/** End-to-end tests run against the built server and web interface: `npm run build` first. */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  // One server with one database: the tests tell one story and run in order.
  workers: 1,
  fullyParallel: false,
  // The characters speak at reading pace, so a test that plays several scenes takes its time.
  timeout: 90_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: ORIGIN, locale: 'en-US', trace: 'off' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
