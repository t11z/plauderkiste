/**
 * Fills an interface text with its values. Two forms of ICU MessageFormat are understood, which is
 * all the texts use (specification section 14):
 *
 * - `{name}` stands for a value.
 * - `{name, plural, one {# star} other {# stars}}` picks a form by the number in `name`, with the
 *   plural rules of the language, and `#` stands for the number. A form `=0`, `=1` and so on wins
 *   over the rule for exactly that number. Every plural names `other`.
 *
 * A name without a value stays as it is written, braces and all, so that a gap is seen.
 */
export function fillText(text: string, values: Readonly<Record<string, string | number>>, language: string): string {
  let out = '';
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    if (open < 0) break;
    const close = closing(text, open);
    if (close < 0) break;
    out += text.slice(at, open) + filled(text.slice(open + 1, close), values, language);
    at = close + 1;
  }
  return out + text.slice(at);
}

/** The index of the brace that closes the one at `open`, or -1. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    if (text[index] === '{') depth++;
    else if (text[index] === '}' && --depth === 0) return index;
  }
  return -1;
}

const PLURAL = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/;
const FORM = /(=\d+|zero|one|two|few|many|other)\s*\{([^{}]*)\}/g;

function filled(inner: string, values: Readonly<Record<string, string | number>>, language: string): string {
  const plural = PLURAL.exec(inner);
  if (!plural) {
    const value = values[inner.trim()];
    return value === undefined ? `{${inner}}` : String(value);
  }
  const [, name = '', rest = ''] = plural;
  const count = Number(values[name]);
  if (!Number.isFinite(count)) return `{${inner}}`;
  const forms = new Map<string, string>();
  for (const [, key = '', form = ''] of rest.matchAll(FORM)) forms.set(key, form);
  const form = forms.get(`=${count}`) ?? forms.get(pluralCategory(count, language)) ?? forms.get('other') ?? '';
  return form.replaceAll('#', String(count));
}

function pluralCategory(count: number, language: string): string {
  try {
    return new Intl.PluralRules(language).select(count);
  } catch {
    // An unknown language tag: the general form is never wrong.
    return 'other';
  }
}

/** The names a text asks for, plural or plain: for the test that every language asks for the same ones. */
export function textNames(text: string): string[] {
  const names = new Set<string>();
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('{', at);
    if (open < 0) break;
    const close = closing(text, open);
    if (close < 0) break;
    const inner = text.slice(open + 1, close);
    names.add((PLURAL.exec(inner)?.[1] ?? inner).trim());
    at = close + 1;
  }
  return [...names].sort();
}
