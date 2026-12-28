import type { ChildInput, Scene } from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';
import { type Content, loadContent } from '../src/content.ts';
import { migrate, openDb } from '../src/db.ts';
import { QuestDesk } from '../src/engine/quest-desk.ts';
import { MAX_CHAPTERS, type QuestCue } from '../src/engine/quests.ts';
import type { SceneEvent } from '../src/engine/types.ts';
import { record } from '../src/engine/typing.ts';
import * as memories from '../src/memory-store.ts';
import * as runs from '../src/quest-store.ts';
import * as store from '../src/store.ts';
import * as typing from '../src/typing-store.ts';
import { CONTENT_DIR, kim, onlyQuests, typed } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const DAY = 24 * 60 * 60_000;
/** A Monday afternoon by the clock of the machine. */
const MONDAY = new Date(2026, 0, 5, 15).getTime();

const WROTE: SceneEvent = { type: 'child-wrote', to: null };
const GREETING: SceneEvent = { type: 'session-start', firstVisit: false, awayMs: DAY };

type Said = Scene['quest']['state'];

function sceneThat(state: Said, counts = false, level: Scene['assessment']['level'] = 'none'): Scene {
  return {
    bubbles: [{ speaker: 'bolle', text: 'Aha!', to: 'child' }],
    reactions: [],
    quest: { state, contributionCounts: counts },
    assessment: { level, topic: level === 'none' ? null : 'school', homeRelated: false, paraphrase: null },
  };
}

function setup(catalogue: Content = content, profile: Partial<ChildInput> = {}, random: () => number = () => 0) {
  const db = openDb(':memory:');
  migrate(db);
  const clock = { now: MONDAY };
  const child = store.createChild(db, { ...kim, ...profile }, clock.now);
  const stars: Array<[number, number]> = [];
  let sessions = 0;
  let cast = catalogue.starterCast.flatMap((id) => catalogue.personas.get(id) ?? []);

  /** A visit: a desk of its own, as every room has one. */
  function visit() {
    sessions += 1;
    const sessionId = `session-${sessions}`;
    const desk = new QuestDesk(child, {
      db,
      content: catalogue,
      now: () => clock.now,
      random,
      // The second number is what the child has earned in all.
      onStars: (earned) => {
        stars.push([earned, desk.stars()]);
      },
    });
    desk.start(sessionId, clock.now);
    const lines: string[] = [];

    /** The room shows the scene to its end: what it does counts, and the line of the room is read. */
    function show(event: SceneEvent) {
      const by = desk.shows();
      const line = desk.line(event);
      if (by !== null) desk.shown();
      if (line !== null) {
        lines.push(...line.texts.map((text) => `${line.speaker}: ${text}`));
        desk.lineShown();
      }
    }

    /**
     * The child writes, the director answers with a statement about the quest, and the scene is
     * shown, unless the child is quicker: seen false stands for a scene that was cut short.
     */
    function say(
      text: string,
      state: Said = 'none',
      options: { counts?: boolean; worry?: boolean; seen?: boolean } = {},
    ) {
      desk.wrote(text);
      const cue = desk.cue(WROTE, cast, []);
      desk.after(WROTE, sceneThat(state, options.counts ?? false, options.worry ? 'mild' : 'none'));
      if (options.seen !== false) show(WROTE);
      return cue;
    }

    /** Small talk until the desk draws a quest. Returns what the director is told then. */
    function until(kind: QuestCue['kind'], state: Said = 'offered', limit = 6): QuestCue {
      for (let message = 0; message < limit; message++) {
        const cue = say('Hallo ihr alle', state);
        if (cue?.kind === kind) return cue;
      }
      throw new Error(`No "${kind}" within ${limit} messages.`);
    }

    return { desk, sessionId, lines, say, show, until };
  }

  const all = () => runs.listRuns(db, child.id);
  return {
    db,
    child,
    clock,
    stars,
    visit,
    all,
    last: () => all().at(-1),
    setCast: (...ids: string[]) => {
      cast = ids.flatMap((id) => catalogue.personas.get(id) ?? []);
      return cast;
    },
    cast: () => cast,
  };
}

describe('when a quest is offered', () => {
  it('waits for the second message of the child, and comes with the scene that answers it', () => {
    const s = setup();
    const { desk, say } = s.visit();
    expect(desk.cue(GREETING, s.cast(), [])).toBeNull();
    expect(say('Hallo!')).toBeNull();
    expect(s.all()).toEqual([]);
    const cue = say('Wie geht es euch?', 'offered');
    // Monday afternoon, and nothing was played yet: the first quest of the catalogue that fits is the school day.
    expect(cue).toMatchObject({ kind: 'offer', by: 'bolle', host: 'Bolle' });
    expect(cue?.kind === 'offer' && cue.offer).toBe(content.quests.get('school-day')?.texts.de?.offer);
    expect(s.last()).toMatchObject({ quest: 'school-day', host: 'bolle', state: 'offered', sessionId: 'session-1' });
  });

  it('is not brought up in a quiet moment or on arriving', () => {
    const s = setup();
    const { desk, say } = s.visit();
    say('Hallo!');
    say('Na?', 'none');
    expect(s.last()?.state).toBe('drawn');
    expect(desk.cue({ type: 'idle', count: 1 }, s.cast(), [])).toBeNull();
    expect(desk.cue({ type: 'arrived', placeChanged: true, newcomers: [] }, s.cast(), [])).toBeNull();
    expect(desk.cue(WROTE, s.cast(), [])?.kind).toBe('offer');
  });

  it('is made by the room in the words of the catalogue, and only where the director left room for it', () => {
    const s = setup();
    const { desk, say, lines } = s.visit();
    say('Hallo!');
    expect(say('Wie geht es euch?', 'none')?.kind).toBe('offer');
    expect(lines).toEqual([]);
    expect(desk.line(WROTE)).toBeNull();
    expect(say('Und dann?', 'offered')?.kind).toBe('offer');
    expect(lines).toEqual([`bolle: ${content.quests.get('school-day')?.texts.de.offer}`]);
    // It is said once. What the director returns while the child has not answered yet brings no second one.
    say('Hm', 'offered');
    expect(lines).toHaveLength(1);
  });

  it('counts as offered only once the child has seen it', () => {
    const s = setup();
    const { desk, say } = s.visit();
    say('Hallo!');
    // The child was quicker than the scene: the offer was written and never shown.
    expect(say('Wie geht es euch?', 'offered', { seen: false })?.kind).toBe('offer');
    expect(s.last()).toMatchObject({ state: 'drawn', attempts: 1 });
    // So the next scene offers it, and the message in between was no answer to it.
    expect(say('Und dann?', 'offered')?.kind).toBe('offer');
    expect(s.last()).toMatchObject({ state: 'offered', misses: 0 });
    expect(desk.cue(WROTE, s.cast(), [])?.kind).toBe('offered');
  });

  it('is given up after two scenes that did not get it across, and the quest does not rest', () => {
    const s = setup();
    const { say } = s.visit();
    say('Hallo!');
    say('Eins', 'none');
    say('Zwei', 'none');
    expect(s.last()).toMatchObject({ quest: 'school-day', state: 'dropped' });
    // Three messages later the draw is free again, and the same quest can come up.
    expect(say('Drei')).toBeNull();
    expect(say('Vier')).toBeNull();
    expect(say('Fünf', 'offered')).toMatchObject({ kind: 'offer' });
    expect(s.last()).toMatchObject({ quest: 'school-day', state: 'offered' });
  });

  it('is not held open next to a worry, and no game follows one for a while', () => {
    const s = setup();
    const { say, lines } = s.visit();
    say('Hallo!');
    expect(say('Ich bin traurig.', 'offered', { worry: true })?.kind).toBe('offer');
    expect(s.last()?.state).toBe('dropped');
    // The director may say "offered" all the same: next to a worry the room does not make the offer.
    expect(lines).toEqual([]);
    expect(say('Eins')).toBeNull();
    expect(say('Zwei')).toBeNull();
    expect(say('Drei', 'offered')?.kind).toBe('offer');
  });
});

describe('while the characters say goodbye for the day', () => {
  it('no quest is drawn or offered, and one that is under way goes on', () => {
    const s = setup();
    const { desk, say, until } = s.visit();
    desk.windDown(true);
    for (let message = 0; message < 6; message++) expect(say('Hallo ihr alle')).toBeNull();
    expect(s.all()).toEqual([]);
    // The parents gave more time: the desk works as before.
    desk.windDown(false);
    expect(until('offer')).toMatchObject({ kind: 'offer' });
    expect(say('Au ja!', 'active')).toMatchObject({ kind: 'offered' });
    desk.windDown(true);
    // What the child began is not taken away from it.
    expect(say('Wir hatten Sport und ich war im Tor drin', 'active', { counts: true })).toMatchObject({
      kind: 'active',
      done: 0,
    });
    expect(s.last()).toMatchObject({ state: 'active', contributions: 1 });
  });
});

describe('a quest the director judges', () => {
  it('runs from the offer to the stars, and the child is measured by what it typed for it', () => {
    const s = setup();
    const { desk, say, until } = s.visit();
    until('offer');
    expect(say('Au ja!', 'active')).toMatchObject({ kind: 'offered', judged: true });
    expect(s.last()).toMatchObject({ state: 'active', contributions: 0, chars: 0 });

    const forty = 'Wir hatten Sport und ich war im Tor drin';
    expect(forty).toHaveLength(40);
    expect(say(forty, 'active', { counts: true })).toMatchObject({ kind: 'active', done: 0, of: 3, judged: true });
    // What adds nothing is not counted, and what was typed for it is not either.
    expect(say('ok', 'active')).toMatchObject({ done: 1 });
    expect(say(forty, 'active', { counts: true })).toMatchObject({ done: 1 });
    expect(s.stars).toEqual([]);
    expect(say(forty, 'active', { counts: true })).toMatchObject({ done: 2, of: 3 });

    // 120 characters are what this quest expects of the middle reading level: two stars.
    expect(s.last()).toMatchObject({ state: 'completed', contributions: 3, chars: 120, stars: 2, due: false });
    expect(s.stars).toEqual([[2, 2]]);
    expect(desk.stars()).toBe(2);
    expect(desk.cue(WROTE, s.cast(), [])).toBeNull();
  });

  it('counts a first contribution that comes with the yes, and two messages before one answer together', () => {
    const s = setup();
    const { desk, until, show } = s.visit();
    until('offer');
    const line = 'Heute war Sport, das war richtig toll und laut';
    desk.wrote(line);
    // The child sends a second message before the characters have answered the first.
    desk.wrote(line);
    desk.cue(WROTE, s.cast(), []);
    desk.after(WROTE, sceneThat('active', true));
    show(WROTE);
    expect(s.last()).toMatchObject({ state: 'active', contributions: 1, chars: 2 * line.length });
  });

  it("goes by the child's own usual amount once it has completed three", () => {
    const s = setup(onlyQuests('what-if'));
    // Three earlier quests in which the child typed half of what was expected.
    for (let day = 3; day >= 1; day--) {
      const run = runs.createRun(s.db, {
        childId: s.child.id,
        sessionId: `earlier-${day}`,
        quest: 'what-if',
        host: 'knurr',
        params: {},
        now: MONDAY - day * DAY,
      });
      runs.saveRun(s.db, { ...run, state: 'completed', contributions: 3, chars: 75, stars: 1, endedAt: run.drawnAt });
    }
    const { say, until } = s.visit();
    until('offer');
    say('ja', 'active');
    const thirty = 'Dann fliege ich über das Haus.';
    expect(thirty).toHaveLength(30);
    for (let part = 0; part < 3; part++) say(thirty, 'active', { counts: true });
    // 90 characters are little against the 150 the quest expects, and a lot for this child: 120 percent of its 75.
    expect(s.last()).toMatchObject({ state: 'completed', chars: 90, stars: 3 });
    expect(s.stars).toEqual([[3, 6]]);
  });

  it('ends with a no and then rests for three days, also at the next visit', () => {
    const s = setup(onlyQuests('what-if'));
    const first = s.visit();
    first.until('offer');
    first.say('Nein, lieber nicht.', 'declined');
    expect(s.last()).toMatchObject({ state: 'declined', stars: null });
    for (let message = 0; message < 5; message++) expect(first.say('Hallo')).toBeNull();
    first.desk.end();

    s.clock.now += 2 * DAY;
    const second = s.visit();
    for (let message = 0; message < 5; message++) expect(second.say('Hallo')).toBeNull();
    second.desk.end();

    s.clock.now += DAY;
    expect(s.visit().until('offer')).toMatchObject({ kind: 'offer' });
  });

  it('counts as ignored when the child goes on about something else, before or after it began', () => {
    const s = setup(onlyQuests('what-if', 'naming'));
    const { say, until } = s.visit();
    until('offer');
    say('Guck mal, ein Vogel!', 'offered');
    expect(s.last()?.state).toBe('offered');
    say('Der ist blau.', 'offered');
    expect(s.last()).toMatchObject({ quest: 'what-if', state: 'ignored' });

    until('offer');
    say('Ja!', 'active');
    for (let message = 0; message < 3; message++) say('Ich habe Hunger.', 'active');
    expect(s.last()).toMatchObject({ quest: 'naming', state: 'ignored', contributions: 0 });
  });

  it('is not followed by another offer once the child turned two down in a visit', () => {
    const s = setup(onlyQuests('what-if', 'naming', 'chain-story'));
    const { say, until } = s.visit();
    until('offer');
    say('Nö.', 'declined');
    until('offer');
    say('Keine Lust.', 'declined');
    for (let message = 0; message < 8; message++) expect(say('Hallo')).toBeNull();
    expect(s.all().map((run) => run.state)).toEqual(['declined', 'declined']);
  });

  it('is offered at most four times in a visit', () => {
    const s = setup(onlyQuests('what-if', 'naming', 'chain-story', 'fantasy-creature', 'game-rules'));
    const { say, until } = s.visit();
    for (let quest = 0; quest < 4; quest++) {
      until('offer');
      say('Ja!', 'active');
      // Each quest is played to its end. The longest takes four contributions.
      for (let part = 0; part < 4 && s.last()?.state === 'active'; part++)
        say('Und dann kam ein Drache.', 'active', { counts: true });
      expect(s.last()?.state).toBe('completed');
    }
    for (let message = 0; message < 8; message++) expect(say('Hallo')).toBeNull();
    expect(s.all()).toHaveLength(4);
  });
});

describe('a quest with words to type', () => {
  const target = 'Abrakadabra, Deckel, spring auf!';
  const offer =
    'knurr: Ich habe eine alte Schatzkiste gefunden! Sie geht nur auf, wenn man den Zauberspruch genau tippt. Machst du mit?';

  it('splits an offer that is more than a beginner reads at once', () => {
    const s = setup(onlyQuests('magic-spell'), { readingLevel: 1 });
    const { until, lines } = s.visit();
    until('offer');
    expect(lines).toEqual([
      'knurr: Ich habe eine alte Schatzkiste gefunden!',
      'knurr: Sie geht nur auf, wenn man den Zauberspruch genau tippt. Machst du mit?',
    ]);
  });

  it('has the room say the words, and measures no message against them before the child has seen them', () => {
    const s = setup(onlyQuests('magic-spell'));
    const { desk, say, until, lines, show } = s.visit();
    expect(until('offer')).toMatchObject({ kind: 'offer', by: 'knurr' });
    // The child says yes and is quicker than the scene: the words were not shown yet.
    expect(lines).toEqual([offer]);
    say('Ja!', 'active', { seen: false });
    expect(lines).toEqual([offer]);
    desk.wrote(target);
    expect(desk.cue(WROTE, s.cast(), [])).toMatchObject({ kind: 'words', verdict: null, roomAdds: true, target });
    desk.after(WROTE, sceneThat('active'));
    expect(s.last()).toMatchObject({ state: 'active', attempts: 0 });
    show(WROTE);
    expect(lines).toEqual([offer, `knurr: ${target}`]);

    expect(say(target, 'none')).toMatchObject({
      kind: 'words',
      verdict: { result: 'exact', attempt: 1, completed: true },
    });
    expect(s.last()).toMatchObject({ state: 'completed', stars: 3, attempts: 1 });
    expect(s.stars).toEqual([[3, 3]]);
    // The words are not repeated once the chest is open.
    expect(lines).toHaveLength(2);
  });

  it('repeats the words after a try, and takes the next try even if the child did not wait for that', () => {
    const s = setup(onlyQuests('magic-spell'));
    const { say, until, lines } = s.visit();
    until('offer');
    say('Ja!', 'active');
    expect(lines).toEqual([offer, `knurr: ${target}`]);
    // The first try is further away. The scene that says so is cut short by the second.
    expect(say('Abrakadaba Dekel sprin af', 'active', { seen: false })).toMatchObject({
      verdict: { result: 'off', attempt: 1, completed: false },
    });
    expect(say(target, 'none')).toMatchObject({ verdict: { result: 'exact', attempt: 2, completed: true } });
    expect(s.last()).toMatchObject({ state: 'completed', stars: 2 });
  });

  it('opens the chest after the third try in any case', () => {
    const s = setup(onlyQuests('magic-spell'));
    const { say, until, lines } = s.visit();
    until('offer');
    say('Ja!', 'active');
    say('Abrakadaba Dekel sprin af', 'active');
    say('Abrakadabra Dekel spring af', 'active');
    expect(lines).toEqual([offer, `knurr: ${target}`, `knurr: ${target}`, `knurr: ${target}`]);
    expect(say('Abrakadaba Deckl sprin auf', 'none')).toMatchObject({
      verdict: { result: 'off', attempt: 3, completed: true },
    });
    expect(s.last()).toMatchObject({ state: 'completed', stars: 1, attempts: 3 });
  });

  it('answers a message that is no try, and lets go when the child has moved on', () => {
    const s = setup(onlyQuests('magic-spell'));
    const { say, until } = s.visit();
    until('offer');
    say('Ja!', 'active');
    expect(say('Was ist in der Kiste?', 'active')).toMatchObject({ verdict: { result: 'other' } });
    expect(s.last()).toMatchObject({ state: 'active', attempts: 0, misses: 1 });
    say('Ich mag Piraten.', 'active');
    // With the third such message the game is over, and the scene that answers knows of none.
    expect(say('Hast du ein Schiff?')).toBeNull();
    expect(s.last()?.state).toBe('ignored');
  });
});

describe('a quest with questions', () => {
  it('asks them one by one through the room, with a second guess, and counts the right answers', () => {
    const s = setup(onlyQuests('riddle-time'));
    const { desk, say, until, lines, show } = s.visit();
    const riddles = content.quests.get('riddle-time')?.texts.de?.rounds ?? [];
    const [first, second, third] = riddles;
    if (!first || !second || !third) throw new Error('Three riddles are needed.');
    const host = until('offer').by;
    lines.length = 0;
    say('Ja!', 'active');
    expect(lines).toEqual([`${host}: ${first.q}`]);

    expect(say(`Ein ${first.a[0]}!`, 'active', { seen: false })).toMatchObject({
      kind: 'round',
      verdict: { question: first.q, result: 'right', completed: false },
    });
    // The next question was not shown yet: what the child writes now is no guess at it.
    desk.wrote(second.a[0] ?? '');
    expect(desk.cue(WROTE, s.cast(), [])).toMatchObject({
      kind: 'round',
      verdict: null,
      open: second.q,
      roomAdds: true,
    });
    desk.after(WROTE, sceneThat('active'));
    show(WROTE);
    expect(lines.at(-1)).toBe(`${host}: ${second.q}`);
    expect(s.last()).toMatchObject({ contributions: 1, score: 1, attempts: 0 });

    expect(say('ein Baum', 'active')).toMatchObject({ verdict: { result: 'again' } });
    expect(say('ein Stein', 'active')).toMatchObject({ verdict: { result: 'told', answer: second.a[0] } });
    expect(lines.at(-1)).toBe(`${host}: ${third.q}`);
    expect(say(third.a[0] ?? '', 'none')).toMatchObject({ verdict: { result: 'right', completed: true } });
    expect(s.last()).toMatchObject({ state: 'completed', contributions: 3, score: 2, stars: 2 });
    expect(lines).toHaveLength(3);
  });
});

describe('what happens around a quest', () => {
  it('lets it rest like a declined one when the character that leads it leaves the room', () => {
    const s = setup(onlyQuests('what-if'));
    const { desk, say, until } = s.visit();
    expect(until('offer').by).toBe('knurr');
    say('Ja!', 'active');
    desk.castChanged(s.setCast('bolle', 'pixel', 'flora', 'knurr'));
    expect(s.last()?.state).toBe('active');
    desk.castChanged(s.setCast('bolle', 'pixel', 'flora'));
    expect(s.last()?.state).toBe('declined');
    expect(desk.cue(WROTE, s.cast(), [])).toBeNull();
  });

  it('drops a draw that never reached the child when its host leaves, without rest', () => {
    const s = setup(onlyQuests('what-if'));
    const { desk, say } = s.visit();
    say('Hallo!');
    say('Na?', 'none');
    expect(s.last()?.state).toBe('drawn');
    desk.castChanged(s.setCast('bolle', 'pixel', 'flora'));
    expect(s.last()?.state).toBe('dropped');
  });

  it('ends an unfinished quest with the visit, and the next visit can draw it again', () => {
    const s = setup(onlyQuests('what-if'));
    const first = s.visit();
    first.until('offer');
    first.say('Ja!', 'active');
    first.desk.end();
    expect(s.last()).toMatchObject({ state: 'dropped', stars: null });
    expect(s.visit().until('offer')).toMatchObject({ kind: 'offer' });
  });

  it('cleans up after a server that was stopped in the middle of a quest', () => {
    const s = setup(onlyQuests('what-if'));
    const first = s.visit();
    first.until('offer');
    first.say('Ja!', 'active');
    // No end: the process is gone. The next visit starts with a desk that knows nothing.
    s.visit();
    expect(s.all().map((run) => run.state)).toEqual(['dropped']);
  });

  it('ends a quest of a kind the parents switch off while it runs, and draws no such quest again', () => {
    const s = setup(onlyQuests('what-if'));
    const { desk, say, until } = s.visit();
    until('offer');
    say('Ja!', 'active');
    runs.setQuestTypesOff(s.db, s.child.id, ['inventing']);
    desk.typesChanged();
    expect(s.last()?.state).toBe('dropped');
    for (let message = 0; message < 6; message++) expect(say('Hallo')).toBeNull();
  });
});

describe('a letter in a bottle', () => {
  function written() {
    const s = setup(onlyQuests('message-in-a-bottle'));
    const first = s.visit();
    const offer = first.until('offer');
    first.say('Ja!', 'active');
    for (let part = 0; part < 3; part++)
      first.say('Lieber Pixel, wie ist es auf dem Meer? Dein Kim', 'active', { counts: true });
    first.desk.end();
    return { s, offer };
  }

  it('goes to another character than the one who suggests it, and is answered at a later visit', () => {
    const { s, offer } = written();
    expect(offer).toMatchObject({ kind: 'offer', by: 'bolle' });
    expect(offer.kind === 'offer' && offer.offer).toContain('Pixel bricht nach heute zu einer kleinen Reise auf');
    expect(s.last()).toMatchObject({ state: 'completed', due: true, params: { traveller: 'pixel' } });

    s.clock.now += DAY;
    const { desk, show } = s.visit();
    expect(desk.cue(GREETING, s.cast(), [])).toEqual({ kind: 'answer', by: 'pixel', traveller: 'Pixel' });
    desk.after(GREETING, sceneThat('none'));
    expect(desk.shows()).toBe('pixel');
    show(GREETING);
    expect(s.last()?.due).toBe(false);
    // It is answered once.
    expect(s.visit().desk.cue(GREETING, s.cast(), [])).toBeNull();
  });

  it('stays unanswered while the greeting that would answer it was not seen', () => {
    const { s } = written();
    s.clock.now += DAY;
    const { desk } = s.visit();
    expect(desk.cue(GREETING, s.cast(), [])?.kind).toBe('answer');
    desk.after(GREETING, sceneThat('none'));
    // The child writes before Pixel has spoken: the next scene is written, and the letter still waits.
    desk.wrote('Hallo!');
    desk.cue(WROTE, s.cast(), []);
    expect(s.last()?.due).toBe(true);
  });

  it('waits for the traveller, who answers on walking in, and is forgotten after two weeks', () => {
    const { s } = written();
    s.clock.now += DAY;
    const { desk } = s.visit();
    s.setCast('bolle', 'flora', 'knurr', 'mimi');
    expect(desk.cue(GREETING, s.cast(), [])).toBeNull();
    s.setCast('bolle', 'flora', 'knurr', 'mimi', 'pixel');
    expect(desk.cue({ type: 'arrived', placeChanged: false, newcomers: ['pixel'] }, s.cast(), [])?.kind).toBe('answer');
    desk.end();

    s.clock.now += 14 * DAY;
    expect(s.visit().desk.cue(GREETING, s.cast(), [])).toBeNull();
  });

  it('is not written to anybody while one letter is still under way, and not answered after a memory reset', () => {
    const { s } = written();
    s.clock.now += DAY;
    const second = s.visit();
    for (let message = 0; message < 6; message++) expect(second.say('Hallo')).toBeNull();
    second.desk.end();

    memories.resetMemory(s.db, s.child.id, s.clock.now);
    expect(s.last()).toMatchObject({ state: 'completed', due: false, stars: expect.any(Number) });
    expect(s.visit().desk.cue(GREETING, s.cast(), [])).toBeNull();
  });
});

describe('a story in chapters', () => {
  function chapter(s: ReturnType<typeof setup>) {
    const { say, until, desk } = s.visit();
    const offer = until('offer');
    say('Ja!', 'active');
    for (let part = 0; part < 3; part++) say('Der Drache fand eine Karte im Keller.', 'active', { counts: true });
    desk.end();
    return offer;
  }

  it('goes on the next day with the next chapter, one a day, and ends with the fifth', () => {
    const s = setup(onlyQuests('to-be-continued'));
    const text = content.quests.get('to-be-continued')?.texts.de;
    const first = chapter(s);
    expect(first.kind === 'offer' && first.offer).toBe(text?.offer);
    expect(first.kind === 'offer' && first.direction).toContain('the first chapter');
    expect(s.last()).toMatchObject({ state: 'completed', due: true, params: { chapter: 1 } });

    // Not twice on one day.
    const sameDay = s.visit();
    for (let message = 0; message < 6; message++) expect(sameDay.say('Hallo')).toBeNull();
    sameDay.desk.end();

    for (let number = 2; number <= MAX_CHAPTERS; number++) {
      s.clock.now += DAY;
      const next = chapter(s);
      expect(next.kind === 'offer' && next.offer).toBe(text?.offerNext);
      expect(s.last()).toMatchObject({ params: { chapter: number }, due: number < MAX_CHAPTERS });
      // Only the newest chapter is what is to be continued.
      expect(s.all().filter((run) => run.due)).toHaveLength(number < MAX_CHAPTERS ? 1 : 0);
    }

    // After the last chapter a new story begins.
    s.clock.now += DAY;
    const again = chapter(s);
    expect(again.kind === 'offer' && again.offer).toBe(text?.offer);
    expect(s.last()?.params).toEqual({ chapter: 1 });
  });

  it('begins anew when the story was left alone for more than two weeks', () => {
    const s = setup(onlyQuests('to-be-continued'));
    chapter(s);
    s.clock.now += 15 * DAY;
    chapter(s);
    expect(s.last()?.params).toEqual({ chapter: 1 });
  });
});

describe('what the typing measurement brings to the draw', () => {
  const full = 'Der Hund lief 2 Mal um das Haus. Er fand 1 Ball im Gras!';
  /** Enough typed in earlier visits for the measurement to have something to say. */
  function typedBefore(s: ReturnType<typeof setup>, text: string, options: Parameters<typeof typed>[1] = {}) {
    for (let message = 0; message < 10; message += 1)
      record(s.db, s.child, 'earlier', typed(text, options), MONDAY - DAY);
  }

  it('takes a letter the child is slow on for the letter hunt', () => {
    // The same draw for two children: one the measurement knows nothing about, one that is slow on D.
    const anyChild = setup(onlyQuests('letter-hunt'), {}, () => 0.2);
    anyChild.visit().until('offer');
    expect(anyChild.last()?.params.variant).toBe('E');

    const slowOnD = setup(onlyQuests('letter-hunt'), {}, () => 0.2);
    typedBefore(slowOnD, full, { slow: { d: 900 } });
    slowOnD.visit().until('offer');
    expect(slowOnD.last()?.params.variant).toBe('D');
  });

  it('brings a game for a key the child goes around up more often', () => {
    const pool = onlyQuests('naming', 'what-if');
    const drawn = (prepare: (s: ReturnType<typeof setup>) => void) => {
      const s = setup(pool, {}, () => 0.5);
      prepare(s);
      s.visit().until('offer');
      return s.last()?.quest;
    };
    expect(drawn(() => {})).toBe('what-if');
    // Everything is there but the capitals: naming things, which asks for them, moves forward.
    expect(drawn((s) => typedBefore(s, full.toLowerCase()))).toBe('naming');
    // A child that uses the whole keyboard is offered what any child is.
    expect(drawn((s) => typedBefore(s, full))).toBe('what-if');
  });

  it('measures the first try at words against them, and no later try', () => {
    const target = 'Abrakadabra, Deckel, spring auf!';
    const s = setup(onlyQuests('magic-spell'));
    const { say, until } = s.visit();
    const sums = () => typing.weeksSince(s.db, s.child.id, '2000-01-01').at(0);
    until('offer');
    say('Ja!', 'active');
    expect(sums()).toBeUndefined();
    say('Abrakadabra, Dekel, sprin auf!', 'active');
    expect(sums()).toMatchObject({ targetChars: [...target].length, targetErrors: 2 });
    say(target, 'none');
    expect(s.last()).toMatchObject({ state: 'completed', attempts: 2 });
    expect(sums()).toMatchObject({ targetChars: [...target].length, targetErrors: 2 });
  });

  it('measures nothing against the words when the message was no try at them', () => {
    const s = setup(onlyQuests('magic-spell'));
    const { say, until } = s.visit();
    until('offer');
    say('Ja!', 'active');
    say('Ich mag Pizza', 'active');
    expect(typing.weeksSince(s.db, s.child.id, '2000-01-01')).toEqual([]);
  });
});
