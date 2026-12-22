import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import '@fontsource/shantell-sans/500.css';
import '@fontsource/shantell-sans/700.css';
import '@fontsource/shantell-sans/800.css';
import '@fontsource/stardos-stencil/700.css';
import '../../apps/web/src/styles.css';
import '../../apps/web/src/room/room.css';
import './site.css';
import { hydrateRoot } from 'react-dom/client';
import { Guide } from './Guide.tsx';
import type { PageData } from './guide.ts';

const root = document.getElementById('guide');
const data = document.getElementById('page-data');
const article = root?.querySelector('main');
if (!root || !data?.textContent || !article) throw new Error('This page was not written by site/build.ts.');

hydrateRoot(root, <Guide page={JSON.parse(data.textContent) as PageData} article={article.innerHTML} />);
