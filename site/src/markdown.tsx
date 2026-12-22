import type { Language } from '@plauderkiste/shared';
import { Marked, type Tokens } from 'marked';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TextKey } from '../../apps/web/src/i18n/index.ts';
import type { Translate } from '../../apps/web/src/i18n.tsx';
import sizes from '../../docs/pictures/sizes.json';
import { BASE, folderOf, href, REPO } from './links.ts';
import type { Widget } from './widgets.tsx';

/** Width and height of every picture, written by the script that takes them. */
const SIZES: Record<string, number[] | undefined> = sizes;

/** Pictures that stand beside text and not across the sheet. */
const NARROW = ['profiles'];

export const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

type Context = {
  language: Language;
  /** The labels of the product. */
  t: Translate;
  widgets: Record<string, Widget>;
  /** Fixed sentences of the product that the guide quotes. */
  quotes: Record<string, string>;
};

/**
 * Turns the Markdown of the guide into HTML. Beside plain Markdown it knows
 *
 * - `{room.history}`: a label of the interface, taken from its texts. When a button is renamed, the guide follows.
 * - `{characters}` in a paragraph of its own: a list made from the content of the product.
 * - `[text](a-visit#sound)`: a section of the guide, and `[text](docs/OPERATIONS.md#10-notifications)`: a
 *   document in the repository. The build follows both.
 * - `[text](do:board)`: a button that opens the picture board.
 * - `![what it shows](room)`: a picture from docs/pictures, in the language of the page.
 * - a paragraph in `*asterisks*`: a remark in small print, and a paragraph of links alone: buttons.
 */
export function markdownIn({ language, t, widgets, quotes }: Context): (text: string) => string {
  const isLink = ({ type }: { type: string }) => type === 'link';
  const isGap = ({ type, raw }: { type: string; raw: string }) => type === 'text' && raw.trim() === '';

  const marked = new Marked({
    extensions: [
      {
        name: 'braces',
        level: 'inline',
        start: (text: string) => text.indexOf('{'),
        tokenizer(text: string) {
          const [raw, name] = /^\{([\w.-]+)\}/.exec(text) ?? [];
          return raw ? { type: 'braces', raw, name } : undefined;
        },
        renderer({ name }) {
          if (name in quotes) return escaped(quotes[name] ?? '');
          const label = name.includes('.') && t(name as TextKey);
          if (!label) throw new Error(`The guide names {${name}}, and the product has nothing by that name.`);
          return `<b class="ui">${escaped(label)}</b>`;
        },
      },
    ],
    renderer: {
      paragraph({ tokens, raw }: Tokens.Paragraph) {
        const [, name = ''] = /^\{(\w+)\}$/.exec(raw.trim()) ?? [];
        const widget = widgets[name];
        if (widget) return renderToStaticMarkup(widget.view);
        const [only] = tokens;
        if (tokens.length === 1 && only?.type === 'image') return this.parser.parseInline(tokens);
        if (tokens.length === 1 && only?.type === 'em') {
          return `<p class="aside">${this.parser.parseInline((only as Tokens.Em).tokens)}</p>`;
        }
        const inner = this.parser.parseInline(tokens);
        if (tokens.length > 1 && tokens.every((token) => isLink(token) || isGap(token))) {
          const buttons = inner.replaceAll('<a ', '<a class="button" ');
          return `<p class="actions">${buttons.replace('class="button"', 'class="button button-primary"')}</p>`;
        }
        return `<p${inner.includes('data-do=') ? ' class="needs-js"' : ''}>${inner}</p>`;
      },
      link({ href: target, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        if (target.startsWith('do:')) {
          return `<button type="button" class="button button-primary" data-do="${target.slice(3)}">${text}</button>`;
        }
        if (target.startsWith('docs/')) return `<a href="${REPO}/blob/main/${target}" hreflang="en">${text}</a>`;
        if (target.startsWith('https://')) return `<a href="${target}">${text}</a>`;
        const [slug = '', id] = target.split('#');
        return `<a href="${href(language, slug, id)}">${text}</a>`;
      },
      image({ href: name, text }: Tokens.Image) {
        const file = `${folderOf(language)}${name}`;
        const [width, height] = SIZES[file] ?? [];
        const size = width && height ? ` width="${width}" height="${height}"` : '';
        const source = `${BASE}pictures/${file}.webp`;
        const className = NARROW.includes(name) ? 'shot narrow' : 'shot';
        return `<figure class="${className}"><img src="${source}"${size} alt="${escaped(text)}" loading="lazy"></figure>`;
      },
      table({ header, rows }: Tokens.Table) {
        const cell = (tag: string, scope: string, { tokens }: Tokens.TableCell) =>
          `<${tag}${scope && ` scope="${scope}"`}>${this.parser.parseInline(tokens)}</${tag}>`;
        const head = header.map((one) => cell('th', 'col', one)).join('');
        const body = rows.map((row) => {
          const cells = row.map((one, column) => (column === 0 ? cell('th', 'row', one) : cell('td', '', one)));
          return `<tr>${cells.join('')}</tr>`;
        });
        return `<div class="scroll"><table class="facts"><thead><tr>${head}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
      },
      code: ({ text }: Tokens.Code) => `<pre class="commands"><code>${escaped(text)}</code></pre>`,
    },
  });
  return (text) => marked.parse(text, { async: false });
}
