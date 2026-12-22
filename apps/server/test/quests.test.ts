import { LANGUAGES, QUEST_TYPES } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';
import { loadContent, offerBubbles, personaName, type Quest } from '../src/content.ts';
import {
  countChars,
  type DrawContext,
  drawQuest,
  EXACT_ATTEMPTS,
  editDistance,
  eligible,
  hostFor,
  judgeAnswer,
  judgeExact,
  judgeMessage,
  judgeScene,
  MAX_CHAPTERS,
  MISSES,
  missed,
  OFFER_TRIES,
  OFFER_WAIT,
  offered,
  ownLevel,
  PRACTICE_WEIGHT,
  pickLetter,
  prepare,
  type QuestCue,
  type QuestRun,
  questBlock,
  runTexts,
  starsForAmount,
  targetAccuracy,
  WEAK_LETTER_WEIGHT,
  weight,
} from '../src/engine/quests.ts';
import { CONTENT_DIR } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const DAY = 24 * 60 * 60_000;
/** A Monday afternoon by the clock of the machine, so that the tests hold in every time zone. */
const MONDAY = new Date(2026, 0, 5, 15).getTime();

function quest(id: string): Quest {
  const found = content.quests.get(id);
  if (!found) throw new Error(`No quest "${id}".`);
  return found;
}

function people(...ids: string[]) {
  return ids.map((id) => {
    const persona = content.personas.get(id);
    if (!persona) throw new Error(`No persona "${id}".`);
    return persona;
  });
}

const STARTERS = people('bolle', 'pixel', 'flora', 'knurr', 'mimi');

function context(changes: Partial<DrawContext> = {}): DrawContext {
  return {
    cast: STARTERS,
    typesOff: [],
    placeQuests: [],
    now: MONDAY,
    sessionAge: 0,
    facts: 0,
    last: new Map(),
    due: new Set(),
    practice: new Set(),
    ...changes,
  };
}

function run(changes: Partial<QuestRun> = {}): QuestRun {
  return {
    id: 'run-1',
    childId: 'child-1',
    sessionId: 'session-1',
    quest: 'school-day',
    host: 'bolle',
    state: 'active',
    params: {},
    contributions: 0,
    chars: 0,
    attempts: 0,
    score: 0,
    misses: 0,
    stars: null,
    due: false,
    drawnAt: MONDAY,
    endedAt: null,
    ...changes,
  };
}

describe('the catalogue', () => {
  const quests = [...content.quests.values()];

  it('has the 25 quests of Appendix A, numbered in order, of all six kinds', () => {
    expect(quests.map((entry) => entry.number)).toEqual(Array.from({ length: 25 }, (_, index) => index + 1));
    expect(new Set(quests.map((entry) => entry.type))).toEqual(new Set(QUEST_TYPES));
  });

  it('is written in every play language', () => {
    for (const entry of quests) expect(Object.keys(entry.texts).sort(), entry.id).toEqual([...LANGUAGES].sort());
  });

  it('gives every quest with words to type several of them, each short enough for one bubble', () => {
    const exact = quests.filter((entry) => entry.mechanic === 'exact');
    expect(exact.map((entry) => entry.id)).toEqual(['magic-spell', 'tongue-twister']);
    for (const entry of exact) {
      for (const text of Object.values(entry.texts)) {
        expect(text.targets.length, entry.id).toBeGreaterThanOrEqual(3);
        for (const target of text.targets) {
          expect(target.length, target).toBeLessThanOrEqual(80);
          expect(judgeExact(target, target)).toBe('exact');
        }
      }
    }
  });

  it('gives every quest with questions more of them than a run asks, each with an answer that counts', () => {
    const rounds = quests.filter((entry) => entry.mechanic === 'rounds');
    expect(rounds.map((entry) => entry.id)).toEqual(['riddle-time', 'number-robot']);
    for (const entry of rounds) {
      for (const text of Object.values(entry.texts)) {
        expect(text.rounds.length, entry.id).toBeGreaterThan(entry.contributions);
        for (const round of text.rounds) {
          for (const answer of round.a) expect(judgeAnswer(round.a, answer), `${round.q} ${answer}`).toBe(true);
          // No answer is given away by its own question.
          expect(judgeAnswer(round.a, round.q), round.q).toBe(false);
        }
      }
    }
  });

  it('fills every placeholder it uses', () => {
    for (const entry of quests) {
      for (const [language, text] of Object.entries(entry.texts)) {
        const all = [text.offer, text.offerNext ?? '', text.direction].join(' ');
        const used = new Set([...all.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
        const where = `${entry.id} ${language}`;
        for (const name of used) expect(['variant', 'host', 'traveller'], where).toContain(name);
        expect(used.has('variant'), where).toBe(text.variants.length > 0);
        if (used.has('traveller')) expect(entry.days, where).toBe('bottle');
      }
    }
  });

  it('words every offer so that it can be said in two bubbles a slow reader takes in', () => {
    for (const entry of quests) {
      for (const language of LANGUAGES) {
        const text = entry.texts[language];
        // The longest name a character has in this language: "Capitaine Knurr", "Капитан Кнурр".
        const longest = [...content.personas.values()]
          .map((persona) => personaName(persona, language))
          .reduce((a, b) => (b.length > a.length ? b : a));
        for (const offer of [text.offer, text.offerNext ?? text.offer]) {
          for (const variant of text.variants.length > 0 ? text.variants : ['']) {
            const said = offer
              .replaceAll('{variant}', variant)
              .replaceAll('{host}', longest)
              .replaceAll('{traveller}', longest);
            const bubbles = offerBubbles(said);
            expect(bubbles.length, `${entry.id} ${language}: ${said}`).toBeLessThanOrEqual(2);
            for (const bubble of bubbles) expect(bubble.length, bubble).toBeLessThanOrEqual(80);
            // Nothing is lost on the way: the bubbles are the offer.
            expect(bubbles.join(' ')).toBe(said);
          }
        }
      }
    }
  });

  it('packs an offer into bubbles by whole sentences', () => {
    expect(offerBubbles('Shall we play?')).toEqual(['Shall we play?']);
    expect(offerBubbles('I have an idea! Shall we play?')).toEqual(['I have an idea! Shall we play?']);
    expect(
      offerBubbles(
        'I have found an old treasure chest! It only opens when someone types the magic spell exactly right. Will you try?',
      ),
    ).toEqual([
      'I have found an old treasure chest!',
      'It only opens when someone types the magic spell exactly right. Will you try?',
    ]);
    // A dot inside a number ends no sentence, and nothing of the offer is lost.
    expect(offerBubbles('It costs 3.50 marbles... Shall we count them?')).toEqual([
      'It costs 3.50 marbles... Shall we count them?',
    ]);
    expect(offerBubbles('No full stop')).toEqual(['No full stop']);
  });

  it('names hosts that exist, at least one per bound quest among the characters that ship', () => {
    for (const entry of quests) {
      if (entry.host.length === 0) continue;
      expect(
        entry.host.some((id) => content.personas.has(id)),
        entry.id,
      ).toBe(true);
    }
  });
});

describe('what the child typed', () => {
  it('is counted without doubled spaces, and a key held down or mashed does not add up', () => {
    expect(countChars('  Hallo   Welt ')).toBe(10);
    expect(countChars('aaaaaaaaaaaa')).toBe(2);
    expect(countChars('AaAaAa')).toBe(2);
    expect(countChars('ok!!!!!!')).toBe(4);
    expect(countChars('hahaha')).toBe(6);
    // The Turkish capital İ is one letter, also when it is held down.
    expect(countChars('İyi')).toBe(3);
    expect(countChars('İİİİİİ')).toBe(2);
    expect(countChars('')).toBe(0);
  });
});

describe('the yardstick of the stars', () => {
  it('starts by reading level until three quests are completed', () => {
    expect(ownLevel([], 1)).toBe(0.6);
    expect(ownLevel([], 2)).toBe(1);
    expect(ownLevel([2, 2], 3)).toBe(1.5);
  });

  it("is then the median of the child's own last ten quests, and never sinks below a floor", () => {
    expect(ownLevel([0.5, 2, 1], 2)).toBe(1);
    expect(ownLevel([1, 2, 3, 4], 2)).toBe(2.5);
    // Only the newest ten count: the two large ones at the start are too old.
    expect(ownLevel([9, 9, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2], 2)).toBe(1.5);
    expect(ownLevel([0.1, 0.1, 0.1], 2)).toBe(0.3);
  });

  it('gives one star for completing, two from 80 percent of the usual amount and three from 120', () => {
    expect(starsForAmount(0, 120, 1)).toBe(1);
    expect(starsForAmount(95, 120, 1)).toBe(1);
    expect(starsForAmount(96, 120, 1)).toBe(2);
    expect(starsForAmount(143, 120, 1)).toBe(2);
    expect(starsForAmount(144, 120, 1)).toBe(3);
    // The same amount is worth more to a child that usually types less.
    expect(starsForAmount(72, 120, 0.5)).toBe(3);
    expect(starsForAmount(72, 120, 1.5)).toBe(1);
  });
});

describe('words to type', () => {
  const spell = 'Abrakadabra, Deckel, spring auf!';

  it('measures how far two texts are apart', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('abc', '')).toBe(3);
    expect(editDistance('Kiste', 'Kiste')).toBe(0);
  });

  it('are exact with every letter, capital and mark, whatever quotes or spaces the keyboard made of them', () => {
    expect(judgeExact(spell, spell)).toBe('exact');
    expect(judgeExact(spell, '  Abrakadabra,  Deckel, spring auf! ')).toBe('exact');
    expect(judgeExact("Potz Blitz, 's ist offen!", 'Potz Blitz, ’s ist offen!')).toBe('exact');
    // French sets a space before the exclamation mark and the colon. A child may type it or not.
    const french = 'Un, deux, trois\u00a0: coffre, ouvre-toi\u00a0!';
    expect(judgeExact(french, 'Un, deux, trois: coffre, ouvre-toi!')).toBe('exact');
    expect(judgeExact(french, 'Un, deux, trois : coffre, ouvre-toi !')).toBe('exact');
    expect(judgeExact(french, 'Un, deux, trois coffre, ouvre-toi')).toBe('close');
    // The mark Spanish opens an exclamation with may be typed or left out: not every keyboard has it.
    const spanish = 'Uno, dos, tres: ¡cofre, ábrete otra vez!';
    expect(judgeExact(spanish, 'Uno, dos, tres: cofre, ábrete otra vez!')).toBe('exact');
    expect(judgeExact(spanish, 'Uno, dos, tres: ¡cofre, ábrete otra vez!')).toBe('exact');
    expect(judgeExact(spanish, 'Uno, dos, tres: cofre, abrete otra vez')).toBe('close');
  });

  it('are close with other capitals or punctuation, or with a slip or two', () => {
    expect(judgeExact(spell, 'abrakadabra deckel spring auf')).toBe('close');
    expect(judgeExact(spell, 'Abrakadabra, Deckel, spring auf')).toBe('close');
    expect(judgeExact(spell, 'Abrakadabra, Dekel, sprin auf!')).toBe('close');
  });

  it('are off when it was a try that is further away, and something else when it was none', () => {
    expect(judgeExact(spell, 'Abrakadaba Dekel sprin af')).toBe('off');
    expect(judgeExact(spell, 'Ich mag Pizza')).toBe('other');
    expect(judgeExact(spell, 'ok')).toBe('other');
  });
});

describe('how far a try is from its words', () => {
  const spell = 'Abrakadabra, Deckel, spring auf!';

  it('counts the characters there were to type and the ones that differ', () => {
    expect(targetAccuracy(spell, spell)).toEqual({ chars: [...spell].length, errors: 0 });
    expect(targetAccuracy(spell, 'Abrakadabra, Dekel, sprin auf!')).toEqual({ chars: [...spell].length, errors: 2 });
    // Capitals and marks are part of what there was to type.
    expect(targetAccuracy(spell, 'abrakadabra deckel spring auf').errors).toBe(5);
  });

  it('sees the same key in whatever quotes or spaces the keyboard made of it', () => {
    expect(targetAccuracy("Potz Blitz, 's ist offen!", '  Potz  Blitz, ’s ist offen! ').errors).toBe(0);
  });

  it('never counts more errors than there were characters', () => {
    expect(targetAccuracy('Hokus', 'Das ist aber ein ganz anderer und viel längerer Satz')).toEqual({
      chars: 5,
      errors: 5,
    });
  });
});

describe('answers to questions', () => {
  it('count whatever capitals and words stand around them', () => {
    expect(judgeAnswer(['Kamm', 'Säge'], 'ein Kamm!')).toBe(true);
    expect(judgeAnswer(['Kamm', 'Säge'], 'Ist es eine SÄGE?')).toBe(true);
    expect(judgeAnswer(['der Mond'], 'ich glaube der Mond ist es')).toBe(true);
    expect(judgeAnswer(['Kamm'], 'eine Bürste')).toBe(false);
  });

  it('allow a slip in a longer word, because the child learns to type and not to spell', () => {
    expect(judgeAnswer(['Handtuch'], 'Handtuc')).toBe(true);
    expect(judgeAnswer(['Reißverschluss'], 'Reisverschlus')).toBe(true);
    expect(judgeAnswer(['Handtuch'], 'Handschuh')).toBe(false);
    // A short word has to be the word.
    expect(judgeAnswer(['Kamm'], 'Kam')).toBe(false);
  });

  it('take a number only as that number', () => {
    expect(judgeAnswer(['7', 'sieben'], 'es sind 7')).toBe(true);
    expect(judgeAnswer(['7', 'sieben'], 'siben')).toBe(true);
    expect(judgeAnswer(['7', 'sieben'], '17')).toBe(false);
    expect(judgeAnswer(['7', 'sieben'], '8')).toBe(false);
  });

  it('take the Turkish i with and without its dot, small or capital, as one letter', () => {
    expect(judgeAnswer(['yıldız'], 'YILDIZ')).toBe(true);
    expect(judgeAnswer(['yıldız'], 'yildiz')).toBe(true);
    expect(judgeAnswer(['incir'], 'İncir')).toBe(true);
    expect(judgeAnswer(['altı'], 'ALTI')).toBe(true);
    expect(judgeAnswer(['on iki'], 'ON İKİ')).toBe(true);
    expect(judgeAnswer(['altı'], 'yedi')).toBe(false);
    expect(judgeExact('Kırk küp, kırkının da kulpu kırık küp.', 'KIRK KÜP, KIRKININ DA KULPU KIRIK KÜP.')).toBe(
      'close',
    );
  });

  it('take Cyrillic words like any others', () => {
    expect(judgeAnswer(['ёлка', 'елка'], 'Это Елка!')).toBe(true);
    expect(judgeAnswer(['капуста'], 'КАПУСТА')).toBe(true);
    expect(judgeAnswer(['капуста'], 'копуста')).toBe(true);
    expect(judgeAnswer(['20', 'двадцать'], 'двенадцать')).toBe(false);
  });
});

describe('which quests can be drawn', () => {
  it('leaves out the kinds the parents switched off', () => {
    expect(eligible(quest('what-if'), context())).toBe(true);
    expect(eligible(quest('what-if'), context({ typesOff: ['inventing'] }))).toBe(false);
  });

  it('keeps to the times a quest insists on', () => {
    const school = quest('school-day');
    expect(eligible(school, context())).toBe(true);
    expect(eligible(school, context({ now: new Date(2026, 0, 5, 9).getTime() }))).toBe(false);
    expect(eligible(school, context({ now: new Date(2026, 0, 10, 15).getTime() }))).toBe(false);
    // The weekend is asked about on Sunday and Monday.
    expect(eligible(quest('weekend'), context())).toBe(true);
    expect(eligible(quest('weekend'), context({ now: MONDAY + 2 * DAY }))).toBe(false);
  });

  it('needs the host in the room, enough characters, or something to ask about', () => {
    expect(eligible(quest('dream-catcher'), context())).toBe(true);
    expect(eligible(quest('dream-catcher'), context({ cast: people('bolle', 'pixel', 'flora') }))).toBe(false);
    expect(eligible(quest('message-in-a-bottle'), context({ cast: people('bolle', 'pixel', 'flora') }))).toBe(false);
    expect(eligible(quest('reporter-flora'), context())).toBe(false);
    expect(eligible(quest('reporter-flora'), context({ facts: 2 }))).toBe(true);
  });

  it('lets a quest rest for three days after a no, and for the day after it was completed', () => {
    const last = (state: 'declined' | 'ignored' | 'completed', ago: number) =>
      context({ last: new Map([['what-if', { state, at: MONDAY - ago }]]) });
    expect(eligible(quest('what-if'), last('declined', 2 * DAY))).toBe(false);
    expect(eligible(quest('what-if'), last('ignored', 2 * DAY))).toBe(false);
    expect(eligible(quest('what-if'), last('declined', 3 * DAY))).toBe(true);
    expect(eligible(quest('what-if'), last('completed', 60 * 60_000))).toBe(false);
    expect(eligible(quest('what-if'), last('completed', DAY))).toBe(true);
  });

  it('sends no second letter while the first one waits for its answer', () => {
    expect(eligible(quest('message-in-a-bottle'), context())).toBe(true);
    expect(eligible(quest('message-in-a-bottle'), context({ due: new Set(['message-in-a-bottle']) }))).toBe(false);
  });
});

describe('how likely a quest is drawn', () => {
  const whatIf = quest('what-if');

  it('favours what is new, what a character in the room likes to offer and what fits the place', () => {
    // Never played doubles, and Knurr is in the room.
    expect(weight(whatIf, context())).toBe(3);
    expect(weight(whatIf, context({ cast: people('bolle', 'pixel', 'flora') }))).toBe(2);
    expect(weight(whatIf, context({ placeQuests: ['what-if'] }))).toBe(6);
  });

  it('holds back what was completed days ago, and brings back what has not been played for a long time', () => {
    const last = (ago: number) =>
      context({ last: new Map([['what-if', { state: 'completed' as const, at: MONDAY - ago }]]) });
    expect(weight(whatIf, last(DAY))).toBeCloseTo(0.45);
    expect(weight(whatIf, last(5 * DAY))).toBe(1.5);
    expect(weight(whatIf, last(20 * DAY))).toBe(2.25);
  });

  it('goes by the clock and by how long the session has run', () => {
    const dreams = quest('dream-catcher');
    expect(weight(dreams, context({ now: new Date(2026, 0, 5, 9).getTime() }))).toBe(4);
    expect(weight(dreams, context())).toBeCloseTo(0.6);
    const good = quest('three-good-things');
    expect(weight(good, context())).toBe(1);
    expect(weight(good, context({ sessionAge: 10 * 60_000 }))).toBe(6);
  });

  it('brings a story that is to be continued back before anything new', () => {
    const story = quest('to-be-continued');
    const yesterday = new Map([['to-be-continued', { state: 'completed' as const, at: MONDAY - DAY }]]);
    expect(weight(story, context({ last: yesterday }))).toBeCloseTo(0.3);
    expect(weight(story, context({ last: yesterday, due: new Set(['to-be-continued']) }))).toBeCloseTo(1.8);
  });

  it('offers what the typing measurement sees room for twice as often, and once however much fits', () => {
    expect(weight(quest('naming'), context())).toBe(2);
    expect(weight(quest('naming'), context({ practice: new Set(['capitals']) }))).toBe(2 * PRACTICE_WEIGHT);
    expect(weight(quest('naming'), context({ practice: new Set(['number-row']) }))).toBe(2);
    const usual = weight(quest('school-day'), context());
    expect(weight(quest('school-day'), context({ practice: new Set(['volume', 'flow']) }))).toBe(
      usual * PRACTICE_WEIGHT,
    );
    // It shifts the draw and never narrows it: every other quest can still come up.
    const pool = [quest('what-if'), quest('naming')];
    const practice = new Set(['capitals']);
    expect(drawQuest(pool, context({ practice }), () => 0)?.id).toBe('what-if');
    expect(drawQuest(pool, context({ practice }), () => 0.42)?.id).toBe('what-if');
    expect(drawQuest(pool, context({ practice }), () => 0.44)?.id).toBe('naming');
  });

  it('draws by weight, and nothing when nothing can be offered', () => {
    const pool = [quest('what-if'), quest('naming')];
    // what-if weighs 3 of 5 here: it is drawn for the first three fifths.
    expect(weight(quest('naming'), context())).toBe(2);
    expect(drawQuest(pool, context(), () => 0)?.id).toBe('what-if');
    expect(drawQuest(pool, context(), () => 0.59)?.id).toBe('what-if');
    expect(drawQuest(pool, context(), () => 0.61)?.id).toBe('naming');
    expect(drawQuest(pool, context(), () => 0.999)?.id).toBe('naming');
    expect(drawQuest(pool, context({ typesOff: ['inventing'] }), () => 0)).toBeNull();
  });
});

describe('the letter of a letter game', () => {
  const letters = ['A', 'B', 'C', 'D'];

  it('is any letter of the file for a child the measurement says nothing about', () => {
    expect(pickLetter(letters, [], 'en', () => 0)).toBe('A');
    expect(pickLetter(letters, [], 'en', () => 0.49)).toBe('B');
    expect(pickLetter(letters, [], 'en', () => 0.51)).toBe('C');
    expect(pickLetter(letters, [], 'en', () => 0.999)).toBe('D');
    expect(pickLetter([], ['a'], 'en', () => 0)).toBeUndefined();
  });

  it('is a letter the child is slow on four times as likely as another', () => {
    expect(WEAK_LETTER_WEIGHT).toBe(4);
    // A and B weigh one each, C four, D one: C takes the stretch from two to six sevenths.
    expect(pickLetter(letters, ['c'], 'en', () => 0)).toBe('A');
    expect(pickLetter(letters, ['c'], 'en', () => 1.9 / 7)).toBe('B');
    expect(pickLetter(letters, ['c'], 'en', () => 2.1 / 7)).toBe('C');
    expect(pickLetter(letters, ['c'], 'en', () => 5.9 / 7)).toBe('C');
    expect(pickLetter(letters, ['c'], 'en', () => 6.1 / 7)).toBe('D');
  });

  it('stays among the letters of the file, whatever the child is slow on', () => {
    for (const point of [0, 0.3, 0.6, 0.999])
      expect(pickLetter(letters, ['x', 'q'], 'en', () => point)).toBe(pickLetter(letters, [], 'en', () => point));
  });

  it('counts a capital for its small letter as the play language pairs them', () => {
    // Turkish: the small letter of İ is i, and the small letter of I is ı.
    expect(pickLetter(['A', 'İ'], ['i'], 'tr', () => 0.3)).toBe('İ');
    expect(pickLetter(['A', 'I'], ['i'], 'tr', () => 0.3)).toBe('A');
    expect(pickLetter(['A', 'I'], ['ı'], 'tr', () => 0.3)).toBe('I');
    expect(pickLetter(['А', 'Б'], ['б'], 'ru', () => 0.3)).toBe('Б');
  });

  it('goes into the letter hunt, and into no game whose variants are words', () => {
    const hunt = quest('letter-hunt');
    const huntText = hunt.texts.de;
    const rhyme = quest('rhyme-time');
    const rhymeText = rhyme.texts.de;
    const setting = { cast: STARTERS, host: 'bolle', chapter: 1, language: 'de' as const };
    expect(prepare(hunt, huntText, setting, () => 0.5).variant).toBe('M');
    // Eighteen letters, T the sixteenth: weighing four it takes the stretch that was W's.
    expect(prepare(hunt, huntText, { ...setting, weakLetters: ['t'] }, () => 0.9).variant).toBe('T');
    expect(prepare(hunt, huntText, setting, () => 0.9).variant).toBe('W');
    expect(prepare(rhyme, rhymeText, { ...setting, weakLetters: ['m', 'h'] }, () => 0).variant).toBe(
      prepare(rhyme, rhymeText, setting, () => 0).variant,
    );
  });
});

describe('who leads a quest', () => {
  it('is its host or a substitute, and nobody when neither is there', () => {
    expect(hostFor(quest('dream-catcher'), STARTERS, () => 0)).toBe('mimi');
    expect(hostFor(quest('dream-catcher'), people('bolle', 'pixel', 'flora'), () => 0)).toBeNull();
  });

  it('is otherwise a character that likes to offer it, then one whose kind of quest it is, then anyone', () => {
    expect(hostFor(quest('what-if'), STARTERS, () => 0)).toBe('knurr');
    // Telling suits Bolle, Flora and Mimi.
    expect(hostFor(quest('weekend'), STARTERS, () => 0)).toBe('bolle');
    expect(hostFor(quest('weekend'), STARTERS, () => 0.99)).toBe('mimi');
    // Nobody here is one for planning: anyone can offer it.
    expect(hostFor(quest('plan-a-party'), people('pixel', 'knurr', 'flora'), () => 0.5)).toBe('knurr');
  });
});

describe('what a run is given on its way', () => {
  const setting = { cast: STARTERS, host: 'bolle', chapter: 1, language: 'de' as const };
  const german = (id: string) => quest(id).texts.de;

  it('draws the variant, the words or the questions', () => {
    expect(prepare(quest('what-if'), german('what-if'), setting, () => 0)).toEqual({
      variant: german('what-if').variants[0],
    });
    expect(prepare(quest('magic-spell'), german('magic-spell'), setting, () => 0)).toEqual({
      target: 'Abrakadabra, Deckel, spring auf!',
    });
    const riddles = prepare(quest('riddle-time'), german('riddle-time'), setting, () => 0.5).rounds ?? [];
    expect(riddles).toHaveLength(3);
    expect(new Set(riddles.map((round) => round.q)).size).toBe(3);
  });

  it('sends the letter to somebody else than the one who suggests it, and numbers the chapter', () => {
    const bottle = prepare(quest('message-in-a-bottle'), german('message-in-a-bottle'), setting, () => 0);
    expect(bottle).toEqual({ traveller: 'pixel' });
    expect(prepare(quest('to-be-continued'), german('to-be-continued'), { ...setting, chapter: 3 }, () => 0)).toEqual({
      chapter: 3,
    });
  });

  it('fills the names and the variant into what the director reads', () => {
    const name = (id: string) => id.toUpperCase();
    const whatIf = runTexts(german('what-if'), { host: 'knurr', params: { variant: 'Du kannst fliegen.' } }, name);
    expect(whatIf.offer).toBe('Stell dir vor: Du kannst fliegen. Was würdest du als Erstes tun?');
    expect(whatIf.direction).toContain('Du kannst fliegen.');
    const bottle = runTexts(german('message-in-a-bottle'), { host: 'bolle', params: { traveller: 'pixel' } }, name);
    expect(bottle.offer).toContain('PIXEL bricht');
    expect(bottle.offer).not.toContain('{');
  });

  it('says which chapter of a story it is, and brings up a later one with other words', () => {
    const text = german('to-be-continued');
    const chapter = (number: number) => runTexts(text, { host: 'bolle', params: { chapter: number } }, (id) => id);
    expect(chapter(1).offer).toBe(text.offer);
    expect(chapter(1).direction).toContain('the first chapter');
    expect(chapter(2).offer).toBe(text.offerNext);
    expect(chapter(2).direction).toContain(`chapter 2 of at most ${MAX_CHAPTERS}`);
    expect(chapter(MAX_CHAPTERS).direction).toContain('the last one');
  });
});

describe('words the code compares', () => {
  const spell = quest('magic-spell');
  const target = 'Abrakadabra, Deckel, spring auf!';
  const typing = (changes: Partial<QuestRun> = {}) => run({ quest: 'magic-spell', params: { target }, ...changes });

  it('give three stars for the first try without a slip', () => {
    const step = judgeMessage(typing(), spell, target);
    expect(step.verdict).toEqual({ kind: 'words', result: 'exact', attempt: 1, completed: true });
    expect(step.stars).toBe(3);
    expect(step.roomLine).toBeNull();
    expect(step.run).toMatchObject({ attempts: 1, contributions: 1 });
  });

  it('are repeated by the room after a try that was not it, without quotes or anything else around them', () => {
    const step = judgeMessage(typing(), spell, 'Abrakadaba Dekel sprin af');
    expect(step.verdict).toEqual({ kind: 'words', result: 'off', attempt: 1, completed: false });
    expect(step.stars).toBeNull();
    expect(step.roomLine).toBe(target);
  });

  it('give two stars for a later exact try or for coming close, and one in any case', () => {
    expect(judgeMessage(typing({ attempts: 1 }), spell, target).stars).toBe(2);
    const close = judgeMessage(typing(), spell, 'abrakadabra deckel spring auf');
    expect(close.run.score).toBe(1);
    expect(close.stars).toBeNull();
    const third = judgeMessage({ ...close.run, attempts: EXACT_ATTEMPTS - 1 }, spell, 'Abrakadaba Dekel sprin af');
    expect(third.verdict).toMatchObject({ result: 'off', attempt: EXACT_ATTEMPTS, completed: true });
    expect(third.stars).toBe(2);
    expect(judgeMessage(typing({ attempts: EXACT_ATTEMPTS - 1 }), spell, 'Abrakadaba Dekel sprin af').stars).toBe(1);
  });

  it('do not count a message that is no try at them', () => {
    const before = typing({ attempts: 1 });
    const step = judgeMessage(before, spell, 'Was ist in der Kiste?');
    expect(step.verdict).toEqual({ kind: 'words', result: 'other', attempt: 1, completed: false });
    expect(step.run).toBe(before);
    expect(step.stars).toBeNull();
  });

  it('are not judged before the quest is under way, and never for a quest the director judges', () => {
    expect(judgeMessage(typing({ state: 'offered' }), spell, target).verdict).toBeNull();
    expect(judgeMessage(run(), quest('school-day'), 'Heute war Sport.').verdict).toBeNull();
  });
});

describe('questions the code checks', () => {
  const riddles = quest('riddle-time');
  const rounds = [
    { q: 'Was hat Zähne und beißt nicht?', a: ['Kamm'] },
    { q: 'Was zerbricht man vor dem Benutzen?', a: ['Ei'] },
    { q: 'Was wird beim Trocknen nass?', a: ['Handtuch'] },
  ];
  const asking = (changes: Partial<QuestRun> = {}) => run({ quest: 'riddle-time', params: { rounds }, ...changes });

  it('move on with a right answer, and the room asks the next one', () => {
    const step = judgeMessage(asking(), riddles, 'ein Kamm');
    expect(step.verdict).toEqual({
      kind: 'round',
      question: rounds[0]?.q,
      answer: 'Kamm',
      result: 'right',
      completed: false,
    });
    expect(step.run).toMatchObject({ contributions: 1, score: 1, attempts: 0 });
    expect(step.roomLine).toBe(rounds[1]?.q);
  });

  it('give a second guess, then the answer is told and the next question comes', () => {
    const first = judgeMessage(asking(), riddles, 'eine Gabel');
    expect(first.verdict).toMatchObject({ result: 'again', completed: false });
    expect(first.run).toMatchObject({ contributions: 0, attempts: 1 });
    expect(first.roomLine).toBeNull();
    const second = judgeMessage(first.run, riddles, 'ein Hai');
    expect(second.verdict).toMatchObject({ result: 'told', answer: 'Kamm' });
    expect(second.run).toMatchObject({ contributions: 1, score: 0, attempts: 0 });
    expect(second.roomLine).toBe(rounds[1]?.q);
  });

  it('are worth a star for every right answer, and one star for playing to the end', () => {
    const last = judgeMessage(asking({ contributions: 2, score: 2 }), riddles, 'Handtuch');
    expect(last.verdict).toMatchObject({ result: 'right', completed: true });
    expect(last.stars).toBe(3);
    expect(last.roomLine).toBeNull();
    const none = judgeMessage(asking({ contributions: 2, score: 0, attempts: 1 }), riddles, 'keine Ahnung');
    expect(none.verdict).toMatchObject({ result: 'told', completed: true });
    expect(none.stars).toBe(1);
  });
});

describe("a run and the director's word", () => {
  const school = quest('school-day');
  const says = (state: 'none' | 'offered' | 'active' | 'declined', contributionCounts = false) => ({
    state,
    contributionCounts,
  });

  it('is offered once the scene says so, which the child still has to see', () => {
    const turn = judgeScene(run({ state: 'drawn' }), school, says('offered'), 0);
    expect(turn).toMatchObject({ offering: true, ended: null, run: { state: 'drawn', attempts: 1 } });
    expect(offered(turn.run)).toMatchObject({ state: 'offered', attempts: 0, misses: 0 });
  });

  it('is dropped when the director found no room for the offer twice', () => {
    let current = run({ state: 'drawn' });
    for (let asked = 1; asked < OFFER_TRIES; asked++) {
      const turn = judgeScene(current, school, says('none'), 0);
      expect(turn.ended).toBeNull();
      current = turn.run;
    }
    expect(judgeScene(current, school, says('none'), 0).ended).toBe('dropped');
  });

  it('begins when the child takes the offer up, and a first contribution counts at once', () => {
    const plain = judgeScene(run({ state: 'offered' }), school, says('active'), 12);
    expect(plain.run).toMatchObject({ state: 'active', contributions: 0, chars: 0 });
    const eager = judgeScene(run({ state: 'offered' }), school, says('active', true), 40);
    expect(eager.run).toMatchObject({ state: 'active', contributions: 1, chars: 40 });
    expect(eager.completed).toBe(false);
  });

  it('has the room add the words or the first question when it begins', () => {
    const target = 'Abrakadabra, Deckel, spring auf!';
    const spell = judgeScene(run({ state: 'offered', params: { target } }), quest('magic-spell'), says('active'), 2);
    expect(spell).toMatchObject({ roomLine: target, run: { state: 'active', contributions: 0 } });
    const rounds = [{ q: 'Wie viele Beine hat eine Spinne?', a: ['8', 'acht'] }];
    const robot = judgeScene(run({ state: 'offered', params: { rounds } }), quest('number-robot'), says('active'), 2);
    expect(robot.roomLine).toBe('Wie viele Beine hat eine Spinne?');
  });

  it('ends with a no, and is taken as ignored after two messages about something else', () => {
    expect(judgeScene(run({ state: 'offered' }), school, says('declined'), 0).ended).toBe('declined');
    let current = run({ state: 'offered' });
    for (let message = 1; message < OFFER_WAIT; message++) {
      const turn = judgeScene(current, school, says('offered'), 0);
      expect(turn.ended).toBeNull();
      current = turn.run;
    }
    expect(judgeScene(current, school, says('none'), 0).ended).toBe('ignored');
  });

  it('is complete with the last contribution that counts, and carries what the child typed for it', () => {
    let current = run({ contributions: 1, chars: 40 });
    const second = judgeScene(current, school, says('active', true), 35);
    expect(second).toMatchObject({ completed: false, run: { contributions: 2, chars: 75 } });
    current = second.run;
    const third = judgeScene(current, school, says('active', true), 50);
    expect(third).toMatchObject({ completed: true, ended: null, run: { contributions: 3, chars: 125 } });
  });

  it('does not count what adds nothing, and ends when the child has moved on or says stop', () => {
    let current = run({ contributions: 1, chars: 40 });
    for (let message = 1; message < MISSES; message++) {
      const turn = judgeScene(current, school, says('active'), 300);
      expect(turn).toMatchObject({ ended: null, completed: false, run: { contributions: 1, chars: 40 } });
      current = turn.run;
    }
    expect(judgeScene(current, school, says('active'), 5).ended).toBe('ignored');
    // A contribution in between starts the count anew.
    expect(judgeScene(current, school, says('active', true), 5).run.misses).toBe(0);
    expect(judgeScene(run(), school, says('declined'), 0).ended).toBe('declined');
  });

  it('leaves words and answers to the code, and only hears a stop', () => {
    const typing = run({ quest: 'magic-spell', params: { target: 'Simsalabim!' }, attempts: 1 });
    expect(judgeScene(typing, quest('magic-spell'), says('active', true), 99).run).toBe(typing);
    expect(judgeScene(typing, quest('magic-spell'), says('declined'), 0).ended).toBe('declined');
  });

  it('counts messages that are no try at the words, and three in a row end it', () => {
    let current = run({ quest: 'magic-spell' });
    for (let message = 1; message < MISSES; message++) {
      const left = missed(current);
      expect(left.ended).toBeNull();
      current = left.run;
    }
    expect(missed(current).ended).toBe('ignored');
  });
});

describe('what the director reads about a quest', () => {
  const lead = { by: 'knurr', host: "Käpt'n Knurr", direction: 'Eine Schatzkiste geht nur auf, wenn …' };
  const block = (cue: QuestCue, maxBubbles = 3) => questBlock(cue, maxBubbles);

  it('asks whether there is room for the offer, which the room makes, and says what to return', () => {
    const text = block({ kind: 'offer', ...lead, offer: 'Versuchst du es?' });
    expect(text).toMatch(/^# Quest\n/);
    expect(text).toContain(`with this line: "Versuchst du es?"`);
    expect(text).toContain('return quest.state "offered". The room itself then adds the line');
    expect(text).toContain('Your scene answers what the child wrote, asks nothing and says nothing about a game.');
    expect(text).toContain('write at most 2 bubbles yourself');
    expect(text).toContain('return "none". Then the line is not said');
    // What the game would be is of no use before the child has taken it up.
    expect(text).not.toContain(lead.direction);
  });

  it('has the answer to an offer judged, and announces the line the room adds', () => {
    const text = block({ kind: 'offered', ...lead, offer: 'Versuchst du es?', adds: 'words', judged: true });
    expect(text).toContain('return quest.state "active"');
    expect(text).toContain('return "declined"');
    expect(text).toContain("the room itself adds one line right after your scene, spoken by Käpt'n Knurr");
    expect(text).toContain('the exact words to type');
    expect(text).toContain('write at most 2 bubbles yourself');
    // A beginner reads two bubbles a scene, and the line of the room is one of them.
    expect(block({ kind: 'offered', ...lead, offer: 'Na?', adds: 'question', judged: true }, 2)).toContain(
      'write at most one bubble yourself',
    );
    const quiet = block({ kind: 'offered', ...lead, offer: 'Versuchst du es?', adds: 'words', judged: false });
    expect(quiet).toContain('Nothing is judged in this scene');
    expect(quiet).toContain('nobody repeats the offer');
  });

  it('has a contribution judged, and says when the game is complete with it', () => {
    const middle = block({ kind: 'active', ...lead, done: 0, of: 3, judged: true });
    expect(middle).toContain('The child has made 0 of 3 contributions.');
    expect(middle).toContain('contributionCounts is true if it adds to the game in earnest');
    expect(middle).toContain('leads on to the next step');
    const last = block({ kind: 'active', ...lead, done: 2, of: 3, judged: true });
    expect(last).toContain('the game is complete with it');
    expect(last).toContain('The room shows the stars itself.');
  });

  it('tells how a try at the words went, and never asks the model to write them', () => {
    const words = { kind: 'words' as const, ...lead, target: 'Simsalabim, Kiste auf!', roomAdds: false };
    const exact = block({ ...words, verdict: { kind: 'words', result: 'exact', attempt: 1, completed: true } });
    expect(exact).toContain('exactly right, at the first go');
    expect(exact).toContain('Return quest.state "none"');
    const off = block({ ...words, verdict: { kind: 'words', result: 'off', attempt: 1, completed: false } });
    expect(off).toContain(`try 1 of ${EXACT_ATTEMPTS}`);
    expect(off).toContain('Nobody says what was wrong');
    expect(off).toContain('The room itself repeats the words');
    const open = block({ ...words, verdict: { kind: 'words', result: 'off', attempt: 3, completed: true } });
    expect(open).toContain('it works all the same');
    expect(open).toContain('nobody mentions a mistake');
    const other = block({ ...words, verdict: { kind: 'words', result: 'other', attempt: 1, completed: false } });
    expect(other).toContain('is not a try at the words');
    expect(block({ ...words, verdict: null })).toContain('Never write the words yourself');
    expect(block({ ...words, verdict: null, roomAdds: true })).toContain('The room itself adds the words');
  });

  it('tells how an answer went, with the question and the answer that counts', () => {
    const round = { kind: 'round' as const, ...lead, open: null, roomAdds: false };
    const verdict = { kind: 'round' as const, question: 'Was hat Zähne?', answer: 'Kamm', completed: false };
    const right = block({ ...round, verdict: { ...verdict, result: 'right' } });
    expect(right).toContain('The question was: "Was hat Zähne?" The answer that counts: "Kamm".');
    expect(right).toContain('The room itself adds the next question');
    expect(block({ ...round, verdict: { ...verdict, result: 'again' } })).toContain('says one true thing about "Kamm"');
    expect(block({ ...round, verdict: { ...verdict, result: 'told' } })).toContain('says the answer kindly');
    const done = block({ ...round, verdict: { ...verdict, result: 'right', completed: true } });
    expect(done).toContain('That was the last question');
    expect(done).toContain('Return quest.state "none"');
    const waiting = block({ ...round, open: 'Was hat Zähne?', verdict: null, roomAdds: true });
    expect(waiting).toContain('The question that is open: "Was hat Zähne?"');
    expect(waiting).toContain('The room itself asks the question right after your scene');
  });

  it('has the traveller answer a letter without making up what it said', () => {
    const text = block({ kind: 'answer', by: 'pixel', traveller: 'Pixel' });
    expect(text).toContain('Pixel is back and answers the letter');
    expect(text).toContain('makes up nothing the child is supposed to have written');
  });
});
