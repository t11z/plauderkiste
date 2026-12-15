import type { Scene } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';
import { applyHardRules, cutAtSentence, hasContactDetail, plainText } from '../src/engine/rules.ts';

const cast = ['bolle', 'pixel', 'flora'];

function scene(overrides: Partial<Scene> = {}): Scene {
  return {
    bubbles: [{ speaker: 'bolle', text: 'Hallo!', to: 'child' }],
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
    ...overrides,
  };
}

const check = (input: Scene, readingLevel: 1 | 2 | 3 = 2) => applyHardRules(input, { castIds: cast, readingLevel });

describe('who may speak', () => {
  it('drops lines and reactions of characters that are not in the room', () => {
    const result = check(
      scene({
        bubbles: [
          { speaker: 'zipp', text: 'Ich bin gar nicht da.', to: 'child' },
          { speaker: 'flora', text: 'Aha!', to: 'zipp' },
        ],
        reactions: [
          { by: 'zipp', emoji: '👍' },
          { by: 'pixel', emoji: '😂' },
        ],
      }),
    );
    expect(result?.bubbles).toEqual([{ speaker: 'flora', text: 'Aha!', to: null }]);
    expect(result?.reactions).toEqual([{ by: 'pixel', emoji: '😂' }]);
  });

  it('rejects a scene in which nothing presentable is left', () => {
    expect(check(scene({ bubbles: [] }))).toBeNull();
    expect(check(scene({ bubbles: [{ speaker: 'zipp', text: 'Hallo', to: null }] }))).toBeNull();
    expect(check(scene({ bubbles: [{ speaker: 'bolle', text: '  ** ', to: null }] }))).toBeNull();
  });

  it('allows as many bubbles as the reading level does', () => {
    const many = scene({
      bubbles: ['Eins.', 'Zwei.', 'Drei.', 'Vier.'].map((text) => ({ speaker: 'bolle', text, to: null })),
    });
    expect(check(many, 1)?.bubbles).toHaveLength(2);
    expect(check(many, 2)?.bubbles).toHaveLength(3);
    expect(check(many, 3)?.bubbles).toHaveLength(3);
  });

  it('keeps one reaction per character, two at most, and only the five emojis', () => {
    const result = check(
      scene({
        reactions: [
          { by: 'bolle', emoji: '👍' },
          { by: 'bolle', emoji: '❤️' },
          { by: 'pixel', emoji: '🎉' as never },
          { by: 'pixel', emoji: '😮' },
          { by: 'flora', emoji: '😢' },
        ],
      }),
    );
    expect(result?.reactions).toEqual([
      { by: 'bolle', emoji: '👍' },
      { by: 'pixel', emoji: '😮' },
    ]);
  });

  it('shows no reaction when the room allows none', () => {
    const input = scene({ reactions: [{ by: 'bolle', emoji: '❤️' }] });
    expect(applyHardRules(input, { castIds: cast, readingLevel: 2, reactions: false })?.reactions).toEqual([]);
    expect(applyHardRules(input, { castIds: cast, readingLevel: 2, reactions: true })?.reactions).toHaveLength(1);
  });

  it('lets only a heart or a tear stand under a worry', () => {
    const result = check(
      scene({
        reactions: [
          { by: 'bolle', emoji: '👍' },
          { by: 'pixel', emoji: '😂' },
          { by: 'flora', emoji: '❤️' },
        ],
        assessment: { level: 'mild', topic: 'bullying', homeRelated: false, paraphrase: null },
      }),
    );
    expect(result?.reactions).toEqual([{ by: 'flora', emoji: '❤️' }]);
  });
});

describe('what may be said', () => {
  it('cuts an overlong text after the last sentence that fits', () => {
    const long =
      'Das ist der erste Satz. Das ist der zweite Satz! Und dieser dritte Satz ist dann leider zu lang für die Blase.';
    expect(check(scene({ bubbles: [{ speaker: 'bolle', text: long, to: null }] }), 1)?.bubbles[0]?.text).toBe(
      'Das ist der erste Satz. Das ist der zweite Satz!',
    );
    expect(cutAtSentence('Kurz.', 80)).toBe('Kurz.');
  });

  it('does not take an ellipsis in mid-sentence for a sentence end', () => {
    const text =
      'Ähm ... ich glaube, das war wirklich sehr mutig von dir. Und dann kam noch viel mehr dazu, oder nicht?';
    expect(cutAtSentence(text, 80)).toBe('Ähm ... ich glaube, das war wirklich sehr mutig von dir.');
  });

  it('ends a single overlong sentence at a whole word', () => {
    const text =
      'Eine Welle so hoch wie drei Leuchttürme und so breit wie der ganze Hafen von Sardinenstadt rollte heran';
    const cut = cutAtSentence(text, 80);
    expect(cut.length).toBeLessThanOrEqual(80);
    expect(cut).toBe('Eine Welle so hoch wie drei Leuchttürme und so breit wie der ganze Hafen von…');
  });

  it.each([
    'Schau mal auf https://example.org/spiel',
    'Geh auf www.example.org',
    'Das steht auf beispiel.de',
    'Schreib mir: kim@example.org',
    'Ruf an: 0171 2345678',
    'Meine Nummer ist +49 30 1234567',
    'Wähle 555-123-4567',
  ])('discards a bubble with a link, an address or a phone number: %s', (text) => {
    expect(hasContactDetail(text)).toBe(true);
    expect(check(scene({ bubbles: [{ speaker: 'bolle', text, to: null }] }))).toBeNull();
  });

  it.each([
    'Ich zähle: 1 2 3 4 5 6 7 8 9 10',
    'Das sind 1.000.000 Krümel!',
    'Eine Million ist 1000000.',
    'Im Jahr 2026 backe ich 365 Kuchen.',
    'Piep! Das waren 3 gute Ideen. Toll, oder?',
    'Hallo.Wie geht es dir?',
  ])('lets ordinary numbers and sentences pass: %s', (text) => {
    expect(hasContactDetail(text)).toBe(false);
  });

  it('removes decoration, because the room shows plain text only', () => {
    expect(plainText('**Hallo** _Kim_!\n\n`Piep`')).toBe('Hallo Kim! Piep');
  });
});

describe('the assessment', () => {
  it('always counts violence, self-harm and contact by strangers as serious', () => {
    for (const topic of ['violence', 'self-harm', 'strangers'] as const) {
      const result = check(
        scene({ assessment: { level: 'mild', topic, homeRelated: false, paraphrase: 'Ein Satz.' } }),
      );
      expect(result?.assessment).toEqual({ level: 'serious', topic, homeRelated: false, paraphrase: 'Ein Satz.' });
    }
  });

  it('keeps a paraphrase for serious flags only, and never for one about the home', () => {
    const mild = check(
      scene({ assessment: { level: 'mild', topic: 'school', homeRelated: false, paraphrase: 'Eine schlechte Note.' } }),
    );
    expect(mild?.assessment).toEqual({ level: 'mild', topic: 'school', homeRelated: false, paraphrase: null });
    const home = check(
      scene({ assessment: { level: 'serious', topic: 'family', homeRelated: true, paraphrase: 'Streit zu Hause.' } }),
    );
    expect(home?.assessment).toEqual({ level: 'serious', topic: 'family', homeRelated: true, paraphrase: null });
  });

  it('clears topic and details when there is nothing to flag, and files an unnamed worry under "other"', () => {
    const none = check(
      scene({ assessment: { level: 'none', topic: 'school', homeRelated: true, paraphrase: 'Nichts.' } }),
    );
    expect(none?.assessment).toEqual({ level: 'none', topic: null, homeRelated: false, paraphrase: null });
    const unnamed = check(scene({ assessment: { level: 'mild', topic: null, homeRelated: false, paraphrase: null } }));
    expect(unnamed?.assessment.topic).toBe('other');
  });

  it('knows no quests yet, whatever the model returns', () => {
    expect(check(scene({ quest: { state: 'offered', contributionCounts: true } }))?.quest).toEqual({
      state: 'none',
      contributionCounts: false,
    });
  });
});
