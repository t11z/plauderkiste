import type { Scene } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';
import {
  applyHardRules,
  CATCHPHRASE_REST,
  cutAtSentence,
  hasCatchphrase,
  hasContactDetail,
  limitCatchphrases,
  plainText,
  QUIET_LINES_PER_CHARACTER,
  quietCharacter,
  restedCharacters,
  withoutCatchphrase,
} from '../src/engine/rules.ts';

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

  it('leaves a text alone that overshoots the limit of the reading level by a few words', () => {
    // 126 characters at a limit of 110: the next speaker counts the hours of the afternoon in it.
    const text =
      'Ja, auf vielen Inseln! Einmal lag ich drei Tage auf einer Palme, weil mein Boot weg war. Ein Nachmittag reichte mir sonst aus.';
    expect(text).toHaveLength(126);
    const spoken = (level: 1 | 2 | 3) =>
      check(scene({ bubbles: [{ speaker: 'bolle', text, to: null }] }), level)?.bubbles[0]?.text;
    expect(spoken(2)).toBe(text);
    expect(spoken(1)).toBe('Ja, auf vielen Inseln! Einmal lag ich drei Tage auf einer Palme, weil mein Boot weg war.');
  });

  it('cuts at a quarter over the limit of the reading level, and never above what a bubble holds', () => {
    const text = 'wort '.repeat(60).trim();
    for (const [level, most] of [
      [1, 100],
      [2, 137],
      [3, 140],
    ] as const) {
      const spoken = check(scene({ bubbles: [{ speaker: 'bolle', text, to: null }] }), level)?.bubbles[0]?.text ?? '';
      expect(spoken.length).toBeLessThanOrEqual(most);
      expect(spoken.length).toBeGreaterThan(most - 6);
    }
  });

  it('does not leave an interjection alone when the sentence behind it is too long', () => {
    const text =
      'Hm. Das klingt so schwer wie ein Teig, der viel zu lange in der kalten Kammer gelegen hat und nun hart ist.';
    const cut = cutAtSentence(text, 80);
    expect(cut).toBe('Hm. Das klingt so schwer wie ein Teig, der viel zu lange in der kalten Kammer…');
    expect(cut.length).toBeLessThanOrEqual(80);
    // Three words are a line of their own.
    expect(cutAtSentence(`Oh nein, Kim. ${text.slice(4)}`, 80)).toBe('Oh nein, Kim.');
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

  it('passes on what the director says about a quest, for the room to weigh', () => {
    expect(check(scene({ quest: { state: 'offered', contributionCounts: true } }))?.quest).toEqual({
      state: 'offered',
      contributionCounts: true,
    });
  });

  it('reads a statement about a quest that is no statement as none', () => {
    const odd = { state: 'won', contributionCounts: 'yes' } as unknown as Scene['quest'];
    expect(check(scene({ quest: odd }))?.quest).toEqual({ state: 'none', contributionCounts: false });
  });
});

describe('catchphrases', () => {
  const phrases = new Map<string, readonly string[]>([
    ['bolle', []],
    ['pixel', ['Piep']],
    ['flora', ['Aha']],
    ['knurr', ['Potz Fischgräte', 'Bei meinem Dreispitz']],
    ['mimi', ['Ähm']],
  ]);
  const said = (author: string, text: string) => ({ author, text });
  const bubble = (speaker: string, text: string) => ({ speaker, text, to: null });

  it('are found as words of their own, in any case and anywhere in a line', () => {
    expect(hasCatchphrase('Piep! Ich zähle.', ['Piep'])).toBe(true);
    expect(hasCatchphrase('Mein Motor macht piep.', ['Piep'])).toBe(true);
    expect(hasCatchphrase('Der Piepmatz singt.', ['Piep'])).toBe(false);
    expect(hasCatchphrase('Ich bin ein Lumpensammler.', ['Um'])).toBe(false);
    expect(hasCatchphrase('Oho, bei meinem Dreispitz!', ['Potz Fischgräte', 'Bei meinem Dreispitz'])).toBe(true);
    expect(hasCatchphrase('Piep!', [])).toBe(false);
  });

  it('are taken from the opening of a sentence, which then begins with what follows', () => {
    const cut = (text: string, own: string[]) => withoutCatchphrase(text, own, 'de');
    expect(cut('Piep! ich habe 12 Schrauben gezählt.', ['Piep'])).toBe('Ich habe 12 Schrauben gezählt.');
    expect(cut('Ähm ... ich glaube schon.', ['Ähm'])).toBe('Ich glaube schon.');
    expect(cut('Potz Fischgräte, das war knapp!', ['Potz Fischgräte'])).toBe('Das war knapp!');
    expect(cut('Hallo, Kim! Piep! Ich zähle gern.', ['Piep'])).toBe('Hallo, Kim! Ich zähle gern.');
    expect(cut('Piep piep! 7 mal 3 ist 21.', ['Piep'])).toBe('7 mal 3 ist 21.');
    expect(cut('Das war lustig. Piep!', ['Piep'])).toBe('Das war lustig.');
    expect(withoutCatchphrase('Bip! iyi fikir.', ['Bip'], 'tr')).toBe('İyi fikir.');
  });

  it('take the Spanish opening mark along where they close it, and leave it where the sentence runs on', () => {
    const cut = (text: string, own: string[]) => withoutCatchphrase(text, own, 'es');
    expect(cut('¡Bip! Conté 3 buenas ideas.', ['Bip'])).toBe('Conté 3 buenas ideas.');
    expect(cut('¡Ajá, ya entiendo!', ['Ajá'])).toBe('¡Ya entiendo!');
    expect(cut('Hola, Kim. ¡Bip, bip! ¿Qué mides hoy?', ['Bip'])).toBe('Hola, Kim. ¿Qué mides hoy?');
    expect(cut('¿Recibido? Entonces despegamos.', ['Recibido'])).toBe('Entonces despegamos.');
    expect(cut('¡Bip!', ['Bip'])).toBe('¡Bip!');
  });

  it('stay where cutting would break the sentence, and in a line that is nothing else', () => {
    expect(withoutCatchphrase('Mein Motor macht Piep, wenn ich lache.', ['Piep'], 'de')).toBe(
      'Mein Motor macht Piep, wenn ich lache.',
    );
    expect(withoutCatchphrase('Piep!', ['Piep'], 'de')).toBe('Piep!');
    expect(withoutCatchphrase('Kuchen ist fertig.', [], 'de')).toBe('Kuchen ist fertig.');
  });

  it(`are allowed again after ${CATCHPHRASE_REST} lines of the character without one`, () => {
    const history = [
      said('pixel', 'Piep! Hallo.'),
      said('flora', 'Schau, ein Käfer.'),
      said('child', 'Piep'),
      said('pixel', 'Ich zähle Wolken.'),
    ];
    expect([...restedCharacters(phrases, history)].sort()).toEqual(['flora', 'knurr', 'mimi']);
    expect(restedCharacters(phrases, [...history, said('pixel', 'Es sind 7.')]).has('pixel')).toBe(true);
    expect(restedCharacters(phrases, []).has('bolle')).toBe(false);
  });

  it('are kept in one bubble of a scene at most, and only for a character that has rested', () => {
    const rules = { phrases, rested: new Set(['flora', 'mimi']), locale: 'de' };
    const result = limitCatchphrases(
      [
        bubble('pixel', 'Piep! Ich habe gezählt.'),
        bubble('flora', 'Aha! Ein Käfer.'),
        bubble('mimi', 'Ähm ... der ist aber klein.'),
        bubble('bolle', 'Aha, der mag Kuchen.'),
      ],
      rules,
    );
    expect(result.bubbles.map((entry) => entry.text)).toEqual([
      'Ich habe gezählt.',
      'Aha! Ein Käfer.',
      'Der ist aber klein.',
      'Aha, der mag Kuchen.',
    ]);
    expect(result.cut).toBe(2);
  });

  it('do not count as cut where nothing could be taken out', () => {
    const rules = { phrases, rested: new Set<string>(), locale: 'de' };
    const lines = [bubble('pixel', 'Piep!'), bubble('pixel', 'Ich mache gern Piep beim Zählen.')];
    expect(limitCatchphrases(lines, rules)).toEqual({ bubbles: lines, cut: 0 });
  });
});

describe('a quiet character', () => {
  const room = ['bolle', 'pixel', 'flora'];
  const span = room.length * QUIET_LINES_PER_CHARACTER;
  const lines = (...authors: string[]) => authors.map((author) => ({ author }));

  it('is whoever has no line among the last lines of the characters, two per character in the room', () => {
    const history = lines('flora', 'child', 'bolle', 'pixel', 'child', 'bolle', 'pixel', 'bolle', 'child', 'pixel');
    // Six lines of characters since Flora spoke: she is quiet now, and was not one line earlier.
    expect(history.filter((message) => message.author !== 'child').slice(-span)).toHaveLength(span);
    expect(quietCharacter(room, history)).toBe('flora');
    expect(quietCharacter(room, history.slice(0, -1))).toBeNull();
    expect(quietCharacter(room, [...history, { author: 'flora' }])).toBeNull();
  });

  it('is the one that has been silent for the longest time when several are quiet', () => {
    const sevenOfBolle = lines('pixel', 'flora', ...Array.from({ length: 7 }, () => 'bolle'));
    expect(quietCharacter(room, sevenOfBolle)).toBe('pixel');
    // A character without any line has been silent since before the first one.
    expect(
      quietCharacter([...room, 'mimi'], lines('pixel', 'flora', ...Array.from({ length: 8 }, () => 'bolle'))),
    ).toBe('mimi');
  });

  it('is nobody while the characters have said too little to tell', () => {
    expect(quietCharacter(room, [])).toBeNull();
    expect(
      quietCharacter(room, lines('bolle', 'child', 'bolle', 'child', 'child', 'bolle', 'bolle', 'bolle')),
    ).toBeNull();
    // Lines of the child and of characters that have left do not make anyone present.
    expect(quietCharacter(room, lines('knurr', 'knurr', 'knurr', 'bolle', 'pixel', 'bolle'))).toBe('flora');
  });
});
