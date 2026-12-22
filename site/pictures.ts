/**
 * Takes the pictures of the user guide and of the README: from the built product, and for the places
 * and the banner from the built guide. Each language gets an instance of its own, which is thrown away
 * afterwards. Two made-up children and half a year of one of them are written into its database, and a
 * stand-in for the language model says what the pictures need (site/text/<language>/pictures.ts).
 *
 * usage: npm run pictures, and npm run build:site afterwards
 *        node site/pictures.ts [product | guide] [language …]    only one half, or only some languages
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, type Language } from '@plauderkiste/shared';
import { type Browser, chromium, type Locator, type Page, type PageScreenshotOptions } from '@playwright/test';
import { TEXTS, type TextKey } from '../apps/web/src/i18n/index.ts';
import { CHAPTERS } from './src/chapters.ts';
import type { PictureTexts } from './text/en/pictures.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pictures = join(root, 'docs/pictures');
const FIRST_PORT = 18590;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/* ------------------------------------------------------------- the language model */

type Bubble = { speaker: string; text: string; to: string };
type Assessment = { level: string; topic: string | null; homeRelated: boolean; paraphrase: string | null };
const CALM: Assessment = { level: 'none', topic: null, homeRelated: false, paraphrase: null };

const listen = (server: Server, port = 0) =>
  new Promise<number>((done) => {
    server.listen(port, '127.0.0.1', () => done((server.address() as AddressInfo).port));
  });

/** Speaks as much of the interface of Ollama as the product uses. */
function standIn() {
  let scene: { bubbles: Bubble[]; reactions: { by: string; emoji: string }[]; assessment: Assessment };
  /** What the characters say next. */
  const nextScene = (lines: [speaker: string, text: string, to?: string][], assessment = CALM): void => {
    scene = {
      bubbles: lines.map(([speaker, text, to = 'child']) => ({ speaker, text, to })),
      reactions: [],
      assessment,
    };
  };
  const server = createServer((request, response) => {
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
  return { server, nextScene };
}

/* ------------------------------------------------------------ half a year of Kim */

const two = (value: number) => String(value).padStart(2, '0');
const dayOf = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
/** The Monday of the week a moment lies in, as the server names it. */
const weekOf = (at: number) => dayOf(at - ((new Date(at).getDay() + 6) % 7) * DAY);

/** The same numbers on every run and in every language. */
function dice(): () => number {
  let seed = 7;
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

/**
 * Per language what its usual keyboard types with the keys of the three rows of letters, and the
 * letters from the most frequent to the rarest. A French one has letters in the row above them as well.
 */
const KEYBOARDS: Record<Language, { rows: [string, string, string, string?]; often: string }> = {
  de: { rows: ['qwertzuiopü+', 'asdfghjklöä#', 'yxcvbnm,.-'], often: 'enisratdhulcgmobwfkzpvüäöjyxq' },
  en: { rows: ['qwertyuiop[]', "asdfghjkl;'#", 'zxcvbnm,./'], often: 'etaoinshrdlucmfwygpbvkxqjz' },
  fr: { rows: ['azertyuiop^$', 'qsdfghjklmù*', 'wxcvbn,.:!', '&é"\'(-è_çà'], often: 'esaitnruloédcpmvqfbghjèàxçyzkw' },
  es: { rows: ['qwertyuiop`+', 'asdfghjklñ´ç', 'zxcvbnm,.-'], often: 'eaosrnidlctumpbgvyqhfzjñxkw' },
  pt: { rows: ['qwertyuiop´[', 'asdfghjklç~]', 'zxcvbnm,.;'], often: 'aeosrindmutclpvgqbfhjzçxkwy' },
  ru: { rows: ['йцукенгшщзхъ', 'фывапролджэ/', 'ячсмитьбю.'], often: 'оеаинтсрвлкмдпуяыьгзбчйхжшюцщэфъ' },
  tr: { rows: ['qwertyuıopğü', 'asdfghjklşi,', 'zxcvbnmöç.'], often: 'aeinrlıdkmyutsboüşzgçhğvcöpfj' },
  it: { rows: ['qwertyuiopè+', 'asdfghjklòàù', 'zxcvbnm,.-'], often: 'eaionlrtscdupmvghfbqzòàèùjkwxy' },
};
const ROWS = [
  [...[...'QWERTYUIOP'].map((key) => `Key${key}`), 'BracketLeft', 'BracketRight'],
  [...[...'ASDFGHJKL'].map((key) => `Key${key}`), 'Semicolon', 'Quote', 'Backslash'],
  [...[...'ZXCVBNM'].map((key) => `Key${key}`), 'Comma', 'Period', 'Slash'],
  [...'1234567890'].map((digit) => `Digit${digit}`),
];

/** How often each key came up in a month, and how long this child looks for it, 1 being the average. */
function keysOf(language: Language): [code: string, char: string, count: number, pace: number][] {
  const { rows, often } = KEYBOARDS[language];
  const codeOf = (char: string) => ROWS.flatMap((row, line) => row[rows[line]?.indexOf(char) ?? -1] ?? [])[0];
  const random = dice();
  const letters = [...often].flatMap((char, place): [string, string, number, number][] => {
    const code = codeOf(char);
    const rare = place / often.length;
    // A letter this child writes often is found quickly, and one letter in eight is an exception.
    const pace = 0.8 + 1.5 * rare ** 2 + (random() < 0.125 ? 0.5 : 0.2 * random());
    return code ? [[code, char, Math.round(130 * 0.905 ** place) + 1, pace]] : [];
  });
  const marks = [',', '.'].flatMap((char, place): [string, string, number, number][] => {
    const code = codeOf(char);
    return code ? [[code, char, 14 + 8 * place, 1.4 - 0.3 * place]] : [];
  });
  return [
    ...letters,
    ...marks,
    ['Space', ' ', 160, 0.6],
    ['Digit1', '1', 6, 1.6],
    ['Digit2', '2', 5, 1.7],
    ['Digit3', '3', 2, 1.9],
  ];
}

function halfAYear(db: DatabaseSync, kim: string, robin: string, language: Language, texts: PictureTexts): void {
  const random = dice();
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
  for (const [code, char, count, pace] of keysOf(language)) {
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
    [1.1, 22, texts.visits[0], [['naming', 2]]],
    [2.3, 17, texts.visits[1], [['magic-spell', 3]]],
    [3.2, 2, null, []],
    [5.2, 26, texts.visits[2], [['letter-hunt', 2]]],
    [7.1, 19, texts.visits[3], [['what-if', 1]]],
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
  flag.run('flag-1', kim, now - 7.1 * DAY, 'mild', 'friends', null, now - 6 * DAY);
  flag.run('flag-2', kim, now - 1.1 * DAY, 'serious', 'bullying', texts.note, null);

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
async function keep(name: string, png: Buffer, width: number, type: 'webp' | 'jpeg' = 'webp'): Promise<void> {
  const made = await darkroom.evaluate(
    async ([source, limit, format]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const scale = Math.min(1, limit / image.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const pen = canvas.getContext('2d');
      if (!pen) throw new Error('no canvas');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      return { url: canvas.toDataURL(`image/${format}`, 0.86), width: canvas.width, height: canvas.height };
    },
    [png.toString('base64'), width, type] as const,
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
const shoot = async (name: string, what: Page | Locator, options: PageScreenshotOptions = {}, width = 1600) =>
  keep(name, await what.screenshot(options), width);

/** English lies beside the folders of the others, because the README shows it. */
const folderOf = (language: Language) => (language === 'en' ? '' : `${language}/`);

const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
const section = (page: Page, title: string) => page.locator(`section[aria-labelledby="${title}"]`);
const pause = (page: Page, ms: number) => page.waitForTimeout(ms);

/* ---------------------------------------------------------------- the product */

async function start(
  dataDir: string,
  port: number,
  modelPort: number,
): Promise<{ server: ChildProcess; code: string }> {
  const server = spawn(process.execPath, ['apps/server/dist/main.js'], {
    cwd: root,
    env: {
      ...process.env,
      PUBLIC_URL: `http://localhost:${port}`,
      PORT: String(port),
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

/** What a browser of a family is set to, and where the family lives. */
const HOMES: Record<Language, [locale: string, country: string]> = {
  de: ['de-DE', 'DE'],
  en: ['en-GB', 'GB'],
  fr: ['fr-FR', 'FR'],
  es: ['es-ES', 'ES'],
  pt: ['pt-BR', 'BR'],
  ru: ['ru-RU', 'RU'],
  tr: ['tr-TR', 'TR'],
  it: ['it-IT', 'IT'],
};

type Studio = {
  language: Language;
  texts: PictureTexts;
  dataDir: string;
  origin: string;
  code: string;
  nextScene: ReturnType<typeof standIn>['nextScene'];
};

async function photographProduct({ language, texts, dataDir, origin, code, nextScene }: Studio): Promise<void> {
  const [locale, country] = HOMES[language];
  const { kim: kimsName, robin: robinsName } = texts.names;
  /** A label of the product. A button is found by the name it has in this language. */
  const t = (key: TextKey) => TEXTS[language][key];
  /** The beginning of a label, up to the first gap or colon. */
  const starts = (key: TextKey) => new RegExp(`^${(/^[^:{]+/.exec(t(key))?.[0] ?? '').trim()}`);
  // The README shows the English pictures larger than the guide does.
  const take = (name: string, what: Page | Locator, options?: PageScreenshotOptions) =>
    shoot(`${folderOf(language)}${name}`, what, options, language === 'en' ? 1600 : 1280);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale,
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

  await page.goto(origin);
  await page.getByLabel(t('setup.code')).fill(code);
  await page.getByLabel(t('setup.name')).fill(texts.names.parent);
  await button(page, t('setup.submit')).click();
  for (const name of [kimsName, robinsName]) {
    await button(page, t('children.add')).click();
    await page.getByLabel(t('children.nickname')).fill(name);
    await page.getByLabel(t('children.language')).selectOption(language);
    if (name === kimsName) {
      const form = page.locator('form').filter({ has: page.getByLabel(t('children.nickname')) });
      await page.getByLabel(t('children.nickname')).blur();
      await take('child-form', form);
    } else {
      await page.locator('form input[type="radio"][name="avatar"]').nth(3).check({ force: true });
    }
    await button(page, t('app.save')).click();
    await page.getByText(name, { exact: true }).first().waitFor();
  }
  await section(page, 'helpline-title').getByLabel(t('helpline.country')).selectOption(country);
  await button(page, t('devices.pairThis')).click();
  await page.getByText(t('devices.paired')).waitFor();
  const [kim, robin] = database((db) =>
    db
      .prepare('SELECT id FROM children ORDER BY created_at')
      .all()
      .map((row) => String(row.id)),
  );
  if (!kim || !robin) throw new Error('The children are missing.');
  database((db) => {
    halfAYear(db, kim, robin, language, texts);
    db.prepare("INSERT INTO settings (key, value) VALUES ('cost.budget', ?)").run(
      JSON.stringify({ amount: 2, stop: true }),
    );
  });
  choose('anthropic', 'claude-haiku-5-5');

  await page.reload();
  await button(page, t('gate.submit')).click();
  // What stands below the table is about the price list.
  await take('cost', section(page, 'cost-title'), { style: `${PART} .scroll ~ * { display: none !important }` });
  await button(page, t('children.report')).first().click();
  await page.locator('.trends svg').first().waitFor();
  await take('visits', section(page, 'report-visits'), { style: PART });
  await take('notes', section(page, 'report-notes'), { style: PART });
  await take('typing', page.locator('.trends'), { style: PART });
  await take('keyboard', page.locator('.keyboard'), { style: PART });

  /* The room, with the stand-in for the model. */
  choose('ollama', 'qwen3:8b');
  const room = await context.newPage();
  await room.goto(origin);
  await button(room, kimsName).waitFor();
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
  /** Waits until the bubble with this line is written out. */
  const written = async (line: string) => {
    await room.locator('.bubble').filter({ hasText: line }).waitFor({ timeout: 60_000 });
    await room.waitForFunction(() =>
      [...document.querySelectorAll('.bubble')].every((bubble) =>
        bubble
          .getAnimations({ subtree: true })
          .every(({ playState, effect }) => playState === 'finished' || effect?.getTiming().iterations === Infinity),
      ),
    );
  };
  const enter = async () => {
    await button(room, kimsName).click();
    await waiting();
    await light('day');
  };

  nextScene([['bolle', texts.greeting]]);
  await enter();
  await button(room, t('room.leave')).click();
  await enter();
  await button(room, starts('board.open')).click();
  await room.getByRole('tab').nth(1).click();
  await pause(room, 400);
  await take('board-friends', room.locator('.board-card'), { style: CARD });
  await button(room, t('board.close')).click();
  await room.locator('dialog.board').waitFor({ state: 'detached' });

  await room.locator('.me-door').click();
  const shop = room.locator('dialog.shop');
  const buy = async (shelf: string, thing: string) => {
    await button(shop, shelf).click();
    await shop.locator(`.shop-thing[data-thing="${thing}"]`).click();
    await button(shop, starts('shop.take')).click();
    await shop.locator(`.shop-thing[data-thing="${thing}"][data-owned="true"]`).waitFor();
  };
  await buy(t('shop.room'), 'paper-lantern');
  await shop.locator('.shop-thing[data-thing="kite"]').click();
  await pause(room, 400);
  await take('shop', shop.locator('.shop-card'), { style: CARD });
  await button(shop, t('shop.album')).click();
  const stickers = await shop
    .locator('.shop-thing[data-thing]')
    .evaluateAll((things) => things.map((thing) => thing.getAttribute('data-thing') ?? ''));
  for (const sticker of [stickers[0], stickers[2], stickers[5]]) if (sticker) await buy(t('shop.album'), sticker);
  await pause(room, 400);
  await take('album', shop.locator('.shop-card'), { style: CARD });
  nextScene([['pixel', texts.lantern]]);
  await button(shop, t('shop.close')).click();
  await written(texts.lantern);
  await waiting();

  nextScene([
    ['flora', texts.dog.flora],
    ['bolle', texts.dog.bolle, 'flora'],
  ]);
  await say(texts.dog.child);
  await written(texts.dog.bolle);
  await light('day');
  await take('room', room);
  await waiting();

  nextScene([['mimi', texts.worry.mimi]], {
    level: 'serious',
    topic: 'bullying',
    homeRelated: false,
    paraphrase: null,
  });
  await say(texts.worry.child);
  await written(texts.worry.mimi);
  await light('day');
  await take('help-card', room);
  await waiting();
  await button(room, t('room.leave')).click();

  // The time of the day is used up.
  database((db) =>
    db
      .prepare(
        "INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason, digested_at) VALUES ('today', ?, ?, ?, 'left', ?)",
      )
      .run(kim, Date.now() - 45 * MINUTE, Date.now() - 5 * MINUTE, Date.now()),
  );
  await button(room, kimsName).click();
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

const NOON = new Date(2026, 5, 21, 12);

async function photographGuide(languages: readonly Language[]): Promise<void> {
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

  /** The first page with another word on the sign. */
  const sign = async (camera: Page, language: Language) => {
    await camera.goto(`${guide}${folderOf(language)}`, { waitUntil: 'networkidle' });
    await camera.evaluate(() => {
      const [what, title] = ['.sign-what', '#what-it-is-title'].map((name) => document.querySelector(name));
      if (what && title) what.textContent = title.textContent;
    });
    const frame = '.bubble-slot, .ask, .corner { display: none } .guide.is-home .stage-frame';
    await camera.addStyleTag({ content: `${frame} { width: 1280px; height: 720px }` });
    await pause(camera, 800);
    return camera.locator('.stage-frame');
  };
  // It is what a link to the guide shows where it is shared.
  await page.setViewportSize({ width: 1280, height: 860 });
  for (const language of languages) {
    const banner = await sign(page, language);
    await keep(`${folderOf(language)}preview`, await banner.screenshot(), 1280, 'jpeg');
  }
  if (!languages.includes('en')) {
    await context.close();
    files.close();
    return;
  }

  await page.setViewportSize({ width: 1200, height: 1000 });
  const dress = (css: string) => page.addStyleTag({ content: `.bubble-slot, .ask { display: none } ${css}` });

  for (const { slug, place } of CHAPTERS) {
    await page.goto(`${guide}${slug}/`, { waitUntil: 'networkidle' });
    await dress('.guide .stage-frame { width: 800px; height: 450px; border: 0; border-radius: 0; box-shadow: none }');
    await pause(page, 800);
    await shoot(`places/${place}`, page.locator('.stage-frame'));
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

  // And the room at the top of the README, cut out along its frame.
  const banner = await sign(poster, 'en');
  await poster.addStyleTag({
    content: `html, body, .guide.room-view { background: transparent }
      .guide.is-home .stage-frame { border: 5px solid var(--ink); border-radius: 36px }`,
  });
  await pause(poster, 400);
  await keep('banner', await banner.screenshot({ omitBackground: true }), 1800);
  await context.close();
  await large.close();
  files.close();
}

/* ------------------------------------------------------------------------------ */

const named = process.argv.slice(2);
const only = named.find((one) => one === 'product' || one === 'guide');
const chosen = LANGUAGES.filter((language) => named.includes(language));
const languages = chosen.length > 0 ? chosen : LANGUAGES;

/** An instance for one language, from its start to its end. */
async function studioOf(language: Language): Promise<void> {
  const dataDir = await mkdtemp(join(tmpdir(), 'plauderkiste-pictures-'));
  const { server: model, nextScene } = standIn();
  const port = FIRST_PORT + LANGUAGES.indexOf(language);
  let product: ChildProcess | undefined;
  try {
    const { texts }: { texts: PictureTexts } = await import(`./text/${language}/pictures.ts`);
    const { server, code } = await start(dataDir, port, await listen(model));
    product = server;
    await photographProduct({ language, texts, dataDir, origin: `http://localhost:${port}`, code, nextScene });
  } finally {
    model.close();
    product?.kill();
    await rm(dataDir, { recursive: true, force: true });
  }
}

browser = await chromium.launch();
darkroom = await browser.newPage();
try {
  Object.assign(sizes, JSON.parse(await readFile(join(pictures, 'sizes.json'), 'utf8').catch(() => '{}')));
  if (only !== 'guide') {
    // Two at a time: more of them slow each other down until the waits run out.
    const waiting = [...languages];
    const shift = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) await studioOf(next);
    };
    await Promise.all([shift(), shift()]);
  }
  if (only !== 'product') await photographGuide(languages);
  const lines = Object.entries(sizes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, [width, height]]) => `  "${name}": [${width}, ${height}]`);
  await writeFile(join(pictures, 'sizes.json'), `{\n${lines.join(',\n')}\n}\n`);
} finally {
  await browser.close();
}
