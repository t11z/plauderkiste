import { fillText, textNames } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';

describe('an interface text', () => {
  it('takes plain values and leaves a name without a value as it is written', () => {
    expect(fillText('To {name}', { name: 'Bolle' }, 'en')).toBe('To Bolle');
    expect(fillText('{used} of {total} min', { used: 5, total: 30 }, 'en')).toBe('5 of 30 min');
    expect(fillText('To {name}', {}, 'en')).toBe('To {name}');
    expect(fillText('nothing to fill', { name: 'Bolle' }, 'en')).toBe('nothing to fill');
  });

  it('picks the plural form by the rules of the language', () => {
    const stars = '{name} ({stars, plural, one {# star} other {# stars}})';
    expect(fillText(stars, { name: 'Rhyme time', stars: 1 }, 'en')).toBe('Rhyme time (1 star)');
    expect(fillText(stars, { name: 'Rhyme time', stars: 3 }, 'en')).toBe('Rhyme time (3 stars)');
    expect(fillText(stars, { name: 'Rhyme time', stars: 0 }, 'en')).toBe('Rhyme time (0 stars)');

    // Russian has three forms where English has two: 1 звезда, 2 звезды, 5 звёзд, 21 звезда.
    const russian = '{stars, plural, one {# звезда} few {# звезды} many {# звёзд} other {# звезды}}';
    const forms = [1, 2, 5, 11, 21, 22, 25].map((stars) => fillText(russian, { stars }, 'ru'));
    expect(forms).toEqual(['1 звезда', '2 звезды', '5 звёзд', '11 звёзд', '21 звезда', '22 звезды', '25 звёзд']);

    // French counts nought as one.
    const french = '{count, plural, one {# étoile} other {# étoiles}}';
    expect(fillText(french, { count: 0 }, 'fr')).toBe('0 étoile');
    expect(fillText(french, { count: 2 }, 'fr')).toBe('2 étoiles');
  });

  it('lets a form for an exact number win, and falls back to the general form', () => {
    const text = '{price, plural, =0 {free} one {costs one star} other {costs # stars}}';
    expect(fillText(text, { price: 0 }, 'en')).toBe('free');
    expect(fillText(text, { price: 1 }, 'en')).toBe('costs one star');
    expect(fillText(text, { price: 8 }, 'en')).toBe('costs 8 stars');
    // Turkish has one form for every number when a number stands in front.
    expect(fillText('{count, plural, other {# yıldız}}', { count: 1 }, 'tr')).toBe('1 yıldız');
    // A language tag nobody knows, and a value that is no number.
    expect(fillText('{count, plural, one {# day} other {# days}}', { count: 1 }, 'not a language')).toBe('1 days');
    expect(fillText('{count, plural, one {# day} other {# days}}', { count: 'x' }, 'en')).toMatch(/^\{count, plural/);
  });

  it('fills two plurals and plain values in one text', () => {
    const text =
      '{key}: {count, plural, one {# keystroke} other {# keystrokes}}, taken back {undone, plural, one {once} other {# times}}';
    expect(fillText(text, { key: 'A', count: 1, undone: 4 }, 'en')).toBe('A: 1 keystroke, taken back 4 times');
    expect(fillText(text, { key: 'A', count: 12, undone: 1 }, 'en')).toBe('A: 12 keystrokes, taken back once');
  });

  it('names what it asks for, so that two languages can be compared', () => {
    expect(textNames('{name} ({stars, plural, one {# star} other {# stars}})')).toEqual(['name', 'stars']);
    expect(textNames('{used} of {total} min')).toEqual(['total', 'used']);
    expect(textNames('no names')).toEqual([]);
  });
});
