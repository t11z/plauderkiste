/**
 * Builds the user guide into site/dist/www: first what the browser loads, then the pages as finished
 * HTML, so that every text can be read without JavaScript. At the end every link is followed.
 *
 * usage: node site/build.ts
 */
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const configFile = join(here, 'vite.config.ts');
const www = join(here, 'dist/www');
const server = join(here, 'dist/server');
const base = '/plauderkiste/';
const site = `https://t11z.github.io${base}`;

type Manifest = Record<string, { file: string; css?: string[]; isEntry?: boolean }>;
type Rendered = typeof import('./src/render.tsx');

await rm(join(here, 'dist'), { recursive: true, force: true });
await build({ configFile, logLevel: 'warn', build: { outDir: www, manifest: 'manifest.json' } });
await build({
  configFile,
  logLevel: 'warn',
  publicDir: false,
  build: {
    outDir: server,
    ssr: join(here, 'src/render.tsx'),
  },
});

const manifest: Manifest = JSON.parse(await readFile(join(www, 'manifest.json'), 'utf8'));
await rm(join(www, 'manifest.json'));
const chunks = Object.entries(manifest);
const entry = chunks.find(([, { isEntry }]) => isEntry)?.[1];
if (!entry) throw new Error('The build has no entry.');
const styles = (entry.css ?? []).map((file) => `<link rel="stylesheet" href="${base}${file}">`);

const { pages }: Rendered = await import(pathToFileURL(join(server, 'render.js')).href);
const all = pages((language) => {
  // The labels of the language are needed before the page comes alive, so they are fetched early.
  const labels = chunks.find(([source]) => source.endsWith(`/i18n/${language}.ts`))?.[1];
  if (!labels) throw new Error(`The build has no labels in "${language}".`);
  return {
    head: [...styles, `<link rel="modulepreload" href="${base}${labels.file}">`].join('\n'),
    body: `<script type="module" src="${base}${entry.file}"></script>`,
  };
});
for (const [path, text] of all) {
  await mkdir(dirname(join(www, path)), { recursive: true });
  await writeFile(join(www, path), text);
}
await cp(join(here, '../docs/pictures'), join(www, 'pictures'), {
  recursive: true,
  filter: (source) => !source.endsWith('.json'),
});

/* ------------------------------------------------- every link leads somewhere */

const broken: string[] = [];
const idsOf = (html: string) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id));
const documents = [...all].filter(([path]) => path.endsWith('.html'));
const ids = new Map(documents.map(([path, html]) => [path, idsOf(html)]));

/** The page an address inside the guide leads to, or null if it is a file. */
const pageOf = (address: string) => (address === '' || address.endsWith('/') ? `${address}index.html` : null);

for (const [path, html] of documents) {
  // The picture a shared link shows is named with its full address, in an attribute that also holds texts.
  for (const [, address = ''] of html
    .replaceAll(site, base)
    .matchAll(/\s(?:(?:href|src)="|content="(?=\/))([^"]+)"/g)) {
    if (address.startsWith('#')) {
      if (!ids.get(path)?.has(address.slice(1))) broken.push(`${path}: ${address}`);
      continue;
    }
    if (!address.startsWith(base)) {
      if (!/^https:\/\//.test(address)) broken.push(`${path}: ${address}`);
      continue;
    }
    const [target = '', id] = address.slice(base.length).split('#');
    const page = pageOf(target);
    const found = page
      ? ids.has(page) && (!id || ids.get(page)?.has(id))
      : await readFile(join(www, target)).then(
          () => true,
          () => false,
        );
    if (!found) broken.push(`${path}: ${address}`);
  }
}

/** Links into the repository: the file has to exist, and a heading the link names has to be in it. */
const repository = 'https://github.com/t11z/plauderkiste/blob/main/';
const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
for (const [path, html] of documents) {
  for (const [, address = ''] of html.matchAll(/\shref="([^"]+)"/g)) {
    if (!address.startsWith(repository)) continue;
    const [file = '', id] = address.slice(repository.length).split('#');
    const text = await readFile(join(here, '..', file), 'utf8').catch(() => null);
    const anchors = [...(text ?? '').matchAll(/^#+ (.+)$/gm)].map(([, heading = '']) => anchorOf(heading));
    if (text === null || (id && !anchors.includes(id))) broken.push(`${path}: ${address}`);
  }
}

/** And the README: its links into the guide, and its pictures. */
const readme = await readFile(join(here, '../README.md'), 'utf8');
for (const [address] of readme.matchAll(/https:\/\/t11z\.github\.io\/[^\s)"]+/g)) {
  const [target = '', id] = address.slice(site.length).split('#');
  const page = ids.get(`${target}index.html`);
  if (!page || (id && !page.has(id))) broken.push(`README.md: ${address}`);
}
for (const [, picture = ''] of readme.matchAll(/src="([^"]+)"/g)) {
  if (!existsSync(join(here, '..', picture))) broken.push(`README.md: ${picture}`);
}

if (broken.length > 0) {
  console.error(`Links that lead nowhere:\n${[...new Set(broken)].join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`${documents.length} pages in ${www}`);
}
