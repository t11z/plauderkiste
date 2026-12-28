import { fillText, LANGUAGES, type Language, PROOFREAD_LANGUAGES, READING, textNames } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';
import { TEXTS } from '../../web/src/i18n/index.ts';
import { loadContent } from '../src/content.ts';
import { serverTexts } from '../src/texts/index.ts';
import { CONTENT_DIR } from './helpers.ts';

/**
 * Language completeness (specification section 18): every play language is written everywhere,
 * with nothing missing and nothing that asks for other values than the English text. The types
 * already refuse a language without interface or server texts, and the content schema refuses a
 * card, a quest or a name without one. What is checked here is what types cannot see.
 */
const interfaceTexts: Record<Language, Readonly<Record<string, string>>> = TEXTS;
const written = [...LANGUAGES].sort();
const content = loadContent(CONTENT_DIR);
const english = TEXTS.en;

/** A plural with its forms: `{count, plural, one {# day} other {# days}}`. */
const PLURAL = /\{\s*\w+\s*,\s*plural\s*,((?:[^{}]|\{[^{}]*\})*)\}/g;
const FORM = /(=\d+|zero|one|two|few|many|other)\s*\{/g;

/** A stand-in for every value a text can ask for. */
const sample = (text: string, count: number) => Object.fromEntries(textNames(text).map((name) => [name, count]));

describe('the languages the product is written in', () => {
  it('are the eight play languages, and every part of the product is written in each of them', () => {
    expect(written).toHaveLength(8);
    expect(Object.keys(TEXTS).sort()).toEqual(written);
    for (const language of PROOFREAD_LANGUAGES) expect(written).toContain(language);
    for (const language of written) expect(serverTexts(language), language).toBeDefined();
    for (const persona of content.personas.values())
      expect(Object.keys(persona.texts).sort(), persona.id).toEqual(written);
    for (const quest of content.quests.values()) expect(Object.keys(quest.texts).sort(), quest.id).toEqual(written);
    for (const backdrop of content.backdrops.values())
      expect(Object.keys(backdrop.names).sort(), backdrop.id).toEqual(written);
    for (const thing of content.things.values()) expect(Object.keys(thing.names).sort(), thing.id).toEqual(written);
  });

  it('have every interface text, and each asks for the same values as the English one', () => {
    const keys = Object.keys(english).sort();
    for (const language of written) {
      const texts = interfaceTexts[language];
      expect(Object.keys(texts).sort(), language).toEqual(keys);
      for (const key of keys) {
        const text = texts[key] ?? '';
        expect(text.trim(), `${language} ${key}`).not.toBe('');
        expect(textNames(text), `${language} ${key}`).toEqual(textNames(english[key as keyof typeof english]));
      }
    }
  });

  it('have a form for every number in every counted text', () => {
    for (const language of written) {
      const rules = new Intl.PluralRules(language);
      // A million has a form of its own in some languages. Nothing here counts that far.
      const needed = new Set(Array.from({ length: 201 }, (_, count) => rules.select(count)));
      for (const [key, text] of Object.entries(interfaceTexts[language])) {
        for (const [, forms = ''] of text.matchAll(PLURAL)) {
          const named = new Set([...forms.matchAll(FORM)].map((match) => match[1]));
          expect(named, `${language} ${key}`).toContain('other');
          for (const category of needed) expect(named, `${language} ${key}`).toContain(category);
        }
        for (const count of [0, 1, 2, 5, 21]) {
          expect(fillText(text, sample(text, count), language), `${language} ${key}`).not.toMatch(/[{}#]/);
        }
      }
    }
  });

  it('keep the fixed lines of the server short enough for a child that is just starting to read', () => {
    const limit = READING[1].bubbleChars;
    for (const language of written) {
      const texts = serverTexts(language);
      expect(texts.parentsNotice.length, texts.parentsNotice).toBeLessThanOrEqual(limit);
      expect(texts.goodnight.length, language).toBeGreaterThanOrEqual(2);
      expect(texts.goodbye.length, language).toBe(texts.goodnight.length);
      for (const line of [...texts.goodnight, ...texts.goodbye]) {
        expect(line, language).toContain('{child}');
        expect(line.replace('{child}', 'Maximiliane').length, line).toBeLessThanOrEqual(limit);
      }
      expect(texts.webhook.trim(), language).not.toBe('');
    }
  });

  it('have the lines of the demo mode in the shape of the English ones, with the same names to fill in', () => {
    // The lines stripped down to who speaks to whom and which names a line asks for.
    const shape = (language: Language) =>
      JSON.stringify(serverTexts(language).demo, (key, value: unknown) =>
        typeof value === 'string' && key !== 'to' ? textNames(value).join(',') : value,
      );
    for (const language of written) expect(shape(language), language).toBe(shape('en'));
  });

  it('have every persona card and every quest with the parts the English text has', () => {
    for (const language of written) {
      for (const persona of content.personas.values()) {
        const own = persona.texts[language];
        const reference = persona.texts.en;
        expect(own.catchphrases.length, `${persona.id} ${language}`).toBe(reference.catchphrases.length);
        // A title is translated. A language in letters of its own may name every character in them.
        if (reference.displayName !== undefined) expect(own.displayName, `${persona.id} ${language}`).toBeDefined();
      }
      for (const quest of content.quests.values()) {
        const own = quest.texts[language];
        const reference = quest.texts.en;
        const where = `${quest.id} ${language}`;
        expect(own.offerNext === undefined, where).toBe(reference.offerNext === undefined);
        expect(own.variants.length > 0, where).toBe(reference.variants.length > 0);
        expect(textNames(own.direction), where).toEqual(textNames(reference.direction));
        expect(textNames(own.offer), where).toEqual(textNames(reference.offer));
      }
    }
  });
});
