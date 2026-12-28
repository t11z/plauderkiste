import type { Language } from '@plauderkiste/shared';
import type { InterfaceTexts } from '../text/en/interface.ts';
import type { SearchRules } from './guide.ts';

/**
 * The texts of the guide as they lie in site/text: per language a folder with one Markdown file per
 * page and the words around them. English is the source. A language that lacks something, or whose
 * pages differ from the English ones in their links, labels, pictures or tables, does not build.
 */
type Interface = { texts: InterfaceTexts; search: SearchRules };

const interfaces = import.meta.glob<Interface>('../text/*/interface.ts', { eager: true });
const files = import.meta.glob<string>('../text/*/*.md', { eager: true, query: '?raw', import: 'default' });

/** Puts in the spaces that must not break. French has one before its tall punctuation and inside its « ». */
function typeset(language: Language, text: string): string {
  const solid = text.replace(/(\d) %/g, '$1\u00a0%');
  return language === 'fr' ? solid.replace(/ (?=[?!:;»])/g, '\u00a0').replaceAll('« ', '«\u00a0') : solid;
}

export function interfaceIn(language: Language): Interface {
  const found = interfaces[`../text/${language}/interface.ts`];
  if (!found) throw new Error(`site/text/${language}/interface.ts is missing.`);
  const texts = Object.entries(found.texts).map(([key, text]) => [key, typeset(language, text)]);
  return { ...found, texts: Object.fromEntries(texts) as InterfaceTexts };
}

/** One page as it is written. */
export type Source = {
  /** Where it stands, for a complaint. */
  file: string;
  /** What stands above the first section: title, first paragraph, and what the characters say. */
  head: Record<string, string>;
  sections: { id: string; title: string; say: string; words: string; body: string }[];
};

const HEADING = /^## (.+?) \{#([a-z-]+)\}$/m;

export function sourceOf(language: Language, slug: string): Source {
  const file = `../text/${language}/${slug || 'home'}.md`;
  const written = files[file];
  if (written === undefined) throw new Error(`${file.replace('..', 'site')} is missing.`);
  const text = typeset(language, written);
  const [, head = '', rest = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  const [, ...parts] = rest.split(HEADING);
  const sections: Source['sections'] = [];
  for (let at = 0; at + 2 < parts.length; at += 3) {
    const [title = '', id = '', written = ''] = parts.slice(at, at + 3);
    const [, say = ''] = /^say: (.+)$/m.exec(written) ?? [];
    const [, words = ''] = /^words: (.+)$/m.exec(written) ?? [];
    sections.push({ id, title, say, words, body: written.replace(/^(say|words): .+\n/gm, '').trim() });
  }
  return {
    file: file.replace('..', 'site'),
    head: Object.fromEntries(
      head.split('\n').map((line) => {
        const colon = line.indexOf(': ');
        return [line.slice(0, colon), line.slice(colon + 2)];
      }),
    ),
    sections,
  };
}

/** What has to be the same in every language: everything a page is made of except its words. */
function skeleton({ head, sections }: Source): string[] {
  const all = (body: string, pattern: RegExp) => [...body.matchAll(pattern)].map(([, found = '']) => found);
  return [
    `above the first section: ${Object.keys(head).join(', ')}`,
    ...sections.flatMap(({ id, say, words, body }) => {
      const parts = {
        labels: all(body, /\{([\w.-]+)\}/g),
        links: all(body, /\]\(([^)]+)\)/g),
        code: all(body, /`+([^`]+)`+/g),
        blocks: body.split(/\n{2,}/).map((block) => {
          const lines = block.split('\n').length;
          if (block.startsWith('|')) return `table of ${lines}`;
          if (/^(-|\d\.) /.test(block)) return `list of ${lines}`;
          return block.startsWith('>') ? 'quotation' : 'paragraph';
        }),
      };
      return [
        `#${id}${say ? ', say' : ''}${words ? ', words' : ''}`,
        `#${id}, labels: ${parts.labels.sort().join(', ')}`,
        `#${id}, links and pictures: ${parts.links.sort().join(', ')}`,
        `#${id}, code: ${parts.code.sort().join(', ')}`,
        `#${id}, blocks: ${parts.blocks.join(', ')}`,
      ];
    }),
  ];
}

/** Where a page differs from the English one in more than its words. */
export function differences(language: Language, slug: string): string[] {
  const source = sourceOf(language, slug);
  const [here, english] = [skeleton(source), skeleton(sourceOf('en', slug))];
  return english.flatMap((line, index) =>
    here[index] === line ? [] : [`${source.file}: ${here[index] ?? 'missing'}\n  in English: ${line}`],
  );
}
