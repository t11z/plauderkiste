import { execFileSync } from 'node:child_process';
import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';

/** Gives the page a software passkey authenticator that confirms the user on its own, like a fingerprint that always matches. */
async function addAuthenticator(context: BrowserContext, page: Page): Promise<void> {
  const client = await context.newCDPSession(page);
  await client.send('WebAuthn.enable');
  await client.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function newDevice(browser: Browser, options: { passkeys: boolean }): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (options.passkeys) await addAuthenticator(context, page);
  return page;
}

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

async function confirmWithPasskey(page: Page): Promise<void> {
  await expect(heading(page, 'Parent area')).toBeVisible();
  await button(page, 'Continue with passkey').click();
  await expect(heading(page, 'Children')).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

let parent: Page;

test('a fresh instance is set up with the code from the log', async ({ browser }) => {
  parent = await newDevice(browser, { passkeys: true });
  await parent.goto('/');
  await expect(heading(parent, 'Set up your Plauderkiste')).toBeVisible();

  await parent.getByLabel('Setup code').fill('AAAA-BBBB-CCCC');
  await parent.getByLabel('Your name').fill('Alex');
  await button(parent, 'Create passkey').click();
  await expect(parent.getByRole('alert')).toHaveText('This code is not valid or has expired.');

  await parent.getByLabel('Setup code').fill(process.env.E2E_SETUP_CODE ?? '');
  await button(parent, 'Create passkey').click();
  await expect(heading(parent, 'Children')).toBeVisible();
  await expect(parent.getByText('No child profile yet.')).toBeVisible();
});

test('the parent creates a child, pairs the device, and the child opens the empty room', async () => {
  await button(parent, 'Add a child').click();
  await parent.getByLabel('Nickname').fill('Kim');
  await parent.getByLabel('Rocket').check({ force: true });
  await parent.getByLabel('Language in the room').selectOption('en');
  await button(parent, 'Save').click();
  await expect(parent.getByRole('listitem').filter({ hasText: 'Kim' })).toContainText('English');

  await button(parent, 'Pair this device').click();
  await expect(parent.getByText('This device is paired.')).toBeVisible();
  await button(parent, 'Open the child view').click();

  await expect(heading(parent, 'Who is chatting today?')).toBeVisible();
  await button(parent, 'Kim').click();
  await expect(heading(parent, 'Hello, Kim!')).toBeVisible();
  await expect(parent.getByText('The room is still empty.')).toBeVisible();

  // A reload keeps the child in the room: the device session carries it, no sign-in involved.
  await parent.reload();
  await expect(heading(parent, 'Hello, Kim!')).toBeVisible();
});

test('the parent area demands a fresh passkey confirmation, also on a paired device', async () => {
  await button(parent, 'Leave the room').click();
  await button(parent, 'Parents').click();
  await expect(button(parent, 'Continue with passkey')).toBeVisible();
  await expect(heading(parent, 'Children')).toBeHidden();
  expect((await parent.request.get('/api/parent/overview')).status()).toBe(401);

  await confirmWithPasskey(parent);

  // Reloading the page ends the parent session as well.
  await parent.reload();
  await expect(button(parent, 'Continue with passkey')).toBeVisible();
  expect((await parent.request.get('/api/parent/overview')).status()).toBe(401);
  await confirmWithPasskey(parent);
});

test('a second device is paired with a code and unpaired again', async ({ browser }) => {
  await parent.getByLabel('Name of the device').fill('Tablet');
  await button(parent, 'Pair another device').click();
  const code = (await parent.getByTestId('pairing-code').innerText()).trim();
  expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);

  const tablet = await newDevice(browser, { passkeys: false });
  await tablet.goto('/');
  await expect(heading(tablet, 'This device is not paired yet')).toBeVisible();
  // Typed the way people type: lower case, no dash.
  await tablet.getByLabel('Pairing code').fill(code.toLowerCase().replace('-', ''));
  await button(tablet, 'Pair this device').click();
  await button(tablet, 'Kim').click();
  await expect(heading(tablet, 'Hello, Kim!')).toBeVisible();

  // The code works once.
  const stranger = await newDevice(browser, { passkeys: false });
  await stranger.goto(`/#pair=${code}`);
  await expect(stranger.getByRole('alert')).toHaveText('This code is not valid or has expired.');
  await stranger.context().close();

  // A paired device without a parent's passkey gets nowhere near the parent area.
  expect((await tablet.request.get('/api/parent/overview')).status()).toBe(401);

  await parent.reload();
  await confirmWithPasskey(parent);
  const row = parent.getByRole('listitem').filter({ hasText: 'Tablet' });
  await row.getByRole('button', { name: 'Unpair' }).click();
  await row.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(row).toBeHidden();

  await tablet.reload();
  await expect(heading(tablet, 'This device is not paired yet')).toBeVisible();
  await tablet.context().close();
});

test('another parent joins through an invitation link that works once', async ({ browser }) => {
  await button(parent, 'Invite another parent').click();
  const link = await parent.getByTestId('invitation-link').inputValue();
  expect(link).toContain('/#invite=');

  const second = await newDevice(browser, { passkeys: true });
  await second.goto(link);
  await expect(heading(second, 'Join as a parent')).toBeVisible();
  // The token leaves the address bar as soon as it has been read.
  expect(new URL(second.url()).hash).toBe('');
  await second.getByLabel('Your name').fill('Sam');
  await button(second, 'Create passkey').click();
  await expect(heading(second, 'Parents and passkeys')).toBeVisible();
  await expect(second.getByRole('listitem').filter({ hasText: 'Sam' })).toContainText('you');
  await expect(second.getByRole('listitem').filter({ hasText: 'Alex' })).toBeVisible();
  await second.context().close();

  const third = await newDevice(browser, { passkeys: true });
  await third.goto(link);
  await third.getByLabel('Your name').fill('Robin');
  await button(third, 'Create passkey').click();
  await expect(third.getByRole('alert')).toHaveText('This code is not valid or has expired.');
  await third.context().close();
});

test('the recovery command lets the operator back in when every passkey is lost', async ({ browser }) => {
  const output = execFileSync(process.execPath, ['apps/server/dist/main.js', 'setup-code'], {
    env: { ...process.env, DATA_DIR: process.env.E2E_DATA_DIR, NODE_OPTIONS: '--disable-warning=ExperimentalWarning' },
    encoding: 'utf8',
  });
  const code = /Setup code:\s+([0-9A-Z-]+)/.exec(output)?.[1] ?? '';

  const rescuer = await newDevice(browser, { passkeys: true });
  await rescuer.goto('/parents');
  await button(rescuer, 'Lost every passkey?').click();
  await rescuer.getByLabel('Setup code').fill(code);
  await rescuer.getByLabel('Your name').fill('Toni');
  await button(rescuer, 'Create passkey').click();
  await expect(heading(rescuer, 'Children')).toBeVisible();
  await expect(rescuer.getByRole('listitem').filter({ hasText: 'Toni' })).toContainText('you');
  await rescuer.context().close();
});
