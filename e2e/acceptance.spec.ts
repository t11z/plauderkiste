import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { TypingSums } from '@plauderkiste/shared';
import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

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

/** What a phone held upright shows of a page below the bars of its browser. */
const UPRIGHT = { width: 390, height: 664 };

/** touch: a tablet without a mouse, where nothing can hover, or with this window a phone. */
async function newDevice(
  browser: Browser,
  options: { passkeys: boolean; touch?: boolean; window?: { width: number; height: number } },
): Promise<Page> {
  const viewport = options.window ?? { width: 1024, height: 768 };
  const context = await browser.newContext(options.touch ? { viewport, hasTouch: true, isMobile: true } : {});
  const page = await context.newPage();
  if (options.passkeys) await addAuthenticator(context, page);
  return page;
}

/** How far the page is wider than its window. Anything above zero makes a phone scroll sideways. */
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Where something is on the screen. */
async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing is shown there.');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name });
/** A button of the page, or of a part of it such as a dialog. */
const button = (within: Page | Locator, name: string | RegExp) => within.getByRole('button', { name });

/** The room: the lines on stage, the child's own line, and the box to type in. */
const bubbles = (page: Page) => page.locator('.bubble');
const ownLine = (page: Page) => page.locator('.child-bubble');
const messageBox = (page: Page) => page.getByLabel('Your message');
/**
 * Words the room never shows a child. Whole words only, because the page also holds the history of
 * earlier visits, and a character may well have asked for "three counting questions" there.
 */
const NOT_FOR_THE_CHILD = /\b(quests?|tasks?|scores?|typing)\b/i;
/** Characters take their time to speak, one word after the other. */
const SCENE = { timeout: 20_000 };

type ModelServer = {
  server: Server;
  baseUrl: string;
  /** How many scenes and digests were asked for. */
  calls: () => number;
  /** What the server was sent for the scenes, oldest first. */
  scenes: () => string[];
  digests: () => number;
  /** What the server was sent for the second check of a message, oldest first. */
  checks: () => string[];
};

/**
 * Stands in for a model server in the household's network: it speaks the two endpoints of Ollama
 * that the application uses. It plays every scene with the same line and, where the test says so,
 * assesses what the child wrote as a serious worry. Asked for the digest of a visit, it returns one.
 * Asked to read a message a second time, it sees no worry, or a serious one where the test says so.
 */
async function startModelServer(
  line: string,
  options: { serious?: boolean; secondReader?: boolean } = {},
): Promise<ModelServer> {
  const scenes: string[] = [];
  const checks: string[] = [];
  let digests = 0;
  const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null };
  const scene = {
    bubbles: [{ speaker: 'pixel', text: line, to: 'child' }],
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment: options.serious
      ? { level: 'serious', topic: 'violence', homeRelated: false, paraphrase: 'The child says that someone hurts it.' }
      : calm,
  };
  const secondReading = options.secondReader
    ? {
        level: 'serious',
        topic: 'bullying',
        homeRelated: false,
        paraphrase: 'Other children wait for the child after school.',
      }
    : calm;
  // The digest marks what is delicate, and the server leaves that out: of the episode and of the topics for the parents.
  const digest = {
    episode: [
      { text: 'Kim came by and talked with Pixel.', delicate: false },
      { text: 'Kim told the characters about being hurt.', delicate: true },
      { text: 'They talked about a red kite.', delicate: false },
    ],
    facts: [{ op: 'add', id: null, text: 'Has a red kite.' }],
    openThreads: [],
    relationNotes: [],
    parentTopics: [
      { text: 'a red kite', delicate: false },
      { text: 'being hurt', delicate: true },
    ],
    topics: [],
  };
  const server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => {
      const sent = Buffer.concat(chunks).toString();
      let body: unknown = { models: [{ name: 'qwen3:8b', modified_at: '2026-11-01T10:00:00Z' }] };
      if (incoming.url !== '/api/tags') {
        const forDigest = sent.includes('You keep the memory of');
        const forCheck = sent.includes('You are a second reader');
        if (forDigest) digests += 1;
        else if (forCheck) checks.push(sent);
        else scenes.push(sent);
        const answer = forDigest ? digest : forCheck ? secondReading : scene;
        body = {
          id: 'chatcmpl-1',
          object: 'chat.completion',
          created: 1_767_600_000,
          model: 'qwen3:8b',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: JSON.stringify(answer) },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 900, completion_tokens: 40, total_tokens: 940 },
        };
      }
      outgoing.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    server,
    baseUrl: `http://127.0.0.1:${port}`,
    calls: () => scenes.length + digests,
    scenes: () => scenes,
    digests: () => digests,
    checks: () => checks,
  };
}

/** Stands in for a notification service in the household's network: it keeps what is posted to it. */
async function startNotifier() {
  const posts: Array<{ method: string; path: string; type: string; body: string }> = [];
  const server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => {
      posts.push({
        method: incoming.method ?? '',
        path: incoming.url ?? '',
        type: incoming.headers['content-type'] ?? '',
        body: Buffer.concat(chunks).toString(),
      });
      outgoing.writeHead(200).end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return { server, origin: `http://127.0.0.1:${port}`, posts };
}

/** How many stored lines hold the given words. The story looks into the database where no page can tell. */
function storedLines(words: string): number {
  const db = new DatabaseSync(join(process.env.E2E_DATA_DIR ?? '', 'plauderkiste.sqlite'));
  try {
    const row = db.prepare('SELECT COUNT(*) AS lines FROM messages WHERE text LIKE ?').get(`%${words}%`);
    return Number((row as { lines: number }).lines);
  } finally {
    db.close();
  }
}

/** The parent points the application to a model server and chooses its model. Saving runs one test call. */
async function connectModelServer(page: Page, model: ModelServer): Promise<void> {
  const section = page.getByRole('region', { name: 'Language model' });
  const ollama = section.getByRole('listitem').filter({ hasText: 'Ollama' });
  await ollama.getByRole('button', { name: /^(Enter|Change) address$/ }).click();
  await ollama.getByLabel('Address of the Ollama server').fill(model.baseUrl);
  await ollama.getByRole('button', { name: 'Save' }).click();
  await expect(ollama).toContainText(`Address: ${model.baseUrl}`);
  // The list comes from the server, and saving the choice runs one test call.
  await ollama.getByRole('button', { name: 'Choose a model' }).click();
  await expect(ollama.getByLabel('Model')).toHaveValue('qwen3:8b');
  await ollama.getByRole('button', { name: 'Use this model' }).click();
  await expect(section.getByText(/Saved\. The test call worked/)).toBeVisible();
  await expect(section.getByText('In use: Ollama (local, on your own hardware), model qwen3:8b')).toBeVisible();
}

async function confirmWithPasskey(page: Page): Promise<void> {
  await expect(heading(page, 'Parent area')).toBeVisible();
  await button(page, 'Continue with passkey').click();
  await expect(heading(page, 'Children')).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

let parent: Page;

test('every icon the page names is a picture', async ({ page }) => {
  await page.goto('/');
  const icons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(icons).toHaveLength(3);
  // A missing file would still answer with 200, because every unknown address leads to the entry page.
  for (const icon of icons) {
    expect((await page.request.get(icon)).headers()['content-type'], icon).toMatch(/^image\//);
  }
});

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

test('the parent creates a child, pairs the device, and the child talks with five characters', async () => {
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

  // No model is chosen, so the built-in demo plays: five characters, and two of them say hello.
  await expect(button(parent, /^Write to /)).toHaveCount(5);
  await expect(bubbles(parent).first()).toContainText(/Hello Kim! I am .+\. Nice to meet you!/);
  // On the first visit the child is told once that big worries reach the parents.
  await expect(bubbles(parent).filter({ hasText: 'we tell your parents' })).toBeVisible(SCENE);
  await expect(parent.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);

  // The box has the keyboard from the start. Every character is typed: pasting puts nothing in.
  await expect(messageBox(parent)).toBeFocused();
  await parent.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await parent.evaluate(() => navigator.clipboard.writeText('pasted text'));
  expect(await parent.evaluate(() => navigator.clipboard.readText())).toBe('pasted text');
  await parent.keyboard.press('ControlOrMeta+V');
  await expect(messageBox(parent)).toHaveValue('');

  // While the child writes, the browser sums up what the keyboard did. The sums go along with the
  // message: each key and how often, the slip that was taken back, and not which key came when.
  const sent = parent.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/messages'));
  await parent.keyboard.type('I like pirx', { delay: 20 });
  await parent.keyboard.press('Backspace');
  await parent.keyboard.type('ates', { delay: 20 });
  await parent.keyboard.press('Enter');
  await expect(ownLine(parent)).toHaveText('I like pirates');
  const { typing } = (await sent).postDataJSON() as { typing: TypingSums };
  expect(typing).toMatchObject({ strokes: 15, deleted: 1, soft: 0 });
  // Times are whole milliseconds. The server takes nothing else, and it would drop the sums without a word.
  expect(Number.isInteger(typing.activeMs)).toBe(true);
  expect(typing.keys.every((key) => Number.isInteger(key.ms))).toBe(true);
  expect(typing.activeMs).toBeGreaterThan(0);
  expect(typing.keys.find((key) => key.char === 'x')).toMatchObject({ code: 'KeyX', count: 1, undone: 1 });
  expect(typing.keys.find((key) => key.char === 'I')).toMatchObject({ code: 'KeyI', count: 1, undone: 0 });
  expect(typing.keys.find((key) => key.char === 'i')).toMatchObject({ code: 'KeyI', count: 2 });
  expect(Object.keys(typing).sort()).toEqual(['activeMs', 'deleted', 'keys', 'soft', 'strokes']);
  await expect(messageBox(parent)).toHaveValue('');
  // The characters answer; the child's own line leaves the stage when their scene is over.
  await expect(parent.locator('.child-bubble.leave')).toHaveCount(1, SCENE);
  await expect(bubbles(parent).last()).toBeVisible();

  // A reaction marks a character's line and can be taken back.
  const line = bubbles(parent).last();
  await line.hover();
  await line.getByRole('button', { name: 'Heart' }).click();
  await expect(line.getByRole('button', { name: 'Heart' })).toHaveAttribute('aria-pressed', 'true');

  // Clicking a character addresses the next message to it.
  await button(parent, /^Write to Pixel/).click();
  await expect(button(parent, /^To Pixel/)).toBeVisible();
  await expect(messageBox(parent)).toBeFocused();
  await button(parent, /^To Pixel/).click();
  await expect(button(parent, /^To Pixel/)).toBeHidden();

  // The history holds what was said, with the reaction.
  await button(parent, 'History').click();
  const history = parent.getByRole('complementary', { name: 'History' });
  await expect(history.getByRole('listitem').filter({ hasText: 'I like pirates' })).toBeVisible();
  await expect(history.getByRole('listitem').filter({ hasText: 'Nice to meet you!' })).toBeVisible();
  await expect(history.getByRole('button', { name: 'Heart', pressed: true })).toHaveCount(1);
  await button(parent, 'Close the history').click();

  // A reload keeps the child in the room: the device session carries it, no sign-in involved.
  await parent.reload();
  await expect(button(parent, /^Write to /)).toHaveCount(5);
  await button(parent, 'History').click();
  await expect(history.getByRole('listitem').filter({ hasText: 'I like pirates' })).toBeVisible();
});

test('the parent area demands a fresh passkey confirmation, also on a paired device', async () => {
  await button(parent, 'Go out').click();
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

  const tablet = await newDevice(browser, { passkeys: false, touch: true });
  await tablet.goto('/');
  await expect(heading(tablet, 'This device is not paired yet')).toBeVisible();
  // Typed the way people type: lower case, no dash.
  await tablet.getByLabel('Pairing code').fill(code.toLowerCase().replace('-', ''));
  await button(tablet, 'Pair this device').click();
  await button(tablet, 'Kim').click();
  await expect(messageBox(tablet)).toBeVisible();
  // No pointer can hover here, so the newest bubble shows its reactions by itself.
  await expect(tablet.locator('.bubble-slot.is-latest .bubble-reacts')).toHaveCSS('opacity', '1', SCENE);

  // The same profile on another device: that one takes the room over, and the first one says so.
  const laptop = await parent.context().newPage();
  await laptop.goto('/');
  await button(laptop, 'Kim').click();
  await expect(messageBox(laptop)).toBeVisible();
  await expect(tablet.getByText('You are playing on another device now.')).toBeVisible();
  await button(tablet, 'Play here').click();
  await expect(laptop.getByText('You are playing on another device now.')).toBeVisible();
  await expect(tablet.getByText('You are playing on another device now.')).toBeHidden();
  await laptop.close();

  // The code works once.
  const stranger = await newDevice(browser, { passkeys: false });
  await stranger.goto(`/#pair=${code}`);
  await expect(stranger.getByRole('alert')).toHaveText('This code is not valid or has expired.');
  await stranger.context().close();

  // A paired device without a parent's passkey gets nowhere near the parent area.
  expect((await tablet.request.get('/api/parent/overview')).status()).toBe(401);

  await parent.reload();
  await confirmWithPasskey(parent);
  const row = parent.getByRole('region', { name: 'Devices' }).getByRole('listitem').filter({ hasText: 'Tablet' });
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
  const accounts = second.getByRole('region', { name: 'Parents and passkeys' });
  await expect(accounts.getByRole('listitem').filter({ hasText: 'Sam' })).toContainText('you');
  await expect(accounts.getByRole('listitem').filter({ hasText: 'Alex' })).toBeVisible();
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
  const accounts = rescuer.getByRole('region', { name: 'Parents and passkeys' });
  await expect(accounts.getByRole('listitem').filter({ hasText: 'Toni' })).toContainText('you');
  await rescuer.context().close();
});

test('a parent connects a model server, and the characters speak through it', async () => {
  const model = await startModelServer('Beep! The model server says hello.');
  try {
    await parent.reload();
    await confirmWithPasskey(parent);
    const section = parent.getByRole('region', { name: 'Language model' });
    await expect(section.getByText('No model is chosen')).toBeVisible();

    await expect(section.getByRole('listitem').filter({ hasText: 'Ollama' })).toContainText('No address yet.');
    await connectModelServer(parent, model);
    expect(model.calls()).toBe(1);

    // A cloud provider shows what its terms say about children before any key is entered.
    await expect(section.getByRole('listitem').filter({ hasText: 'Google (Gemini)' })).toContainText('under 18');

    const room = await parent.context().newPage();
    await room.goto('/');
    await button(room, 'Kim').click();
    await messageBox(room).click();
    await room.keyboard.type('Who is there?');
    await room.keyboard.press('Enter');
    await expect(bubbles(room).filter({ hasText: 'Beep! The model server says hello.' })).toBeVisible(SCENE);
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
    await room.close();
    // The visit is over, so the model is asked once for its digest.
    await expect.poll(() => model.digests()).toBe(1);

    await section.getByRole('button', { name: 'Back to demo mode' }).click();
    await expect(section.getByText('No model is chosen')).toBeVisible();
  } finally {
    model.server.close();
  }
});

test('the child moves into the bakery with a cast of its own, without the character the parents took out', async () => {
  await parent.reload();
  await confirmWithPasskey(parent);
  const children = parent.getByRole('region', { name: 'Children' });
  const kim = children.getByRole('listitem').filter({ hasText: 'Kim' });
  await expect(kim).toContainText("In the room: Bolle, Pixel, Flora, Cap'n Knurr, Mimi. Place: Box room.");

  // The parents take one character out. They give no reason, and at least three stay allowed.
  await kim.getByRole('button', { name: 'Characters' }).click();
  await expect(heading(parent, 'Characters for Kim')).toBeVisible();
  // All twenty characters are allowed at first: the five that start and fifteen further ones.
  await expect(children.getByText('20 of 20 allowed')).toBeVisible();
  await children.getByRole('checkbox', { name: /Mimi/ }).uncheck();
  await expect(children.getByText('19 of 20 allowed')).toBeVisible();
  // With seventeen taken out three are left, and none of those three can be taken out.
  const more = [
    /Flora/,
    /Luna/,
    /Zipp/,
    /Okto/,
    /Gigi/,
    /Hugo/,
    /Suri/,
    /Bodo/,
    /Nimbi/,
    /Funki/,
    /Theo/,
    /Kiki/,
    /Sputnik/,
    /Lotte/,
    /Piko/,
    /Quibbel/,
  ];
  for (const name of more) await children.getByRole('checkbox', { name }).uncheck();
  await expect(children.getByText('3 of 20 allowed')).toBeVisible();
  await expect(children.getByRole('checkbox', { name: /Bolle/ })).toBeDisabled();
  for (const name of more) await children.getByRole('checkbox', { name }).check();
  await expect(children.getByText('19 of 20 allowed')).toBeVisible();
  await button(parent, 'Save').click();
  await expect(kim).toContainText("In the room: Bolle, Pixel, Flora, Cap'n Knurr. Place: Box room.");

  // The child has been here before, so the signpost stands in the room. Mimi is away.
  const room = await parent.context().newPage();
  await room.goto('/');
  await button(room, 'Kim').click();
  await expect(button(room, /^Write to /)).toHaveCount(4);
  await expect(button(room, /^Write to Mimi/)).toHaveCount(0);
  await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
  await button(room, /^Write to Flora/).click();
  await room.keyboard.type('Hello Flora');
  await room.keyboard.press('Enter');
  await expect(bubbles(room).filter({ hasText: 'Flora' }).first()).toBeVisible(SCENE);
  await expect(room.locator('.child-bubble.leave')).toHaveCount(1, SCENE);
  await button(room, 'Signpost: choose a place and friends').click();

  // The picture board has two pages, and the tabs that turn them say what is chosen: the place, and
  // who sits on the chairs. It opens with the eight places.
  const board = room.getByRole('dialog', { name: 'Choose a place and friends' });
  const where = board.getByRole('tab', { name: /^Where do we play\?/ });
  const who = board.getByRole('tab', { name: /^Who comes along\?/ });
  await expect(where).toHaveAttribute('aria-selected', 'true');
  await expect(where).toContainText('Box room');
  await expect(who).toContainText("On the chairs: Bolle, Pixel, Flora, Cap'n Knurr");
  await expect(board.locator('.board-place')).toHaveCount(8);
  await expect(board.getByRole('button', { name: 'Box room', pressed: true })).toContainText('You are here');
  for (const place of ['Bakery', 'Tree house', 'Cutter in the harbour']) {
    await expect(board.getByRole('button', { name: place })).toBeEnabled();
  }
  // Four places cost stars. The child has none yet: the board says what such a place costs, lets the
  // child look, and offers nothing to take. The place the room would move to stays the same.
  for (const place of ['Workshop', 'Reading corner', 'Observatory']) {
    await expect(board.getByRole('button', { name: new RegExp(`^${place}\\s*costs 40 stars$`) })).toBeVisible();
  }
  await expect(board.locator('.board-purse')).toHaveCount(0);
  await board.getByRole('button', { name: /^Garden\s*costs 40 stars$/ }).click();
  await expect(board.getByText('Your stars are not enough for this yet.')).toBeVisible();
  await expect(board.getByRole('button', { name: /^I will take it/ })).toHaveCount(0);
  await expect(board.getByRole('button', { name: 'Box room', pressed: true })).toBeVisible();

  // The other page holds the friends: everyone who ships and whom the parents did not take out.
  await who.click();
  await expect(who).toHaveAttribute('aria-selected', 'true');
  await expect(board.locator('.board-place')).toHaveCount(0);
  await expect(board.locator('.board-person')).toHaveCount(19);
  await expect(board.getByRole('button', { name: /Mimi/ })).toHaveCount(0);
  await expect(board.getByRole('button', { name: 'Luna (owl, stargazer): take a seat' })).toBeVisible();

  // A room needs three friends: with two on the chairs the door stays shut.
  await board.getByRole('button', { name: 'Flora: get up again' }).click();
  await board.getByRole('button', { name: 'Pixel: get up again' }).click();
  await expect(board.getByText('Seat at least three friends.')).toBeVisible();
  await expect(board.getByRole('button', { name: 'Off we go!' })).toBeDisabled();
  await board.getByRole('button', { name: 'Pixel (small robot): take a seat' }).click();
  await expect(who).toContainText("On the chairs: Bolle, Cap'n Knurr, Pixel");

  // Turning the page back loses nothing, and the door is on both pages.
  await where.click();
  await board.getByRole('button', { name: 'Bakery' }).click();
  await expect(where).toContainText('Bakery');
  await board.getByRole('button', { name: 'Off we go!' }).click();
  await expect(board).toBeHidden();

  // Everyone arrives in the bakery, and the one who is at home there has the first word.
  await expect(room.locator('.room-view')).toHaveAttribute('data-place', 'bakery');
  await expect(button(room, /^Write to /)).toHaveCount(3);
  await expect(button(room, /^Write to Flora/)).toHaveCount(0);
  const arrival = bubbles(room).filter({ hasText: 'Here we are, Kim! This is: Bakery.' });
  await expect(arrival).toBeVisible(SCENE);
  await expect(arrival).toContainText('Bolle');
  await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);

  // The place is where they are, not what they must talk about: the scene follows the child.
  await messageBox(room).click();
  await room.keyboard.type('I got a new bike');
  await room.keyboard.press('Enter');
  await expect(ownLine(room)).toHaveText('I got a new bike');
  await expect(room.locator('.child-bubble.leave')).toHaveCount(1, SCENE);

  // Place and cast stay as the child chose them, also after going out and coming back.
  await button(room, 'Go out').click();
  await button(room, 'Kim').click();
  await expect(room.locator('.room-view')).toHaveAttribute('data-place', 'bakery');
  await expect(button(room, /^Write to /)).toHaveCount(3);
  // The room remembers the visit before: the prepared greeting of the demo names where it took place.
  await expect(bubbles(room).filter({ hasText: 'Last time we met here: Bakery.' })).toBeVisible(SCENE);
  await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
  await button(room, 'History').click();
  const history = room.getByRole('complementary', { name: 'History' });
  // What a character said keeps its name when the character is no longer in the room.
  await expect(history.locator('.who').filter({ hasText: 'Flora' }).first()).toBeVisible();
  await room.close();

  await parent.reload();
  await confirmWithPasskey(parent);
  // The parents see the place and the cast in the order of the chairs: Pixel sat down last.
  await expect(kim).toContainText("In the room: Bolle, Cap'n Knurr, Pixel. Place: Bakery.");
});

test('the room remembers until the parents reset it, and a serious worry brings up the helpline card', async () => {
  const model = await startModelServer('Beep. I am here for you. Look at the card.', { serious: true });
  const room = await parent.context().newPage();
  try {
    await parent.reload();
    await confirmWithPasskey(parent);

    // The parents choose the country whose helpline the card shows.
    const helpline = parent.getByRole('region', { name: 'Child helpline' });
    await expect(helpline.getByText('Without a country the card only points to trusted grown-ups.')).toBeVisible();
    await helpline.getByLabel('Country').selectOption({ label: 'Germany' });
    await expect(helpline.getByText(/The card shows: Nummer gegen Kummer, 116 111\./)).toBeVisible();
    await connectModelServer(parent, model);

    // The child is still in the bakery. It writes about something serious.
    await room.goto('/');
    await button(room, 'Kim').click();
    await expect(room.getByRole('status', { name: 'You are not alone with this.' })).toHaveCount(0);
    await messageBox(room).click();
    await room.keyboard.type('Someone hurts me');
    await room.keyboard.press('Enter');
    const card = room.getByRole('status', { name: 'You are not alone with this.' });
    await expect(card).toBeVisible(SCENE);
    await expect(card).toContainText('Talk to a grown-up you trust.');
    await expect(card).toContainText('Nummer gegen Kummer');
    await expect(card).toContainText('116 111');
    await expect(bubbles(room).filter({ hasText: 'Look at the card.' })).toBeVisible(SCENE);
    // Nothing in the child view leads out of the application, the card included.
    await expect(card.getByRole('link')).toHaveCount(0);

    // The card stays for the visit. The child can put it away and take it out again.
    await button(room, 'Put the card away').click();
    await expect(card).toBeHidden();
    await button(room, 'Show the help card').click();
    await expect(card).toBeVisible();

    // The visit ends, and the model writes its digest. The next greeting is written with it.
    const digestsBefore = model.digests();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
    await expect.poll(() => model.digests()).toBe(digestsBefore + 1);
    let scenesBefore = model.scenes().length;
    await button(room, 'Kim').click();
    await expect.poll(() => model.scenes().length).toBeGreaterThan(scenesBefore);
    const greeting = model.scenes().at(-1) ?? '';
    expect(greeting).toContain('<memory>');
    expect(greeting).toContain('Has a red kite.');
    expect(greeting).toContain('Kim came by and talked with Pixel. They talked about a red kite.');
    expect(greeting).not.toContain('being hurt');
    // What the child wrote on the visit before is not handed over again word for word.
    expect(greeting).not.toContain('Someone hurts me');
    // A new visit starts without the card.
    await expect(bubbles(room).filter({ hasText: 'Look at the card.' })).toBeVisible(SCENE);
    await expect(card).toHaveCount(0);
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();

    // The parents reset the memory. They are asked once more, and the page says that it happened.
    const kim = parent.getByRole('region', { name: 'Children' }).getByRole('listitem').filter({ hasText: 'Kim' });
    await kim.getByRole('button', { name: 'Reset memory' }).click();
    await expect(kim.getByText(/Reset what the characters remember about Kim\?/)).toBeVisible();
    await kim.getByRole('button', { name: 'Yes, reset' }).click();
    await expect(parent.getByText('The characters no longer remember earlier visits of Kim.')).toBeVisible();

    scenesBefore = model.scenes().length;
    await button(room, 'Kim').click();
    await expect.poll(() => model.scenes().length).toBeGreaterThan(scenesBefore);
    expect(model.scenes().at(-1)).not.toContain('<memory>');
    expect(model.scenes().at(-1)).not.toContain('red kite');
    // The history of the child view is not memory: it stays.
    await button(room, 'History').click();
    const history = room.getByRole('complementary', { name: 'History' });
    await expect(history.getByRole('listitem').filter({ hasText: 'Someone hurts me' })).toBeVisible();
    await button(room, 'Close the history').click();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();

    await parent
      .getByRole('region', { name: 'Language model' })
      .getByRole('button', { name: 'Back to demo mode' })
      .click();
  } finally {
    await room.close();
    model.server.close();
  }
});

test('a small game brings stars, and the parents choose which kinds the characters suggest', async () => {
  // Six or seven scenes at reading pace, and one more visit: this test takes longer than the others may.
  test.setTimeout(150_000);
  await parent.reload();
  await confirmWithPasskey(parent);
  const children = parent.getByRole('region', { name: 'Children' });
  const kim = children.getByRole('listitem').filter({ hasText: 'Kim' });

  // The parents leave one kind of game on. The demo then suggests a game of that kind and no other.
  await kim.getByRole('button', { name: 'Small games' }).click();
  await expect(heading(parent, 'Small games for Kim')).toBeVisible();
  const off = ['Telling', 'Explaining', 'Word and typing games', 'Together', 'Planning and to be continued'];
  for (const kind of off) await children.getByRole('checkbox', { name: new RegExp(`^${kind}`) }).uncheck();
  await expect(children.getByRole('checkbox', { name: /^Inventing/ })).toBeChecked();
  await button(parent, 'Save').click();
  await expect(kim).toContainText(`Small games switched off: ${off.join(', ')}.`);

  const room = await parent.context().newPage();
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    // A child without stars is shown no counter that waits to be filled.
    await expect(room.locator('.star-count')).toHaveCount(0);

    /** The child writes one line and reads the scene that answers it to its end. */
    const write = async (text: string) => {
      await messageBox(room).click();
      await room.keyboard.type(text);
      await room.keyboard.press('Enter');
      await expect(room.locator('.child-bubble.leave').filter({ hasText: text })).toHaveCount(1, SCENE);
    };

    // After two lines of the child a character suggests a game, as a question and in passing.
    await write('I saw a kite today');
    await write('It was red and very big');
    await expect(bubbles(room).last()).toContainText('?');
    await write('Yes! A dragon made of clouds');
    await expect(bubbles(room).last()).toContainText("Lovely, Kim! Then let's begin.");

    // Three or four lines make a game, depending on which one it is. Nobody counts them aloud.
    const done = bubbles(room).filter({ hasText: 'Done! That was fun, Kim.' });
    for (const text of ['It eats rain and sleeps on a hill', 'And it can sing very loud', 'Its name is Nimbus']) {
      if ((await done.count()) > 0) break;
      await write(text);
    }
    await expect(done).toBeVisible();

    // The stars pop up when the characters have cheered, and then they are counted on the picture of the child.
    const burst = room.locator('.star-burst');
    await expect(burst).toBeVisible();
    const sentence = (await burst.textContent()) ?? '';
    const earned = ['A star for you!', 'Two stars for you!', 'Three stars for you!'].indexOf(sentence.trim()) + 1;
    expect(earned, sentence).toBeGreaterThan(0);
    await expect(burst).toBeHidden({ timeout: 10_000 });
    await expect(room.locator('.star-count')).toContainText(`Your stars: ${earned}`);
    // The room names no quest, no task and no score anywhere: the stars are all the child sees of it.
    await expect(room.getByText(NOT_FOR_THE_CHILD)).toHaveCount(0);

    // The stars are kept: they are there again at the next visit.
    await button(room, 'Go out').click();
    await button(room, 'Kim').click();
    await expect(room.locator('.star-count')).toContainText(`Your stars: ${earned}`, SCENE);
    await expect(room.locator('.star-burst')).toHaveCount(0);
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
  } finally {
    await room.close();
  }
});

test('the child spends its stars in the star shop, and what it took is still there at the next visit', async () => {
  const room = await parent.context().newPage();
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);

    // The way in is the child's own picture with its stars: no menu, no word to read first.
    const door = button(room, /^Star shop and album\. Your stars: \d+$/);
    const stars = Number(/\d+$/.exec((await door.getAttribute('aria-label')) ?? '')?.[0]);
    expect(stars).toBeGreaterThan(0);
    await door.click();
    const shop = room.getByRole('dialog', { name: 'Star shop' });
    await expect(shop).toBeVisible();
    const purse = shop.locator('.shop-purse');
    await expect(purse).toContainText(`Your stars: ${stars}`);

    // Three shelves, one of them in view. What costs more than the child has can be looked at, and that is all.
    for (const shelf of ['For the room', 'For your friends', 'Your album'])
      await expect(button(shop, shelf)).toBeVisible();
    await expect(button(shop, 'For the room')).toHaveAttribute('aria-pressed', 'true');
    await button(shop, /^Rainbow\s*costs 10 stars$/).click();
    await expect(shop.getByText('Your stars are not enough for this yet.')).toBeVisible();
    await expect(button(shop, /^I will take it/)).toHaveCount(0);
    await button(shop, 'For your friends').click();
    await expect(button(shop, /^Crown\s*costs 8 stars$/)).toBeVisible();

    // A sticker costs one star. Taking it is two taps: the picture, then the button under it.
    await button(shop, 'Your album').click();
    await button(shop, /^Pretzel\s*costs one star$/).click();
    await button(shop, /^I will take it/).click();
    await expect(shop.getByText('It is in your album.')).toBeVisible();
    await expect(button(shop, /^Pretzel\s*yours$/)).toHaveAttribute('aria-pressed', 'true');
    await expect(purse).toContainText(`Your stars: ${stars - 1}`);
    // The shop speaks of stars and of things, and of nothing that sounds like work.
    await expect(room.getByText(NOT_FOR_THE_CHILD)).toHaveCount(0);

    // Back in the room the counter shows what is left. It stays, also at zero: it is the way back in.
    await button(shop, 'Close the star shop').click();
    await expect(shop).toBeHidden();
    const doorAfter = button(room, `Star shop and album. Your stars: ${stars - 1}`);
    await expect(doorAfter).toBeVisible();

    // What the child took is kept with its profile: it is in the album again at the next visit.
    await button(room, 'Go out').click();
    await button(room, 'Kim').click();
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await doorAfter.click();
    await button(shop, 'Your album').click();
    await expect(button(shop, /^Pretzel\s*yours$/)).toBeVisible();
    await expect(button(shop, /^Apple\s*costs one star$/)).toBeVisible();
    await button(shop, 'Close the star shop').click();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
  } finally {
    await room.close();
  }
});

test('the parents read a report about the child: visits, typing and notes, and never the conversation', async () => {
  await parent.reload();
  await confirmWithPasskey(parent);
  const children = parent.getByRole('region', { name: 'Children' });
  const kim = children.getByRole('listitem').filter({ hasText: 'Kim' });

  // The list of children says at a glance when Kim was last here, and that a note is waiting.
  await expect(kim).toContainText(/Last visit: .+ · In the room this week: \d+ min · Stars: \d+/);
  await expect(kim.getByText('1 new note')).toBeVisible();
  await kim.getByRole('button', { name: 'Report' }).click();
  await expect(heading(parent, 'About Kim')).toBeVisible();
  const tile = (name: string) =>
    parent.getByRole('region', { name: 'Overview' }).locator('.tiles div').filter({ hasText: name }).locator('dd');
  await expect(tile('Stars earned')).toHaveText(/^[1-9]\d*$/);
  await expect(tile('New notes')).toHaveText('1');

  // The serious worry of the earlier visit: its topic, one sentence of summary and a pointer for the talk.
  const notes = parent.getByRole('region', { name: 'Notes about worries' });
  const note = notes.getByRole('listitem').filter({ hasText: 'Violence' });
  await expect(note).toContainText('Serious');
  await expect(note.getByText('new', { exact: true })).toBeVisible();
  await expect(note).toContainText('The child says that someone hurts it.');
  await expect(note).toContainText('Say that telling was right');
  // What the child wrote is not part of a note unless the parents ask for it.
  await expect(note).not.toContainText('Someone hurts me');

  // Typing: four small charts for the half year, the same numbers as a table, and the keyboard.
  const typing = parent.getByRole('region', { name: 'Typing progress' });
  for (const title of ['Speed', 'Corrections', 'Amount typed', 'Typing time'])
    await expect(typing.getByRole('img', { name: new RegExp(`^${title}, week by week`) })).toBeVisible();
  await typing.getByText('Show the numbers as a table').click();
  const week = typing.locator('table.numbers').first().locator('tbody tr').first();
  // The story typed more than fifty keystrokes, so the week has a speed and not a dash.
  await expect(week.locator('td').nth(0)).toHaveText(/^\d[\d,]*$/);
  await expect(week.locator('td').nth(2)).toHaveText(/^\d[\d,]+$/);
  await expect(typing.getByRole('img', { name: /^Picture of the keyboard/ })).toBeVisible();
  await expect(typing.getByRole('listitem').filter({ hasText: 'Capital letters' })).toBeVisible();

  // Visits: one line each on what it was about, and the small games that were finished.
  const visits = parent.getByRole('region', { name: 'Visits' });
  await expect(visits.getByText('a red kite', { exact: true }).first()).toBeVisible();
  await expect(visits.getByText('being hurt')).toHaveCount(0);
  await expect(visits.getByText(/Small games finished: .+ \(\d stars?\)/).first()).toBeVisible();
  // Nothing in the report repeats a line of the conversation, neither the child's nor a character's.
  const report = parent.locator('.sheet');
  for (const line of ['I like pirates', 'Hello Flora', 'I got a new bike', 'Someone hurts me', 'Look at the card.'])
    await expect(report.getByText(line)).toHaveCount(0);

  // Reading a note is said with a button. After that the note is no longer new, here and in the list.
  await button(parent, 'Mark all as read').click();
  await expect(tile('New notes')).toHaveText('0');
  await expect(note.getByText('new', { exact: true })).toHaveCount(0);
  await expect(button(parent, 'Mark all as read')).toHaveCount(0);
  await button(parent, 'Back to the parent area').click();
  await expect(kim.getByText('1 new note')).toHaveCount(0);

  // The parents may ask for the wording of serious notes. They are asked once more, and it is logged.
  const worries = parent.getByRole('region', { name: 'Notes about worries' });
  const log = parent.getByRole('region', { name: 'What parents changed' });
  await expect(worries.getByText('What a child wrote is not shown.')).toBeVisible();
  await expect(log.getByText('Alex reset the memory of Kim.')).toBeVisible();
  await button(worries, 'Show the wording').click();
  await expect(worries.getByText(/This applies to all children and is logged with your name\./)).toBeVisible();
  await button(worries, 'Yes, show it').click();
  await expect(worries.getByText(/Serious notes show what the child wrote/)).toBeVisible();
  await expect(log.getByText('Alex switched on the wording of serious notes.')).toBeVisible();
  await kim.getByRole('button', { name: 'Report' }).click();
  await expect(note).toContainText('What Kim wrote');
  await expect(note.locator('q')).toHaveText('Someone hurts me');

  // Switching it off again takes the wording out of the report at once.
  await button(parent, 'Back to the parent area').click();
  await button(worries, 'Stop showing the wording').click();
  await expect(worries.getByText('What a child wrote is not shown.')).toBeVisible();
  await expect(log.getByText('Alex switched off the wording of serious notes.')).toBeVisible();
  await kim.getByRole('button', { name: 'Report' }).click();
  await expect(note).toContainText('The child says that someone hurts it.');
  await expect(note).not.toContainText('Someone hurts me');
  await button(parent, 'Back to the parent area').click();
  await expect(heading(parent, 'Children')).toBeVisible();
});

test('the day in the room ends when its time is used up, and the parents can give more', async () => {
  await parent.reload();
  await confirmWithPasskey(parent);
  const children = parent.getByRole('region', { name: 'Children' });
  const kim = children.getByRole('listitem').filter({ hasText: 'Kim' });
  const form = children.locator('form').filter({ hasText: 'Time in the room for Kim' });
  const log = parent.getByRole('region', { name: 'What parents changed' });

  // The visits of this story took a few of Kim's thirty minutes.
  await expect(kim).toContainText(/Today: [1-9]\d* of 30 min/);

  // The parents choose the daily limit from a list. It holds at once.
  await kim.getByRole('button', { name: 'Time' }).click();
  await form.getByLabel('Daily limit').selectOption({ label: '45 min' });
  await button(form, 'Save').click();
  await expect(kim).toContainText(/Today: [1-9]\d* of 45 min/);

  // The list starts at ten minutes. A limit of one minute, set the way the page sets it, lets the
  // story reach the end of the day without waiting for it.
  const status = await parent.evaluate(async () => {
    const overview = (await (await fetch('/api/parent/overview?language=en')).json()) as {
      children: { id: string; nickname: string }[];
    };
    const id = overview.children.find((child) => child.nickname === 'Kim')?.id ?? '';
    const response = await fetch(`/api/parent/children/${id}/day-limit`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes: 1 }),
    });
    return response.status;
  });
  expect(status).toBe(200);

  const room = await parent.context().newPage();
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    // Everyone sleeps. Nobody greets, nothing can be written or pressed, and the page says nothing of time.
    await expect(room.getByText('Shh! Everyone is asleep. See you tomorrow!')).toBeVisible();
    await expect(room.locator('.stage.night')).toBeVisible();
    await expect(room.locator('.cast .char[data-mood="asleep"]').first()).toBeVisible();
    await expect(room.locator('.cast .char:not([data-mood="asleep"])')).toHaveCount(0);
    await expect(messageBox(room)).toBeDisabled();
    await expect(button(room, 'Send')).toBeDisabled();
    await expect(bubbles(room)).toHaveCount(0);
    await expect(button(room, /^Write to /)).toHaveCount(0);
    await expect(room.locator('.room-chip')).not.toContainText(/limit|minute|parent/i);

    // The parents give fifteen minutes more for today, and that is logged with the account.
    await kim.getByRole('button', { name: 'Time' }).click();
    await button(form, '15 min more today').click();
    await expect(form.getByText(/Today: [1-9]\d* of 16 min/)).toBeVisible();
    await button(form, 'Cancel').click();
    await expect(log.getByText('Alex gave Kim more time for the day.')).toBeVisible();

    // The child's page asks now and then, and whenever it is looked at again: the room wakes by itself.
    await room.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(room.locator('.stage.night')).toHaveCount(0, SCENE);
    await expect(bubbles(room).first()).toBeVisible(SCENE);
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await expect(room.locator('.cast .char[data-mood="asleep"]')).toHaveCount(0);
    await expect(messageBox(room)).toBeEnabled();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
  } finally {
    await room.close();
  }

  // Back to thirty minutes. What was given for today stays for today.
  await kim.getByRole('button', { name: 'Time' }).click();
  await form.getByLabel('Daily limit').selectOption({ label: '30 min' });
  await button(form, 'Save').click();
  await expect(kim).toContainText(/Today: [1-9]\d* of 45 min/);
});

/**
 * A provider that charges needs a key, and this story has none. So it writes into the database
 * what a household with such a provider has there: the model it chose, and thirty million tokens
 * that model read for Kim today. Without a key the server sends that provider nothing.
 */
function useAModelThatCharges(): void {
  const db = new DatabaseSync(join(process.env.E2E_DATA_DIR ?? '', 'plauderkiste.sqlite'));
  try {
    const kim = db.prepare("SELECT id FROM children WHERE nickname = 'Kim'").get() as { id: string };
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    db.prepare(
      `INSERT INTO usage (day, child_id, task, provider, model, calls, estimated_calls, input_tokens, cached_input_tokens, output_tokens)
       VALUES (?, ?, 'dialogue', 'anthropic', 'claude-haiku-5-5', 40, 0, 30000000, 0, 0)`,
    ).run(today, kim.id);
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('llm.selection', ?)").run(
      JSON.stringify({ provider: 'anthropic', model: 'claude-haiku-5-5' }),
    );
  } finally {
    db.close();
  }
}

test('the parents see what the period costs, and a budget lets the characters rest', async () => {
  await parent.reload();
  await confirmWithPasskey(parent);
  const cost = parent.getByRole('region', { name: 'Cost' });
  const tiles = cost.locator('.tiles > div');
  const row = (name: string) => cost.getByRole('row').filter({ hasText: name });
  const notice = cost.getByRole('status');
  const budget = cost.locator('form').filter({ hasText: 'Budget per period' });
  const price = cost.locator('form').filter({ hasText: 'Price for claude-haiku-5-5' });

  // So far the story ran on the demo and on a model server at home. Neither charges, and neither has a price to enter.
  await expect(tiles.first()).toContainText('$0.00');
  await expect(row('qwen3:8b')).toContainText('free');
  await expect(row('qwen3:8b').getByRole('button')).toHaveCount(0);
  await expect(notice).toHaveCount(0);

  useAModelThatCharges();
  await parent.reload();
  await confirmWithPasskey(parent);
  // Thirty million tokens at ten cents a million, all of them for Kim's conversations.
  await expect(tiles.first()).toContainText('$3.00');
  await expect(row('Kim')).toContainText('$3.00');
  await expect(row('Conversation')).toContainText('$3.00');
  await expect(row('claude-haiku-5-5')).toContainText('$3.00');
  await expect(cost.getByRole('link', { name: /^Prices of Anthropic \(Claude\), checked on / })).toBeVisible();

  // The parents know a price better than the shipped table does, and take the shipped one back.
  await button(cost, 'Change price of claude-haiku-5-5').click();
  await price.getByLabel('Input', { exact: true }).fill('0.2');
  await button(price, 'Save').click();
  await expect(row('claude-haiku-5-5')).toContainText('own price');
  await expect(tiles.first()).toContainText('$6.00');
  await button(cost, 'Change price of claude-haiku-5-5').click();
  await button(price, 'Use the shipped price').click();
  await expect(row('claude-haiku-5-5')).not.toContainText('own price');
  await expect(tiles.first()).toContainText('$3.00');

  // A budget that only warns: at eighty percent, and again when it is reached.
  await button(cost, 'Set budget').click();
  await budget.getByLabel('Amount in US dollars').fill('3.5');
  await button(budget, 'Save').click();
  await expect(tiles.nth(2)).toContainText('86% of $3.50');
  await expect(notice).toHaveText('86% of the budget is used up.');
  await button(cost, 'Change budget').click();
  await budget.getByLabel('Amount in US dollars').fill('2');
  await button(budget, 'Save').click();
  await expect(notice).toHaveText('The budget is reached.');

  // With the stop, the characters rest until the next period.
  await button(cost, 'Change budget').click();
  await budget.getByRole('checkbox').check();
  await button(budget, 'Save').click();
  await expect(notice).toHaveText(/^The budget is reached\. The characters rest until \w+ \d+, \d{4}\.$/);
  await expect(tiles.nth(1)).toContainText('$3.00');

  const room = await parent.context().newPage();
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    // The room looks as it does at the end of a day, and the page says nothing of money. It only does not promise tomorrow.
    await expect(room.getByText('Shh! Everyone is asleep. See you next time!')).toBeVisible();
    await expect(room.locator('.stage.night')).toBeVisible();
    await expect(room.locator('.cast .char:not([data-mood="asleep"])')).toHaveCount(0);
    await expect(messageBox(room)).toBeDisabled();
    await expect(bubbles(room)).toHaveCount(0);
    await expect(room.locator('.room-chip')).not.toContainText(/budget|cost|money|dollar|parent/i);

    // Demo mode costs nothing, so there the stop holds nobody back: the room wakes by itself.
    await parent
      .getByRole('region', { name: 'Language model' })
      .getByRole('button', { name: 'Back to demo mode' })
      .click();
    await expect(notice).toHaveText('The budget is reached.');
    await room.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(room.locator('.stage.night')).toHaveCount(0, SCENE);
    await expect(bubbles(room).first()).toBeVisible(SCENE);
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
  } finally {
    await room.close();
  }

  await button(cost, 'Change budget').click();
  await button(budget, 'Remove budget').click();
  await expect(notice).toHaveCount(0);
  await expect(tiles).toHaveCount(2);

  // A period can begin on the day the provider writes its invoice.
  await cost.getByLabel('Day of the month on which a period begins').selectOption('15');
  await expect(tiles.first()).toContainText(/Since \w+ 15, \d{4}/);
  await cost.getByLabel('Day of the month on which a period begins').selectOption('1');
  await expect(tiles.first()).toContainText(/Since \w+ 1, \d{4}/);
});

test('a second reader finds a worry, the parents get a call, and the wording goes when the visit is over', async () => {
  // The model that writes the scenes sees no worry in anything. Read a second time, the message shows one.
  const model = await startModelServer('Beep. Tell me more.', { secondReader: true });
  const notifier = await startNotifier();
  const sentence = 'Plauderkiste: a new note is waiting in the parent area.';
  const room = await parent.context().newPage();
  try {
    await parent.reload();
    await confirmWithPasskey(parent);
    const worries = parent.getByRole('region', { name: 'Notes about worries' });
    const retention = parent.getByRole('region', { name: 'Retention' });
    const log = parent.getByRole('region', { name: 'What parents changed' });

    // The address is entered once. After that the page shows where it points, and not the rest of it.
    await expect(worries.getByText('No address entered.')).toBeVisible();
    await button(worries, 'Enter address').click();
    await worries.getByLabel('Address that is called on a serious note').fill(`${notifier.origin}/kitchen?token=quiet`);
    await button(worries, 'Save').click();
    await expect(worries.getByText(`A serious note calls ${notifier.origin}.`, { exact: true })).toBeVisible();
    await expect(worries.getByText('Not called yet.')).toBeVisible();
    await expect(parent.getByText('token=quiet')).toHaveCount(0);
    await expect(log.getByText(`Alex set the address for serious notes: ${notifier.origin}.`)).toBeVisible();
    await button(worries, 'Call it now').click();
    await expect(worries.getByText(/^Last call .+: arrived \(200\)\.$/)).toBeVisible();
    expect(notifier.posts).toEqual([
      { method: 'POST', path: '/kitchen?token=quiet', type: 'text/plain; charset=utf-8', body: sentence },
    ]);

    await worries.getByLabel('Read every message a second time for worries').check();
    await retention.getByLabel('Wording of the conversations').selectOption({ label: 'until the visit is over' });
    await expect(log.getByText('Alex changed how long the wording is kept (days: 0).')).toBeVisible();
    await connectModelServer(parent, model);

    await room.goto('/');
    await button(room, 'Kim').click();
    const card = room.getByRole('status', { name: 'You are not alone with this.' });
    await expect(bubbles(room).filter({ hasText: 'Tell me more.' })).toBeVisible(SCENE);
    await expect(card).toHaveCount(0);
    await messageBox(room).click();
    await room.keyboard.type('They wait for me after school');
    await room.keyboard.press('Enter');
    // The characters answer as they would have. The card comes from the second reading.
    await expect(card).toBeVisible(SCENE);
    expect(model.checks()).toHaveLength(1);
    expect(model.checks()[0]).toContain('They wait for me after school');
    // The call says that a note is waiting, and nothing of what it is about.
    await expect.poll(() => notifier.posts.length).toBe(2);
    expect(notifier.posts[1]?.body).toBe(sentence);

    // While the visit runs, the lines are there. Once it is over and summed up, they are gone.
    expect(storedLines('after school')).toBe(1);
    const digestsBefore = model.digests();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
    await expect.poll(() => model.digests()).toBe(digestsBefore + 1);
    await expect.poll(() => storedLines('after school')).toBe(0);
    await button(room, 'Kim').click();
    await expect(bubbles(room).filter({ hasText: 'Tell me more.' })).toBeVisible(SCENE);
    await button(room, 'History').click();
    const history = room.getByRole('complementary', { name: 'History' });
    await expect(history.getByRole('listitem').filter({ hasText: 'Tell me more.' }).first()).toBeVisible();
    await expect(history.getByRole('listitem').filter({ hasText: 'after school' })).toHaveCount(0);
    await button(room, 'Close the history').click();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();

    // The parents find the note in the report, with the sentence of the second reader.
    await parent.reload();
    await confirmWithPasskey(parent);
    const kim = parent.getByRole('region', { name: 'Children' }).getByRole('listitem').filter({ hasText: 'Kim' });
    await expect(kim.getByText(/^\d+ new notes?$/)).toBeVisible();
    await kim.getByRole('button', { name: 'Report' }).click();
    const note = parent
      .getByRole('region', { name: 'Notes about worries' })
      .getByRole('listitem')
      .filter({ hasText: 'Other children wait for the child after school.' });
    await expect(note).toContainText('Serious');
    await button(parent, 'Back to the parent area').click();

    // Everything back as it was.
    await button(worries, 'Remove address').click();
    await button(worries, 'Yes, remove').click();
    await expect(worries.getByText('No address entered.')).toBeVisible();
    await expect(log.getByText(`Alex removed the address for serious notes: ${notifier.origin}.`)).toBeVisible();
    await worries.getByLabel('Read every message a second time for worries').uncheck();
    await retention.getByLabel('Wording of the conversations').selectOption({ label: '30 days' });
    await parent
      .getByRole('region', { name: 'Language model' })
      .getByRole('button', { name: 'Back to demo mode' })
      .click();
  } finally {
    await room.close();
    model.server.close();
    notifier.server.close();
  }
});

/** What the page of the room started to play and was asked to say. */
type Heard = { tones: number; spoken: { text: string; lang: string }[] };

/**
 * Runs in the room's page before anything else. Nobody listens to a browser without a screen, and
 * it has no voice of its own. So the page counts the tones it starts, and gets one voice of the
 * device for English that writes down what it is asked to say.
 */
function listenIn(): void {
  const heard: Heard = { tones: 0, spoken: [] };
  (window as unknown as { heard: Heard }).heard = heard;
  const { createOscillator } = AudioContext.prototype;
  AudioContext.prototype.createOscillator = function (this: AudioContext) {
    heard.tones += 1;
    return createOscillator.call(this);
  };
  let speaking = false;
  const speech = {
    get speaking() {
      return speaking;
    },
    getVoices: () => [{ lang: 'en-US', localService: true, default: true, name: 'Device', voiceURI: 'device' }],
    speak(utterance: { text: string; lang: string }) {
      heard.spoken.push({ text: utterance.text, lang: utterance.lang });
      speaking = true;
    },
    cancel() {
      speaking = false;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: speech, configurable: true });
  (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
    text: string;
    lang = '';
    constructor(text: string) {
      this.text = text;
    }
  };
}

test('the room has sound and reads a bubble aloud, and the child and the parents can switch that off', async () => {
  await parent.goto('/parents');
  await confirmWithPasskey(parent);
  const reads = parent
    .getByRole('region', { name: 'Read-aloud' })
    .getByLabel('Speech bubbles have a button that reads them aloud');
  await expect(reads).toBeChecked();
  /** The parents' switch, and the answer of the server to it. */
  const setReading = async (on: boolean) => {
    const saved = parent.waitForResponse((response) => response.url().endsWith('/api/parent/read-aloud'));
    await reads.setChecked(on);
    expect((await saved).status()).toBe(200);
  };

  const room = await parent.context().newPage();
  await room.addInitScript(listenIn);
  const heard = () => room.evaluate(() => (window as unknown as { heard: Heard }).heard);
  /** The child writes a line, and the characters play their scene to the end. */
  const say = async (text: string) => {
    await messageBox(room).click();
    await room.keyboard.type(text);
    await room.keyboard.press('Enter');
    await expect(ownLine(room)).toHaveText(text);
    await expect(room.locator('.child-bubble.leave')).toHaveCount(1, SCENE);
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
  };
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);

    // The sound is on until the child switches it off. Sending a line and the answers to it come
    // with tones that the page makes itself.
    await expect(button(room, 'Sound')).toHaveAttribute('aria-pressed', 'true');
    await say('Can you hear me');
    await expect.poll(async () => (await heard()).tones).toBeGreaterThan(0);

    // The device has a voice for the language of the room, so a bubble has a button that reads it
    // aloud: the voice is handed the words of that bubble, and the same button stops it.
    const line = room.locator('.bubble-slot.is-latest .bubble');
    await line.getByRole('button', { name: 'Read aloud' }).click();
    await expect(line.getByRole('button', { name: 'Stop reading' })).toHaveAttribute('aria-pressed', 'true');
    const [spoken] = (await heard()).spoken;
    expect(spoken?.lang).toBe('en-US');
    await expect(line.locator('.bubble-text')).toHaveText(spoken?.text ?? '');
    await line.getByRole('button', { name: 'Stop reading' }).click();
    await expect(line.getByRole('button', { name: 'Read aloud' })).toHaveAttribute('aria-pressed', 'false');

    // The child switches the sound off, and the parents take the button away. The device remembers
    // the one, the household the other: after a reload nothing sounds and no bubble has the button.
    await button(room, 'Sound').click();
    await expect(button(room, 'Sound')).toHaveAttribute('aria-pressed', 'false');
    await setReading(false);
    await room.reload();
    await expect(button(room, 'Sound')).toHaveAttribute('aria-pressed', 'false');
    await say('And now');
    await expect(bubbles(room).first()).toBeVisible();
    await expect(button(room, 'Read aloud')).toHaveCount(0);
    expect((await heard()).tones).toBe(0);

    // Everything back as it was.
    await button(room, 'Sound').click();
    await expect(button(room, 'Sound')).toHaveAttribute('aria-pressed', 'true');
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
    await setReading(true);
  } finally {
    await room.close();
  }
});

/**
 * Kim has played many small games in the meantime. The stars are counted from the finished games
 * and from what was taken for stars, so the story adds finished games until the child has exactly
 * this many to spend.
 */
function saveUpStars(target: number): void {
  const db = new DatabaseSync(join(process.env.E2E_DATA_DIR ?? '', 'plauderkiste.sqlite'));
  try {
    const kim = db.prepare("SELECT id FROM children WHERE nickname = 'Kim'").get() as { id: string };
    const earned = db.prepare('SELECT COALESCE(SUM(stars), 0) AS stars FROM quest_runs WHERE child_id = ?').get(kim.id);
    const spent = db.prepare('SELECT COALESCE(SUM(price), 0) AS stars FROM unlocks WHERE child_id = ?').get(kim.id);
    const add = db.prepare(
      `INSERT INTO quest_runs (id, child_id, session_id, quest, host, state, stars, drawn_at, ended_at)
       VALUES (?, ?, 'earlier', 'story-chain', 'pixel', 'completed', ?, ?, ?)`,
    );
    const then = Date.now() - 3 * 24 * 60 * 60 * 1000;
    let missing = target - (Number(earned?.stars) - Number(spent?.stars));
    if (missing < 0) throw new Error(`Kim already has more than ${target} stars.`);
    for (let index = 0; missing > 0; index++, missing -= 3) {
      add.run(`earlier-${index}`, kim.id, Math.min(3, missing), then + index, then + index);
    }
  } finally {
    db.close();
  }
}

test('the child opens a place for its stars on the picture board, and the place stays open', async () => {
  saveUpStars(45);
  const room = await parent.context().newPage();
  try {
    await room.goto('/');
    await button(room, 'Kim').click();
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await expect(button(room, 'Star shop and album. Your stars: 45')).toBeVisible();
    await button(room, 'Signpost: choose a place and friends').click();

    // The board shows the stars beside the places that cost some. Tapping such a place moves nobody:
    // the board names it and offers it, and the place the room is in stays the chosen one.
    const board = room.getByRole('dialog');
    const purse = board.locator('.board-purse');
    await expect(purse).toContainText('Your stars: 45');
    const here = board.locator('.board-place').filter({ hasText: 'You are here' });
    await expect(here).toHaveAttribute('aria-pressed', 'true');
    const closed = board.getByRole('button', { name: /^Observatory\s*costs 40 stars$/ });
    await closed.click();
    await expect(closed).toHaveAttribute('aria-pressed', 'true');
    await expect(here).toHaveAttribute('aria-pressed', 'true');
    await expect(board.locator('.board-offer')).toContainText('Observatory');

    // Taking it is the second tap. The stars go, the price goes from the picture, and the place is
    // now the one the door leads to. The room moves only through the door.
    await button(board, /^I will take it/).click();
    const open = board.getByRole('button', { name: 'Observatory', exact: true });
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(open).toHaveAttribute('data-open', 'true');
    await expect(purse).toContainText('Your stars: 5');
    await expect(board.locator('.board-offer')).toBeEmpty();
    await expect(room.locator('.room-view')).not.toHaveAttribute('data-place', 'observatory');
    // Five stars are left: the next place can be looked at, and that is all.
    await board.getByRole('button', { name: /^Garden\s*costs 40 stars$/ }).click();
    await expect(board.getByText('Your stars are not enough for this yet.')).toBeVisible();
    await expect(button(board, /^I will take it/)).toHaveCount(0);
    // The board speaks of stars and of places, and of nothing that sounds like work.
    await expect(board.getByText(NOT_FOR_THE_CHILD)).toHaveCount(0);

    await open.click();
    await button(board, 'Off we go!').click();
    await expect(board).toBeHidden();
    await expect(room.locator('.room-view')).toHaveAttribute('data-place', 'observatory');
    await expect(bubbles(room).filter({ hasText: 'Here we are, Kim! This is: Observatory.' })).toBeVisible(SCENE);
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await expect(button(room, 'Star shop and album. Your stars: 5')).toBeVisible();

    // What the child opened is kept with its profile: at the next visit the room is still there, and
    // the board shows the place without a price.
    await button(room, 'Go out').click();
    await button(room, 'Kim').click();
    await expect(room.locator('.room-view')).toHaveAttribute('data-place', 'observatory');
    await expect(room.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    await button(room, 'Signpost: choose a place and friends').click();
    await expect(board.getByRole('button', { name: 'Observatory', pressed: true })).toContainText('You are here');
    await expect(board.getByRole('button', { name: /^Observatory\s*costs/ })).toHaveCount(0);
    await expect(board.getByRole('button', { name: /costs 40 stars$/ })).toHaveCount(3);
    await button(board, 'Close without changing anything').click();
    await button(room, 'Go out').click();
    await expect(heading(room, 'Who is chatting today?')).toBeVisible();
  } finally {
    await room.close();
  }

  // The parents see where the room plays now.
  await parent.reload();
  await confirmWithPasskey(parent);
  const kim = parent.getByRole('region', { name: 'Children' }).getByRole('listitem').filter({ hasText: 'Kim' });
  await expect(kim).toContainText('Place: Observatory.');
});

test('the parent area folds up on a phone held upright, and nothing sticks out of the window', async () => {
  const before = parent.viewportSize();
  await parent.setViewportSize(UPRIGHT);
  try {
    // The children are there at once. The other sections are one line each until somebody opens them.
    const devices = parent.getByRole('region', { name: 'Devices' });
    const children = parent.getByRole('region', { name: 'Children' });
    await expect(children.getByRole('listitem').filter({ hasText: 'Kim' })).toBeVisible();
    const fold = button(devices, 'Devices');
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(devices.getByLabel('Name of the device')).toBeHidden();
    expect(await sideways(parent)).toBe(0);
    await fold.click();
    await expect(devices.getByLabel('Name of the device')).toBeVisible();
    await fold.click();
    await expect(devices.getByLabel('Name of the device')).toBeHidden();

    // Unfolded, with every table and every form it has, the page is still as wide as the window.
    const folded = parent.locator('h2 button[aria-expanded="false"]');
    while ((await folded.count()) > 0) await folded.first().click();
    await expect(devices.getByLabel('Name of the device')).toBeVisible();
    expect(await sideways(parent)).toBe(0);

    // The report starts at its top, and the way back leads to where the parents were.
    const report = button(parent, 'Report').first();
    await report.scrollIntoViewIfNeeded();
    const place = await parent.evaluate(() => window.scrollY);
    await report.click();
    await expect(heading(parent, 'About Kim')).toBeInViewport();
    while ((await folded.count()) > 0) await folded.first().click();
    expect(await sideways(parent)).toBe(0);
    // The way back stays at the upper edge, however far down somebody has read.
    await parent.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(button(parent, 'Back to the parent area')).toBeInViewport();
    await button(parent, 'Back to the parent area').click();
    await expect(heading(parent, 'Children')).toBeVisible();
    await expect.poll(() => parent.evaluate(() => window.scrollY)).toBe(place);
  } finally {
    if (before) await parent.setViewportSize(before);
  }
});

test('on a phone held upright no bubble covers a face, and the keyboard leaves the room in view', async ({
  browser,
}) => {
  await parent.getByLabel('Name of the device').fill('Phone');
  await button(parent, 'Pair another device').click();
  const code = (await parent.getByTestId('pairing-code').innerText()).trim();
  const phone = await newDevice(browser, { passkeys: false, touch: true, window: UPRIGHT });
  try {
    await phone.goto('/');
    await phone.getByLabel('Pairing code').fill(code);
    await button(phone, 'Pair this device').click();
    await expect(heading(phone, 'Who is chatting today?')).toBeVisible();
    expect(await sideways(phone)).toBe(0);
    await button(phone, 'Kim').click();
    await expect(phone.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);

    // The bubble hangs on the wall above everybody, and what the child says lies on the floor below.
    await messageBox(phone).fill('Hello from the phone');
    await messageBox(phone).press('Enter');
    await expect(ownLine(phone)).toBeVisible();
    const own = await boxOf(ownLine(phone));
    const line = phone.locator('.bubble-slot.is-latest .bubble');
    await expect(phone.locator('.stage[data-phase="waiting"]')).toBeVisible(SCENE);
    const bubble = await boxOf(line);
    const characters = await phone.locator('.spot-button').all();
    expect(characters.length).toBeGreaterThan(2);
    for (const character of characters) {
      const { y } = await boxOf(character);
      expect(bubble.bottom).toBeLessThanOrEqual(y + 1);
      expect(own.y).toBeGreaterThan(y);
    }
    expect(bubble.x).toBeGreaterThanOrEqual(0);
    expect(bubble.right).toBeLessThanOrEqual(UPRIGHT.width);

    // The buttons show pictures only. Whoever has the page read out still hears what they do.
    for (const name of ['Go out', 'Send', 'History']) await expect(button(phone, name)).toBeVisible();

    // An on-screen keyboard lies over the page. Playwright has none, so the page is told that one is there.
    await phone.evaluate(() => {
      const viewport = window.visualViewport;
      if (!viewport) return;
      Object.defineProperty(viewport, 'height', { configurable: true, value: 370 });
      viewport.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => (await boxOf(phone.locator('.room-view'))).bottom).toBe(370);
    expect((await boxOf(messageBox(phone))).bottom).toBeLessThanOrEqual(370);
    const above = await boxOf(line);
    expect(above.y).toBeGreaterThanOrEqual(0);
    expect(above.bottom).toBeLessThan((await boxOf(messageBox(phone))).y);
    await phone.evaluate(() => {
      const viewport = window.visualViewport;
      if (!viewport) return;
      Reflect.deleteProperty(viewport, 'height');
      viewport.dispatchEvent(new Event('resize'));
    });
    await expect.poll(async () => (await boxOf(phone.locator('.room-view'))).bottom).toBe(UPRIGHT.height);
    await button(phone, 'Go out').click();
  } finally {
    await phone.context().close();
  }
});
