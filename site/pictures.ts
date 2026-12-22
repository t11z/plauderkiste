/**
 * Takes the pictures of the user guide and of the README: from the built product, and for the places
 * and the banner from the built guide. The instance is thrown away afterwards. Two made-up children
 * and half a year of one of them are written into its database, and a stand-in for the language model
 * says what the pictures need.
 *
 * usage: npm run pictures, and npm run build:site afterwards
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Locator, type Page, type PageScreenshotOptions } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pictures = join(root, 'docs/pictures');
const PORT = 18590;
const ORIGIN = `http://localhost:${PORT}`;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/* ------------------------------------------------------------- the language model */

type Bubble = { speaker: string; text: string; to: string };
type Assessment = { level: string; topic: string | null; homeRelated: boolean; paraphrase: string | null };
const CALM: Assessment = { level: 'none', topic: null, homeRelated: false, paraphrase: null };

/** What the characters say next. */
let scene: { bubbles: Bubble[]; reactions: { by: string; emoji: string }[]; assessment: Assessment };
function nextScene(lines: [speaker: string, text: string, to?: string][], assessment = CALM): void {
  scene = {
    bubbles: lines.map(([speaker, text, to = 'child']) => ({ speaker, text, to })),
    reactions: [],
    assessment,
  };
}
nextScene([['bolle', 'Hello Kim! The kettle is on, and the rug is all yours.']]);

const listen = (server: Server, port = 0) =>
  new Promise<number>((done) => {
    server.listen(port, '127.0.0.1', () => done((server.address() as AddressInfo).port));
  });

/** Speaks as much of the interface of Ollama as the product uses. */
const model = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    const digest = { episode: [], facts: [], openThreads: [], relationNotes: [], parentTopics: [], topics: [] };
    const answer = Buffer.concat(chunks).includes('You keep the memory of')
      ? digest
      : { ...scene, quest: { state: 'none', contributionCounts: false } };
    const message = { role: 'assistant', content: JSON.stringify(answer) };
    const body = {
      id: 'chatcmpl-1',
      object: 'chat.completion',
      created: 1_767_600_000,
      model: 'qwen3:8b',
      choices: [{ index: 0, message, finish_reason: 'stop' }],
      usage: { prompt_tokens: 900, completion_tokens: 40, total_tokens: 940 },
    };
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
});

/* ------------------------------------------------------------ half a year of Kim */

const two = (value: number) => String(value).padStart(2, '0');
const dayOf = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
/** The Monday of the week a moment lies in, as the server names it. */
const weekOf = (at: number) => dayOf(at - ((new Date(at).getDay() + 6) % 7) * DAY);

/** The same numbers on every run. */
let seed = 7;
const random = () => {
  seed = (seed * 16_807) % 2_147_483_647;
  return seed / 2_147_483_647;
};

/** How often the letters come up in English, and how long this child looks for each, 1 being the average. */
const LETTERS: [code: string, char: string, count: number, pace: number][] = [
  ...[...'etaoinshrdlucmfwygpbvkxqjz'].map((char, place): [string, string, number, number] => [
    `Key${char.toUpperCase()}`,
    char,
    [127, 91, 82, 75, 70, 67, 63, 61, 60, 43, 40, 28, 28, 24, 22, 24, 20, 20, 19, 15, 10, 8, 2, 1, 2, 1][place] ?? 1,
    { q: 2.4, z: 2.2, x: 2.1, p: 1.6, b: 1.45, v: 1.5, y: 1.35, w: 1.2, c: 1.15, m: 1.1, o: 1.05, i: 0.95 }[char] ??
      0.85,
  ]),
  ['Comma', ',', 12, 1.4],
  ['Period', '.', 22, 1.1],
  ['Quote', "'", 6, 1.9],
  ['Space', ' ', 160, 0.6],
  ['Digit1', '1', 6, 1.6],
  ['Digit2', '2', 5, 1.7],
  ['Digit3', '3', 2, 1.9],
];

function halfAYear(db: DatabaseSync, kim: string, robin: string): void {
  const now = Date.now();
  const week = db.prepare(
    'INSERT INTO typing_weeks (child_id, week, strokes, deleted, active_ms, messages, soft, target_chars, target_errors) VALUES (?, ?, ?, ?, ?, ?, 0, 24, 2)',
  );
  for (let back = 22; back >= 0; back--) {
    // three weeks of holiday
    if (back >= 9 && back <= 11) continue;
    const progress = (22 - back) / 22;
    const strokes = Math.round(180 + 620 * progress + 160 * (random() - 0.5));
    const speed = 13 + 24 * progress + 4 * (random() - 0.5);
    const deleted = Math.round(strokes * (0.24 - 0.14 * progress + 0.04 * (random() - 0.5)));
    const active = Math.round((strokes / speed) * MINUTE);
    week.run(kim, weekOf(now - back * 7 * DAY), strokes, deleted, active, Math.round(strokes / 22));
  }
  const key = db.prepare(
    'INSERT INTO key_stats (child_id, week, code, char, count, ms, timed, undone) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
  );
  for (const [code, char, count, pace] of LETTERS) {
    key.run(kim, weekOf(now - 7 * DAY), code, char, count, Math.round(count * pace * 520), count);
  }
  const milestone = db.prepare(
    'INSERT INTO typing_milestones (child_id, kind, messages, reached_at) VALUES (?, ?, 3, ?)',
  );
  milestone.run(kim, 'capitals', now - 120 * DAY);
  milestone.run(kim, 'punctuation', now - 64 * DAY);

  const visit = db.prepare(
    "INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason, digested_at, parent_line, backdrop, cast_ids) VALUES (?, ?, ?, ?, 'left', ?, ?, 'box-room', '[]')",
  );
  const game = db.prepare(
    "INSERT INTO quest_runs (id, child_id, session_id, quest, host, state, stars, drawn_at, ended_at) VALUES (?, ?, ?, ?, 'bolle', 'completed', ?, ?, ?)",
  );
  const visits: [daysAgo: number, minutes: number, line: string | null, games: [quest: string, stars: number][]][] = [
    [1.1, 22, 'It was about a dog and an invented cloud cake.', [['naming', 2]]],
    [2.3, 17, 'It was about football and the weekend.', [['magic-spell', 3]]],
    [3.2, 2, null, []],
    [5.2, 26, 'It was about a class trip and a made-up dragon.', [['letter-hunt', 2]]],
    [7.1, 19, 'It was about a fight with a friend and about baking.', [['what-if', 1]]],
  ];
  visits.forEach(([daysAgo, minutes, line, games], index) => {
    const start = now - daysAgo * DAY;
    visit.run(`visit-${index}`, kim, start, start + minutes * MINUTE, now, line);
    for (const [quest, stars] of games)
      game.run(`${quest}-${index}`, kim, `visit-${index}`, quest, stars, start, start);
  });
  // The stars of the months before, so that there is something to spend.
  for (let index = 0; index < 20; index++) {
    game.run(`earlier-${index}`, kim, 'earlier', 'chain-story', 3, now - 60 * DAY, now - 60 * DAY);
  }

  const flag = db.prepare(
    'INSERT INTO flags (id, child_id, at, level, topic, home_related, paraphrase, message_id, seen_at) VALUES (?, ?, ?, ?, ?, 0, ?, NULL, ?)',
  );
  const hit = 'The child says that older children at school hit it during the break.';
  flag.run('flag-1', kim, now - 7.1 * DAY, 'mild', 'friends', null, now - 6 * DAY);
  flag.run('flag-2', kim, now - 1.1 * DAY, 'serious', 'bullying', hit, null);

  // Forty steps of a conversation with a small model come to about two US cents.
  const usage = db.prepare(
    `INSERT INTO usage (day, child_id, task, provider, model, calls, estimated_calls, input_tokens, cached_input_tokens, output_tokens)
     VALUES (?, ?, ?, 'anthropic', 'claude-haiku-5-5', ?, 0, ?, ?, ?)`,
  );
  for (let back = 0; back < 28; back++) {
    if (back % 4 === 3) continue;
    for (const [child, share] of [
      [kim, 1],
      [robin, 0.6],
    ] as const) {
      if (child === robin && back % 2 === 1) continue;
      const calls = Math.round(share * (34 + 12 * random()));
      usage.run(dayOf(now - back * DAY), child, 'dialogue', calls, calls * 4500, calls * 1200, calls * 190);
      usage.run(dayOf(now - back * DAY), child, 'summary', 1, 9000, 0, 600);
    }
  }
}

/* ----------------------------------------------------------------- the camera */

const sizes: Record<string, [width: number, height: number]> = {};
let browser: Browser;
let darkroom: Page;

/** Keeps a picture as WebP or JPEG. The browser converts it, which spares the project an image library. */
async function keep(
  name: string,
  png: Buffer,
  width: number,
  type: 'webp' | 'jpeg' = 'webp',
  /** How much of the height is kept, from the top. */
  share = 1,
): Promise<void> {
  const made = await darkroom.evaluate(
    async ([source, limit, format, part]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const scale = Math.min(1, limit / image.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale * part);
      const pen = canvas.getContext('2d');
      if (!pen) throw new Error('no canvas');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, canvas.width, image.naturalHeight * scale);
      return { url: canvas.toDataURL(`image/${format}`, 0.86), width: canvas.width, height: canvas.height };
    },
    [png.toString('base64'), width, type, share] as const,
  );
  const file = `${name}.${type === 'jpeg' ? 'jpg' : type}`;
  const bytes = Buffer.from(made.url.slice(made.url.indexOf(',') + 1), 'base64');
  await mkdir(dirname(join(pictures, file)), { recursive: true });
  await writeFile(join(pictures, file), bytes);
  if (type === 'webp') sizes[name] = [made.width, made.height];
  console.log(`${file}  ${made.width}×${made.height}  ${Math.round(bytes.length / 1024)} kB`);
}

/** A part of a page gets the margin it has there. */
const PART = `section, .trends, .keyboard { padding: 28px !important; border: 0 !important; background: #ffffff }
  section > h2 { margin-top: 0 !important }`;
/** The guide frames its pictures, so the frame of a dialog stays out of them. */
const CARD = '.board-card, .shop-card { border: 0; border-radius: 0 }';

/** A picture in twice the size it is shown in. */
const take = async (
  name: string,
  what: Page | Locator,
  { share, ...options }: PageScreenshotOptions & { share?: number } = {},
) => keep(name, await what.screenshot(options), 1600, 'webp', share);

const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
const section = (page: Page, title: string) => page.locator(`section[aria-labelledby="${title}"]`);
const pause = (page: Page, ms: number) => page.waitForTimeout(ms);

/* ---------------------------------------------------------------- the product */

async function start(dataDir: string, modelPort: number): Promise<{ server: ChildProcess; code: string }> {
  const server = spawn(process.execPath, ['apps/server/dist/main.js'], {
    cwd: root,
    env: {
      ...process.env,
      PUBLIC_URL: ORIGIN,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      OLLAMA_BASE_URL: `http://127.0.0.1:${modelPort}`,
      NODE_OPTIONS: '--disable-warning=ExperimentalWarning',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const code = await new Promise<string>((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error(`No setup code:\n${log}`)), 15_000);
    server.stdout?.on('data', (chunk) => {
      log += chunk;
      const match = /Setup code:\s+([0-9A-Z-]+)/.exec(log);
      if (!match?.[1]) return;
      clearTimeout(timer);
      resolve(match[1]);
    });
  });
  return { server, code };
}

async function photographProduct(dataDir: string, code: string): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: 'en-GB',
    // The product allows no styles but its own, and the camera brings a few.
    bypassCSP: true,
  });
  const page = await context.newPage();
  const passkeys = await context.newCDPSession(page);
  await passkeys.send('WebAuthn.enable');
  await passkeys.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const database = <T>(work: (db: DatabaseSync) => T): T => {
    const db = new DatabaseSync(join(dataDir, 'plauderkiste.sqlite'));
    db.exec('PRAGMA busy_timeout = 5000');
    try {
      return work(db);
    } finally {
      db.close();
    }
  };
  const choose = (provider: string, name: string) =>
    database((db) =>
      db
        .prepare(
          "INSERT INTO settings (key, value) VALUES ('llm.selection', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        )
        .run(JSON.stringify({ provider, model: name })),
    );

  await page.goto(ORIGIN);
  await page.getByLabel('Setup code').fill(code);
  await page.getByLabel('Your name').fill('Alex');
  await button(page, 'Create passkey').click();
  for (const name of ['Kim', 'Robin']) {
    await button(page, 'Add a child').click();
    await page.getByLabel('Nickname').fill(name);
    await page.getByLabel('Language in the room').selectOption('en');
    if (name === 'Kim') {
      const form = page.locator('form').filter({ has: page.getByLabel('Nickname') });
      await page.getByLabel('Nickname').blur();
      await take('child-form', form);
    } else {
      await page.locator('form input[type="radio"][name="avatar"]').nth(3).check({ force: true });
    }
    await button(page, 'Save').click();
    await page.getByText(name, { exact: true }).first().waitFor();
  }
  await section(page, 'helpline-title').getByLabel('Country').selectOption({ label: 'United Kingdom' });
  await button(page, 'Pair this device').click();
  await page.getByText('This device is paired.').waitFor();
  const [kim, robin] = database((db) =>
    db
      .prepare('SELECT id FROM children ORDER BY created_at')
      .all()
      .map((row) => String(row.id)),
  );
  if (!kim || !robin) throw new Error('The children are missing.');
  database((db) => {
    halfAYear(db, kim, robin);
    db.prepare("INSERT INTO settings (key, value) VALUES ('cost.budget', ?)").run(
      JSON.stringify({ amount: 2, stop: true }),
    );
  });
  choose('anthropic', 'claude-haiku-5-5');

  await page.reload();
  await button(page, 'Continue with passkey').click();
  await take('cost', section(page, 'cost-title'), { share: 0.71, style: PART });
  await button(page, 'Report').first().click();
  await page.locator('.trends svg').first().waitFor();
  await take('visits', section(page, 'report-visits'), { style: PART });
  await take('notes', section(page, 'report-notes'), { style: PART });
  await take('typing', page.locator('.trends'), { style: PART });
  await take('keyboard', page.locator('.keyboard'), { style: PART });

  /* The room, with the stand-in for the model. */
  choose('ollama', 'qwen3:8b');
  const room = await context.newPage();
  await room.goto(ORIGIN);
  await button(room, 'Kim').waitFor();
  await take('profiles', room, { clip: { x: 240, y: 20, width: 800, height: 450 } });

  const light = (tod: 'day' | 'night') =>
    room.evaluate((name) => {
      const view = document.querySelector('.room-view');
      view?.setAttribute('data-tod', name);
      view?.toggleAttribute('data-dusk', name === 'night');
    }, tod);
  const waiting = () => room.locator('.stage[data-phase="waiting"]').waitFor({ timeout: 60_000 });
  const say = async (text: string) => {
    await room.locator('#room-say').fill(text);
    await room.locator('#room-say').press('Enter');
  };
  /** Waits until the bubble with this end of a line is written out. */
  const written = async (end: string) => {
    await room.locator('.bubble').filter({ hasText: end }).waitFor({ timeout: 60_000 });
    await room.waitForFunction(() =>
      [...document.querySelectorAll('.bubble')].every((bubble) =>
        bubble
          .getAnimations({ subtree: true })
          .every(({ playState, effect }) => playState === 'finished' || effect?.getTiming().iterations === Infinity),
      ),
    );
  };
  const enter = async () => {
    await button(room, 'Kim').click();
    await waiting();
    await light('day');
  };

  await enter();
  await button(room, 'Go out').click();
  await enter();
  await button(room, /^Signpost/).click();
  await room.getByRole('tab').nth(1).click();
  await pause(room, 400);
  await take('board-friends', room.locator('.board-card'), { style: CARD });
  await button(room, 'Close without changing anything').click();
  await room.locator('dialog.board').waitFor({ state: 'detached' });

  await room.locator('.me-door').click();
  const shop = room.locator('dialog.shop');
  const buy = async (shelf: string, thing: string) => {
    await button(shop, shelf).click();
    await shop.locator(`.shop-thing[data-thing="${thing}"]`).click();
    await button(shop, /^I will take it/).click();
    await shop.locator(`.shop-thing[data-thing="${thing}"][data-owned="true"]`).waitFor();
  };
  await buy('For the room', 'paper-lantern');
  await shop.locator('.shop-thing[data-thing="kite"]').click();
  await pause(room, 400);
  await take('shop', shop.locator('.shop-card'), { style: CARD });
  await button(shop, 'Your album').click();
  const stickers = await shop
    .locator('.shop-thing[data-thing]')
    .evaluateAll((things) => things.map((thing) => thing.getAttribute('data-thing') ?? ''));
  for (const sticker of [stickers[0], stickers[2], stickers[5]]) if (sticker) await buy('Your album', sticker);
  await pause(room, 400);
  await take('album', shop.locator('.shop-card'), { style: CARD });
  nextScene([['pixel', 'Beep! The lantern hangs. I measured: exactly over the middle.']]);
  await button(shop, 'Close the star shop').click();
  await written('over the middle.');
  await waiting();

  nextScene([
    ['flora', 'Crumbs on the rug and no homework. Aha! What is your dog called, Kim?'],
    ['bolle', 'Oh dear! I hope it was at least tasty homework.', 'flora'],
  ]);
  await say('My dog ate my homework!');
  await written('tasty homework.');
  await light('day');
  await take('room', room);
  await waiting();

  nextScene([['mimi', 'I am so glad you told us, Kim. Please tell a grown-up you trust. Look at the card.']], {
    level: 'serious',
    topic: 'bullying',
    homeRelated: false,
    paraphrase: null,
  });
  await say('The big ones hit me at break');
  await written('Look at the card.');
  await light('day');
  await take('help-card', room);
  await waiting();
  await button(room, 'Go out').click();

  // The time of the day is used up.
  database((db) =>
    db
      .prepare(
        "INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason, digested_at) VALUES ('today', ?, ?, ?, 'left', ?)",
      )
      .run(kim, Date.now() - 45 * MINUTE, Date.now() - 5 * MINUTE, Date.now()),
  );
  await button(room, 'Kim').click();
  await room.locator('.stage.night').waitFor({ timeout: 60_000 });
  await light('night');
  await pause(room, 3000);
  await take('night', room);
  await context.close();
}

/* ------------------------------------------------------------------ the guide */

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The place each chapter plays in. */
const PLACES = {
  'setting-up': 'workshop',
  'a-visit': 'box-room',
  'characters-and-places': 'tree-house',
  'small-games-and-stars': 'garden',
  'the-report': 'observatory',
  worries: 'reading-corner',
  'time-and-cost': 'bakery',
  'memory-and-privacy': 'cutter',
};

const NOON = new Date(2026, 5, 21, 12);

async function photographGuide(): Promise<void> {
  // Pictures that are still missing make the build complain. The pages are there all the same.
  spawnSync(process.execPath, ['site/build.ts'], { cwd: root, stdio: 'ignore' });
  const www = join(root, 'site/dist/www');
  const files = createServer(async (request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname.replace('/plauderkiste/', '/');
    const file = path.endsWith('/') ? `${path}index.html` : path;
    try {
      const body = await readFile(join(www, file));
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  const guide = `http://localhost:${await listen(files)}/plauderkiste/`;
  const context = await browser.newContext({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.clock.setFixedTime(NOON);
  const dress = (css: string) => page.addStyleTag({ content: `.bubble-slot, .ask { display: none } ${css}` });

  for (const [chapter, place] of Object.entries(PLACES)) {
    await page.goto(`${guide}${chapter}/`, { waitUntil: 'networkidle' });
    await dress('.guide .stage-frame { width: 800px; height: 450px; border: 0; border-radius: 0; box-shadow: none }');
    await pause(page, 800);
    await take(`places/${place}`, page.locator('.stage-frame'));
  }

  // Everybody in one picture, ten in a row.
  const large = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  const poster = await large.newPage();
  await poster.clock.setFixedTime(NOON);
  await poster.goto(`${guide}characters-and-places/`, { waitUntil: 'networkidle' });
  await poster.evaluate(() => {
    const everybody = document.createElement('div');
    everybody.id = 'everybody';
    for (const person of document.querySelectorAll('.people li')) {
      const name = document.createElement('figcaption');
      name.textContent = person.querySelector('h3')?.textContent ?? '';
      const figure = document.createElement('figure');
      figure.append(person.querySelector('.face') ?? '', name);
      everybody.append(figure);
    }
    // The faces are copies of the drawings on the stage, so the page itself has to stay.
    document.body.prepend(everybody);
  });
  await poster.addStyleTag({
    content: `
      html, body, .guide.room-view { background: transparent }
      .guide { position: absolute; top: 2000px }
      #everybody { width: 1000px; padding: 26px 24px 22px; box-sizing: border-box; display: grid; gap: 20px 12px;
        grid-template-columns: repeat(10, 1fr); background: #fff8ec; border: 4px solid var(--ink); border-radius: 28px }
      #everybody figure { margin: 0; text-align: center; font: 700 15px/1.2 var(--font-display) }
      #everybody .face { margin-bottom: 7px; background: #e6e9fb }`,
  });
  await pause(poster, 500);
  await keep('everybody', await poster.locator('#everybody').screenshot({ omitBackground: true }), 2000);

  // The first page with another word on the sign: at the top of the README, and where a link is shared.
  await poster.goto(guide, { waitUntil: 'networkidle' });
  const banner = poster.locator('.stage-frame');
  await poster.locator('.sign-what').evaluate((sign) => {
    sign.textContent = 'A room to write with';
  });
  const frame = '.bubble-slot, .ask { display: none } .guide.is-home .stage-frame { width: 1280px; height: 720px';
  await poster.addStyleTag({ content: `${frame} }` });
  await pause(poster, 800);
  await keep('preview', await banner.screenshot(), 1280, 'jpeg');
  await poster.addStyleTag({
    content: `html, body, .guide.room-view { background: transparent } ${frame}; border: 5px solid var(--ink); border-radius: 36px }`,
  });
  await pause(poster, 400);
  await keep('banner', await banner.screenshot({ omitBackground: true }), 1800);
  await context.close();
  await large.close();
  files.close();
}

/* ------------------------------------------------------------------------------ */

const dataDir = await mkdtemp(join(tmpdir(), 'plauderkiste-pictures-'));
const only = process.argv[2];
browser = await chromium.launch();
darkroom = await browser.newPage();
let product: ChildProcess | undefined;
try {
  Object.assign(sizes, JSON.parse(await readFile(join(pictures, 'sizes.json'), 'utf8').catch(() => '{}')));
  if (only !== 'guide') {
    const { server, code } = await start(dataDir, await listen(model));
    product = server;
    await photographProduct(dataDir, code);
  }
  if (only !== 'product') await photographGuide();
  const lines = Object.entries(sizes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, [width, height]]) => `  "${name}": [${width}, ${height}]`);
  await writeFile(join(pictures, 'sizes.json'), `{\n${lines.join(',\n')}\n}\n`);
} finally {
  await browser.close();
  model.close();
  product?.kill();
  await rm(dataDir, { recursive: true, force: true });
}
