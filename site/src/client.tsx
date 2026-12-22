import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import '@fontsource/shantell-sans/500.css';
import '@fontsource/shantell-sans/700.css';
import '@fontsource/shantell-sans/800.css';
import '@fontsource/stardos-stencil/700.css';
import '../../apps/web/src/styles.css';
import '../../apps/web/src/room/room.css';
import './site.css';
import { fillText, type Language } from '@plauderkiste/shared';
import { hydrateRoot } from 'react-dom/client';
import type { TextKey } from '../../apps/web/src/i18n/index.ts';
import type { Translate } from '../../apps/web/src/i18n.tsx';
import { Guide } from './Guide.tsx';
import type { PageData } from './guide.ts';

/** The labels of the product, one file per language. A page loads its own. */
const labels = import.meta.glob<Partial<Record<Language, Record<TextKey, string>>>>([
  '../../apps/web/src/i18n/*.ts',
  '!**/index.ts',
]);

const root = document.getElementById('guide');
const data = document.getElementById('page-data');
const article = root?.querySelector('main');
if (!root || !data?.textContent || !article) throw new Error('This page was not written by site/build.ts.');

const page = JSON.parse(data.textContent) as PageData;
const { language } = page;
const texts = (await labels[`../../apps/web/src/i18n/${language}.ts`]?.())?.[language];
if (!texts) throw new Error(`The product has no labels in "${language}".`);
const t: Translate = (key, values) => (values ? fillText(texts[key], values, language) : texts[key]);

hydrateRoot(root, <Guide page={page} article={article.innerHTML} t={t} />);
