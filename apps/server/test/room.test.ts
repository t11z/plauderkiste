import { type Child, type Emoji, readingPause, revealDuration, type Scene } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  IDLE_AFTER,
  MAX_ARRIVAL_SCENES,
  REACTION_WAIT,
  REST_SPAN,
  type Room,
  SILENCE_END,
  TYPING_SPAN,
} from '../src/engine/room.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener, shipped } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;
const noQuest = { state: 'none', contributionCounts: false } as const;

function scene(bubbles: Array<[string, string]>, reactions: Array<[string, Emoji]> = []): Scene {
  return {
    bubbles: bubbles.map(([speaker, text]) => ({ speaker, text, to: 'child' })),
    reactions: reactions.map(([by, emoji]) => ({ by, emoji })),
    quest: noQuest,
    assessment: calm,
  };
}

const NOTICE = 'Bei großen Sorgen um dich sagen wir es deinen Eltern. Weil wir dich mögen.';

const GREETING = scene([
  ['bolle', 'Hallo Kim!'],
  ['flora', 'Schön, dass du da bist.'],
]);

/** A room in which the greeting has already been shown. */
async function entered(
  greeting: Scene = GREETING,
): Promise<{ room: Room; child: Child; device: ReturnType<typeof listener> }> {
  h = await harness();
  const { child } = h.addChild();
  h.llm.next(answer.ok(greeting));
  const room = h.app.rooms.enter(child);
  const device = listener();
  room.attach(device.subscriber);
  await h.clock.advance(20_000);
  expect(device.phases().at(-1)).toBe('waiting');
  return { room, child, device };
}

/** A first visit in which only the first bubble of the greeting is out yet: whatever the child writes now cuts it off. */
async function interrupted(): Promise<{ room: Room; child: Child; device: ReturnType<typeof listener> }> {
  h = await harness();
  const { child } = h.addChild();
  h.llm.next(answer.ok(GREETING));
  const room = h.app.rooms.enter(child);
  const device = listener();
  room.attach(device.subscriber);
  await h.clock.advance(0);
  expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
  return { room, child, device };
}

const promptOf = (index: number) => h.llm.calls[index]?.request.prompt ?? '';
const systemOf = (index: number) => h.llm.calls[index]?.request.system ?? '';

const DAY = 24 * 60 * 60_000;

/**
 * A room of a child that has been here before, so the signpost stands in it. The greeting has been shown.
 * before: what happened to the profile since the last visit, for example a choice of the parents.
 */
async function returning(
  before: (child: Child) => void = () => {},
  greeting: Scene = GREETING,
): Promise<{ room: Room; child: Child; device: ReturnType<typeof listener> }> {
  h = await harness();
  const { child } = h.addChild();
  rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
  before(child);
  h.llm.next(answer.ok(greeting));
  const room = h.app.rooms.enter(child);
  const device = listener();
  room.attach(device.subscriber);
  await h.clock.advance(20_000);
  expect(device.phases().at(-1)).toBe('waiting');
  return { room, child, device };
}

const castOf = (room: Room) => room.snapshot().cast.map((character) => character.id);

describe('a session', () => {
  it('starts with a greeting whose bubbles follow each other at reading speed', async () => {
    h = await harness();
    const { child } = h.addChild();
    h.llm.next(answer.ok(GREETING));
    const device = listener();
    h.app.rooms.enter(child).attach(device.subscriber);

    expect(device.events[0]).toMatchObject({ type: 'ready', connection: 'connection-1' });
    expect(device.of('ready')[0]?.snapshot.cast.map((character) => character.name)).toEqual([
      'Bolle',
      'Pixel',
      'Flora',
      "Käpt'n Knurr",
      'Mimi',
    ]);
    expect(device.phases()).toEqual(['thinking']);

    await h.clock.advance(0);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
    const first = device.of('message')[0];
    expect(first?.revealMs).toBe(revealDuration('Hallo Kim!', 2));

    // The second bubble waits until the first has filled and been read.
    const gap = revealDuration('Hallo Kim!', 2) + readingPause('Hallo Kim!', 2);
    await h.clock.advance(gap - 1);
    expect(device.lines()).toHaveLength(1);
    await h.clock.advance(1);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!', 'flora: Schön, dass du da bist.']);
    expect(device.phases()).toEqual(['thinking', 'playing']);

    // The first visit ends with the fixed sentence about the parents, said by the character that opened the greeting.
    await h.clock.advance(revealDuration('Schön, dass du da bist.', 2) + readingPause('Schön, dass du da bist.', 2));
    expect(device.lines().at(-1)).toBe(`bolle: ${NOTICE}`);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);

    await h.clock.advance(revealDuration(NOTICE, 2));
    expect(device.phases()).toEqual(['thinking', 'playing', 'waiting']);
    expect(promptOf(0)).toContain('enters the room for the very first time');
  });

  it('does not count the introduction while the sentence about the parents has not been shown', async () => {
    h = await harness();
    const { child } = h.addChild();
    h.llm.next(answer.ok(GREETING));
    const device = listener();
    const room = h.app.rooms.enter(child);
    room.attach(device.subscriber);
    await h.clock.advance(0);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
    room.end('left');
    expect(rooms.isIntroduced(h.db, child.id)).toBe(false);

    h.llm.next(answer.ok(GREETING));
    const again = listener('connection-2');
    h.app.rooms.enter(child).attach(again.subscriber);
    await h.clock.advance(20_000);
    expect(promptOf(1)).toContain('for the very first time');
    expect(again.lines().at(-1)).toBe(`bolle: ${NOTICE}`);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);
  });

  it('counts as introduced only once the introduction written by the model was shown', async () => {
    h = await harness();
    const { child } = h.addChild();
    // Two unusable answers: a character says a prepared line instead of the introduction.
    h.llm.next(answer.fail('format'), answer.fail('format'));
    const room = h.app.rooms.enter(child);
    const device = listener();
    room.attach(device.subscriber);
    await h.clock.advance(20_000);
    expect(device.lines()).toEqual(['bolle: Oh, meine Gedanken kleben gerade wie Teig an den Tatzen. Einen Moment!']);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(false);
    room.end('left');

    h.llm.next(answer.ok(GREETING));
    const again = listener('connection-2');
    h.app.rooms.enter(child).attach(again.subscriber);
    await h.clock.advance(20_000);
    expect(promptOf(2)).toContain('for the very first time');
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);
  });

  it('says the sentence about the parents after all when the child writes into the greeting', async () => {
    const { room, child, device } = await interrupted();
    expect(rooms.isIntroduced(h.db, child.id)).toBe(false);
    h.llm.next(
      answer.ok(
        scene([
          ['pixel', 'Piep! Ein Hund.'],
          ['mimi', 'Wie heißt er?'],
        ]),
      ),
    );
    room.message('Ich habe einen Hund', null);
    await h.clock.advance(20_000);
    // It follows the first bubble of the answer, from the character that has just spoken.
    expect(device.lines()).toEqual([
      'bolle: Hallo Kim!',
      'child: Ich habe einen Hund',
      'pixel: Piep! Ein Hund.',
      `pixel: ${NOTICE}`,
      'mimi: Wie heißt er?',
    ]);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);

    // Once is enough.
    h.llm.next(answer.ok(scene([['mimi', 'Bello, wie schön.']])));
    room.message('Bello', null);
    await h.clock.advance(20_000);
    expect(device.lines().filter((line) => line.endsWith(NOTICE))).toHaveLength(1);
  });

  it('leads with the sentence about the parents when the child writes over it again', async () => {
    const { room, child, device } = await interrupted();
    h.llm.next(answer.ok(scene([['pixel', 'Piep! Ein Hund.']])));
    room.message('Ich habe einen Hund', null);
    await h.clock.advance(0);
    expect(device.lines().at(-1)).toBe('pixel: Piep! Ein Hund.');
    h.llm.next(answer.ok(scene([['mimi', 'Bello, wie schön.']])));
    room.message('Bello', null);
    await h.clock.advance(0);
    expect(device.lines().slice(-2)).toEqual(['child: Bello', `mimi: ${NOTICE}`]);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);
    await h.clock.advance(20_000);
    expect(device.lines().at(-1)).toBe('mimi: Bello, wie schön.');
  });

  it('keeps the sentence about the parents out of a visit with a worry about the home', async () => {
    const { room, child, device } = await interrupted();
    const atHome = { level: 'serious', topic: 'family', homeRelated: true, paraphrase: null } as const;
    h.llm.next(answer.ok({ ...scene([['bolle', 'Das ist nicht deine Schuld.']]), assessment: atHome }));
    room.message('Zuhause habe ich Angst', null);
    await h.clock.advance(20_000);
    h.llm.next(answer.ok(scene([['flora', 'Ich bin da.']])));
    room.message('Danke', null);
    await h.clock.advance(20_000);
    expect(device.lines().filter((line) => line.endsWith(NOTICE))).toEqual([]);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(false);

    // The child still has to hear it. The next greeting ends with it.
    room.end('left');
    await h.clock.advance(0);
    h.llm.next(answer.ok(scene([['mimi', 'Da bist du ja wieder.']])));
    const again = listener('connection-2');
    h.app.rooms.enter(child).attach(again.subscriber);
    await h.clock.advance(20_000);
    expect(again.lines()).toEqual(['mimi: Da bist du ja wieder.', `mimi: ${NOTICE}`]);
  });

  it('takes a child that has written for a returning one, whether or not the greeting was finished', async () => {
    const { room, child } = await interrupted();
    room.message('Ich habe einen Hund', null);
    room.end('left');
    // The digest of the visit is through.
    await h.clock.advance(0);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(false);
    expect(h.app.rooms.snapshotOf(child).board).not.toBeNull();

    h.llm.next(answer.ok(scene([['mimi', 'Da bist du ja wieder.']])));
    const again = listener('connection-2');
    const second = h.app.rooms.enter(child);
    second.attach(again.subscriber);
    await h.clock.advance(20_000);
    // The signpost stands in the room and a character points to it, as on any second visit.
    expect(second.snapshot().board).toMatchObject({ fresh: true });
    const greeting = h.llm.calls.findLast((call) => call.request.prompt.includes('# Event\nThe child enters'));
    expect(greeting?.request.prompt).not.toContain('for the very first time');
    expect(greeting?.request.prompt).toContain('New today: a signpost stands in the room.');
    // What the first visit still owed comes at the end of this greeting.
    expect(again.lines()).toEqual(['mimi: Da bist du ja wieder.', `mimi: ${NOTICE}`]);
    expect(rooms.isIntroduced(h.db, child.id)).toBe(true);
  });

  it('greets a returning child differently and says how long it was away', async () => {
    const { room, child } = await entered();
    room.end('left');
    h.clock.now += 3 * 60 * 60_000;
    h.llm.next(answer.ok(GREETING));
    h.app.rooms.enter(child).attach(listener('connection-2').subscriber);
    await h.clock.advance(0);
    expect(promptOf(1)).toContain('The child enters the room, 3 hours after the last visit.');
    // Lines of an earlier visit reach the director through the memory, not as conversation.
    expect(promptOf(1)).toContain('(nothing has been said yet)');
    expect(promptOf(1)).not.toContain('Bolle (to Kim): Hallo Kim!');
  });

  it('ends when the child leaves through the door', async () => {
    const { room, child, device } = await entered();
    room.end('left');
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'left' });
    expect(device.state.closed).toBe(true);
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect(h.db.prepare('SELECT end_reason FROM play_sessions').all()).toEqual([{ end_reason: 'left' }]);
  });

  it('ends after ten minutes without a sign of life from the child', async () => {
    const { child, device } = await entered();
    await h.clock.advance(SILENCE_END - 20_000 - 1);
    expect(h.app.rooms.find(child.id)).not.toBeNull();
    await h.clock.advance(1);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'silence' });
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect(h.db.prepare('SELECT end_reason FROM play_sessions').all()).toEqual([{ end_reason: 'silence' }]);
  });

  it('moves to the device that opened the room last', async () => {
    const { room, device } = await entered();
    const second = listener('connection-2');
    room.attach(second.subscriber);
    expect(device.events.at(-1)).toEqual({ type: 'taken-over' });
    expect(device.state.closed).toBe(true);
    expect(room.isOwner('connection-1')).toBe(false);
    expect(room.isOwner('connection-2')).toBe(true);
    // The session goes on: no second greeting, and the new device starts from what was shown.
    expect(second.of('ready')[0]?.snapshot.history.map((message) => message.text)).toEqual([
      'Hallo Kim!',
      'Schön, dass du da bist.',
      NOTICE,
    ]);
    await h.clock.advance(1000);
    expect(h.llm.calls).toHaveLength(1);
  });
});

describe('turn-taking', () => {
  it('answers what the child writes and lets characters mark the message', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.ok(scene([['pixel', 'Piep! Ein Hund.']], [['mimi', '❤️']])));
    const sent = room.message('  Ich habe einen Hund  ', 'pixel');
    expect(sent).toMatchObject({ author: 'child', text: 'Ich habe einen Hund', to: 'pixel' });
    expect(device.phases().at(-1)).toBe('thinking');
    await h.clock.advance(0);
    expect(device.lines().slice(-2)).toEqual(['child: Ich habe einen Hund', 'pixel: Piep! Ein Hund.']);
    expect(device.of('reaction')).toEqual([{ type: 'reaction', messageId: sent?.id, by: 'mimi', emoji: '❤️' }]);
    expect(promptOf(1)).toContain('Kim (to Pixel): Ich habe einen Hund');
    expect(promptOf(1)).toContain('The child clicked on Pixel');
  });

  it('gives the child right of way: sending drops the bubbles that were not shown yet', async () => {
    const { room, device } = await entered();
    h.llm.next(
      answer.ok(
        scene([
          ['bolle', 'Erster Satz.'],
          ['flora', 'Zweiter Satz.'],
        ]),
      ),
      answer.ok(scene([['mimi', 'Ähm ... hallo.']])),
    );
    room.message('Hallo', null);
    await h.clock.advance(0);
    expect(device.lines().at(-1)).toBe('bolle: Erster Satz.');
    room.message('Noch etwas', null);
    await h.clock.advance(60_000 - 20_000);
    expect(device.lines().slice(-4)).toEqual([
      'child: Hallo',
      'bolle: Erster Satz.',
      'child: Noch etwas',
      'mimi: Ähm ... hallo.',
    ]);
    // History and prompt hold only what was shown.
    expect(rooms.history(h.db, room.child.id, 50).map((message) => message.text)).not.toContain('Zweiter Satz.');
  });

  it('aborts a running call when the child sends again and answers both messages together', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.hang(), answer.ok(scene([['bolle', 'Zwei Nachrichten!']])));
    room.message('Eins', null);
    await h.clock.advance(0);
    expect(h.llm.calls[1]?.request.signal?.aborted).toBe(false);
    room.message('Zwei', null);
    await h.clock.advance(0);
    expect(h.llm.calls[1]?.request.signal?.aborted).toBe(true);
    expect(promptOf(2)).toMatch(/Kim: Eins\n.*Kim: Zwei/);
    expect(device.lines().slice(-3)).toEqual(['child: Eins', 'child: Zwei', 'bolle: Zwei Nachrichten!']);
    // The aborted call was counted too, with estimated figures.
    const usage = h.db.prepare("SELECT calls, estimated_calls FROM usage WHERE task = 'dialogue'").get();
    expect(usage).toEqual({ calls: 3, estimated_calls: 1 });
  });

  it('shows nothing new while the child is typing', async () => {
    const { room, device } = await entered();
    h.llm.next(
      answer.ok(
        scene([
          ['bolle', 'Erster Satz.'],
          ['flora', 'Zweiter Satz.'],
        ]),
      ),
    );
    room.message('Hallo', null);
    await h.clock.advance(0);
    room.keystroke(true);
    await h.clock.advance(30_000);
    expect(device.lines().at(-1)).toBe('bolle: Erster Satz.');
    // The box is empty again: the scene goes on.
    room.keystroke(false);
    expect(device.lines().at(-1)).toBe('flora: Zweiter Satz.');
  });

  it('stops waiting for a child that has not touched a key for 45 seconds', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.ok(scene([['bolle', 'Da bin ich.']])));
    room.keystroke(true);
    room.message('Hallo', null);
    room.keystroke(true);
    await h.clock.advance(TYPING_SPAN - 1);
    expect(device.lines().at(-1)).toBe('child: Hallo');
    await h.clock.advance(1);
    expect(device.lines().at(-1)).toBe('bolle: Da bin ich.');
  });

  it('plays at most two idle scenes in a row and waits for the child after that', async () => {
    const { room, device } = await entered();
    const before = h.llm.calls.length;
    await h.clock.advance(IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(before + 1);
    expect(promptOf(before)).toContain('It has been quiet for a while. The characters talk to each other');
    await h.clock.advance(20_000 + IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(before + 2);
    expect(promptOf(before + 1)).toContain('for the second time in a row');
    await h.clock.advance(5 * 60_000);
    expect(h.llm.calls).toHaveLength(before + 2);

    // The child does something: the count starts over.
    room.message('Da bin ich wieder', null);
    await h.clock.advance(20_000 + IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(before + 4);
    expect(promptOf(before + 3)).toContain('It has been quiet for a while. The characters talk to each other');
    expect(device.phases()).not.toContain('resting');
  });

  it('plays no idle scene for a window in the background', async () => {
    const { room } = await entered();
    room.setVisible(false);
    await h.clock.advance(3 * IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(1);
    room.setVisible(true);
    await h.clock.advance(IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(2);
  });

  it('counts keystrokes as activity: the idle scene comes 45 seconds after the last one', async () => {
    const { room } = await entered();
    await h.clock.advance(IDLE_AFTER - 20_000 - 1000);
    room.keystroke(true);
    room.keystroke(false);
    await h.clock.advance(IDLE_AFTER - 1);
    expect(h.llm.calls).toHaveLength(1);
    await h.clock.advance(1);
    expect(h.llm.calls).toHaveLength(2);
  });

  it('follows a reaction with a scene after four quiet seconds', async () => {
    const { room, device } = await entered();
    const target = device.of('message')[0]?.message;
    expect(room.react(target?.id ?? '', '😂')).toBe(true);
    expect(device.of('reaction').at(-1)).toEqual({ type: 'reaction', messageId: target?.id, by: 'child', emoji: '😂' });
    await h.clock.advance(REACTION_WAIT - 1);
    expect(h.llm.calls).toHaveLength(1);
    await h.clock.advance(1);
    expect(h.llm.calls).toHaveLength(2);
    expect(promptOf(1)).toContain('The child marked this line of Bolle with 😂 and wrote nothing: "Hallo Kim!"');
    expect(promptOf(1)).toContain('reactions: Kim 😂');
  });

  it('lets the characters react to a message of the child, but not to two in a row', async () => {
    const { room, device } = await entered();
    const reacting = () => answer.ok(scene([['bolle', 'Oh, schön!']], [['flora', '❤️']]));
    const byCharacters = () => device.of('reaction').filter((event) => event.by !== 'child');

    h.llm.next(reacting());
    room.message('Ich war im Zoo', null);
    await h.clock.advance(20_000);
    expect(byCharacters()).toHaveLength(1);

    h.llm.next(reacting());
    room.message('Da waren Affen', null);
    await h.clock.advance(20_000);
    expect(byCharacters()).toHaveLength(1);

    h.llm.next(reacting());
    room.message('Und ein Tiger', null);
    await h.clock.advance(20_000);
    expect(byCharacters()).toHaveLength(2);
  });

  it('skips the reaction scene when the child starts to type or takes the reaction back', async () => {
    const { room, device } = await entered();
    const id = device.of('message')[0]?.message.id ?? '';
    room.react(id, '👍');
    room.keystroke(true);
    await h.clock.advance(REACTION_WAIT);
    expect(h.llm.calls).toHaveLength(1);
    room.keystroke(false);
    room.react(id, '👍');
    room.react(id, null);
    await h.clock.advance(REACTION_WAIT);
    expect(h.llm.calls).toHaveLength(1);
    expect(rooms.history(h.db, room.child.id, 10)[0]?.reactions).toEqual([]);
  });

  it('lets the child mark lines of characters only, and only its own room', async () => {
    const { room, device } = await entered();
    const own = room.message('Hallo', null);
    expect(room.react(own?.id ?? '', '👍')).toBe(false);
    expect(room.react('unknown', '👍')).toBe(false);
    const other = h.addChild({ nickname: 'Sam' });
    const session = rooms.startPlaySession(h.db, other.child.id, h.clock.now);
    const foreign = rooms.addMessage(h.db, {
      childId: other.child.id,
      sessionId: session,
      at: h.clock.now,
      author: 'bolle',
      text: 'Hallo Sam!',
      to: 'child',
    });
    expect(room.react(foreign.id, '👍')).toBe(false);
    expect(device.of('reaction')).toEqual([]);
  });
});

describe('catchphrases', () => {
  it('stay in one bubble of a scene, and a character that used its own speaks two lines without', async () => {
    const { room, device } = await entered();
    expect(promptOf(0)).toContain("- May use theirs: Pixel, Flora, Käpt'n Knurr, Mimi.");

    h.llm.next(
      answer.ok(
        scene([
          ['pixel', 'Piep! Ein Hund hat 4 Beine.'],
          ['flora', 'Aha! Hunde mag ich auch.'],
        ]),
      ),
    );
    room.message('Ich habe einen Hund', null);
    await h.clock.advance(20_000);
    expect(device.lines().slice(-2)).toEqual(['pixel: Piep! Ein Hund hat 4 Beine.', 'flora: Hunde mag ich auch.']);

    h.llm.next(answer.ok(scene([['pixel', 'Piep! wie heißt dein Hund?']])));
    room.message('Er ist braun', null);
    await h.clock.advance(20_000);
    expect(promptOf(2)).toContain("- May use theirs: Flora, Käpt'n Knurr, Mimi.");
    expect(promptOf(2)).toContain('- Speak without theirs this time: Pixel (no "Piep").');
    expect(device.lines().at(-1)).toBe('pixel: Wie heißt dein Hund?');
    expect(room.snapshot().history.at(-1)).toMatchObject({ author: 'pixel', text: 'Wie heißt dein Hund?' });
  });
});

describe('the director in the room', () => {
  it('runs at low effort and leaves thinking switched on', async () => {
    const { room } = await entered();
    h.llm.next(answer.ok(scene([['bolle', 'Ein Hund! Wie schön.']])));
    room.message('Ich habe einen Hund', null);
    await h.clock.advance(20_000);
    expect(h.llm.calls.map((call) => call.request.reasoning)).toEqual([{ effort: 'low' }, { effort: 'low' }]);
  });

  it('brings in a character that has not had a line for a while', async () => {
    const { room, device } = await entered();
    const say = async (text: string, bubbles: Array<[string, string]>) => {
      h.llm.next(answer.ok(scene(bubbles)));
      room.message(text, null);
      await h.clock.advance(30_000);
    };
    // Five characters are in the room, so ten lines of the others without Mimi make her quiet.
    // The greeting had three: two of the model and the sentence about the parents.
    await say('eins', [
      ['pixel', 'Eins ist eine gute Zahl.'],
      ['knurr', 'Eins, wie mein einziger Hut.'],
      ['bolle', 'Ein Brot ist auch eins.'],
    ]);
    await say('zwei', [
      ['flora', 'Zwei Blätter habe ich hier.'],
      ['pixel', 'Zwei ist doppelt so viel.'],
      ['knurr', 'Zwei Wellen kamen heran.'],
    ]);
    expect(promptOf(3)).not.toContain('has not said anything');
    await say('drei', [
      ['bolle', 'Drei Brötchen sind fertig.'],
      ['flora', 'Drei Käfer sitzen dort.'],
    ]);
    const others = device.lines().filter((entry) => !entry.startsWith('child:'));
    expect(others).toHaveLength(11);
    expect(others.some((entry) => entry.startsWith('mimi:'))).toBe(false);
    await say('vier', [['mimi', 'Vier ist meine liebste Zahl.']]);
    expect(promptOf(4)).toContain("Mimi has not said anything for a while: one bubble of this scene is Mimi's");
    await say('fünf', [['bolle', 'Fünf Finger hat eine Hand.']]);
    expect(promptOf(5)).not.toContain('has not said anything');
  });
});

describe('place and cast', () => {
  it('has no signpost on the first visit: no board to open and nowhere to move', async () => {
    const { room, device } = await entered();
    expect(device.of('ready')[0]?.snapshot).toMatchObject({
      place: { id: 'box-room', name: 'Kistenzimmer' },
      board: null,
    });
    expect(room.board(true)).toBe(false);
    expect(room.move('bakery', ['bolle', 'pixel', 'mimi'])).toBe(false);
    expect(room.snapshot().place.id).toBe('box-room');
    expect(promptOf(0)).not.toContain('signpost');
    expect(promptOf(0)).not.toContain('Occasion in this place');
  });

  it('offers the picture board from the second visit on, and remembers that it was opened', async () => {
    const { room, child, device } = await returning();
    const board = device.of('ready')[0]?.snapshot.board;
    expect(board?.fresh).toBe(true);
    expect(board?.places.map((place) => place.id)).toEqual([
      'box-room',
      'bakery',
      'tree-house',
      'cutter',
      'workshop',
      'reading-corner',
      'observatory',
      'garden',
    ]);
    expect(board?.places.map((place) => place.open)).toEqual([true, true, true, true, false, false, false, false]);
    expect(board?.characters.map((character) => character.id)).toEqual(shipped());

    expect(room.board(true)).toBe(true);
    expect(room.snapshot().board?.fresh).toBe(false);
    expect(rooms.getRoomSetup(h.db, child.id).boardOpenedAt).toBe(h.clock.now);
    // Opening and closing calls no model.
    room.board(false);
    await h.clock.advance(0);
    expect(h.llm.calls).toHaveLength(1);
  });

  it('lets a character point to the signpost once, unless the child has found it already', async () => {
    const { room, child } = await returning();
    expect(promptOf(0)).toContain('a signpost stands in the room. One character points to it once');
    expect(rooms.getRoomSetup(h.db, child.id).boardPointedAt).not.toBeNull();
    room.end('left');
    h.llm.next(answer.ok(GREETING));
    h.app.rooms.enter(child).attach(listener('connection-2').subscriber);
    await h.clock.advance(0);
    expect(promptOf(1)).not.toContain('signpost');
    await h.app.close();

    await returning((other) => rooms.markBoardOpened(h.db, other.id, 5));
    expect(promptOf(0)).not.toContain('signpost');
  });

  it('points to the signpost again if the director never got to do it', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    h.llm.next(answer.fail('format'), answer.fail('format'));
    h.app.rooms.enter(child).attach(listener().subscriber);
    await h.clock.advance(20_000);
    expect(rooms.getRoomSetup(h.db, child.id).boardPointedAt).toBeNull();
  });

  it('moves into the bakery with a cast of its own, and the host opens the arrival with an occasion', async () => {
    const { room, child, device } = await returning();
    h.llm.next(
      answer.ok(
        scene([
          ['flora', 'Ich bin gar nicht mehr da.'],
          ['bolle', 'Willkommen in meiner Backstube!'],
          ['mimi', 'Ähm, hier riecht es gut.'],
        ]),
      ),
    );
    expect(room.move('bakery', ['mimi', 'bolle', 'pixel'])).toBe(true);

    const [stage] = device.of('stage');
    expect(stage?.place).toEqual({ id: 'bakery', name: 'Backstube', art: 'bakery', price: 0, open: true });
    expect(stage?.cast.map((character) => character.id)).toEqual(['mimi', 'bolle', 'pixel']);
    expect(device.phases().at(-1)).toBe('thinking');

    await h.clock.advance(20_000);
    // Whoever is not in the room cannot speak, whatever the model returns.
    expect(device.lines().slice(-2)).toEqual([
      'bolle: Willkommen in meiner Backstube!',
      'mimi: Ähm, hier riecht es gut.',
    ]);
    expect(systemOf(1)).toContain('The room plays here: Bakery (the child knows the place as "Backstube").');
    expect(systemOf(1)).not.toContain('## flora');
    expect(promptOf(1)).toContain('The child has just moved the room to this place.');
    expect(promptOf(1)).toContain('Bolle is at home here and has the first word.');
    expect(promptOf(1)).toContain('Occasion in this place: The oven timer rings.');
    expect(promptOf(1)).not.toContain('New in the room');
    expect(promptOf(1)).toContain('Flora (not in the room now) (to Kim): Schön, dass du da bist.');

    expect(rooms.getRoomSetup(h.db, child.id)).toMatchObject({ backdrop: 'bakery', cast: ['mimi', 'bolle', 'pixel'] });
    expect([...rooms.occasionsMet(h.db, child.id, 'bakery').keys()]).toEqual(['timer']);
    // The next visit starts where the child left.
    room.end('left');
    expect(h.app.rooms.snapshotOf(child)).toMatchObject({ place: { id: 'bakery' }, cast: [{ id: 'mimi' }, {}, {}] });
  });

  it('lets characters that are new in the room say hello', async () => {
    const { room } = await returning(
      (child) => rooms.saveRoomChoice(h.db, child.id, 'cutter', ['knurr', 'mimi', 'pixel']),
      scene([['knurr', 'Ahoi Kim!']]),
    );
    expect(promptOf(0)).toContain("Käpt'n Knurr is at home here and has the first word.");
    expect(room.move('cutter', ['knurr', 'mimi', 'pixel', 'flora', 'bolle'])).toBe(true);
    await h.clock.advance(0);
    expect(promptOf(1)).toContain('The child has just changed who is in the room.');
    expect(promptOf(1)).toContain('New in the room: Flora, Bolle. They say hello to the child');
  });

  it('takes up one occasion with the greeting and the first idle scene, a different one each time', async () => {
    const { room, child } = await returning();
    expect(promptOf(0)).toContain('Occasion in this place: Something small lies under the rug');
    await h.clock.advance(IDLE_AFTER);
    expect(promptOf(1)).toContain('Occasion in this place: The window shows the weather.');
    await h.clock.advance(20_000 + IDLE_AFTER);
    expect(promptOf(2)).toContain('for the second time in a row');
    expect(promptOf(2)).not.toContain('Occasion in this place');
    // An answer to the child never carries one: the scene is about what the child wrote.
    room.message('Ich mag Dinosaurier', null);
    await h.clock.advance(0);
    expect(promptOf(3)).not.toContain('Occasion in this place');
    expect([...rooms.occasionsMet(h.db, child.id, 'box-room').keys()]).toEqual(['under-rug', 'window-weather']);
  });

  it('does not count an occasion as met when the director never got to use it', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    h.llm.next(answer.fail('format'), answer.fail('format'));
    const device = listener();
    h.app.rooms.enter(child).attach(device.subscriber);
    await h.clock.advance(20_000);
    expect(device.lines()).toHaveLength(1);
    expect(rooms.occasionsMet(h.db, child.id, 'box-room').size).toBe(0);
  });

  it('plays an arrival scene three times per session and lets further moves take effect without one', async () => {
    const { room, device } = await returning();
    const three = ['bolle', 'pixel', 'mimi'];
    const places = ['bakery', 'cutter', 'tree-house'];
    for (const [index, place] of places.entries()) {
      expect(room.move(place, three)).toBe(true);
      await h.clock.advance(20_000);
      expect(h.llm.calls).toHaveLength(2 + index);
    }
    expect(MAX_ARRIVAL_SCENES).toBe(3);

    expect(room.move('box-room', three)).toBe(true);
    await h.clock.advance(20_000);
    expect(h.llm.calls).toHaveLength(4);
    expect(device.of('stage').at(-1)?.place.id).toBe('box-room');
    expect(device.phases().at(-1)).toBe('waiting');
    // The next scene simply plays there.
    await h.clock.advance(IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(5);
    expect(systemOf(4)).toContain('The room plays here: Box room');
    expect(promptOf(4)).toContain('It has been quiet for a while.');
  });

  it('treats a move like sending: the running call is aborted and what was not shown is dropped', async () => {
    const { room, device } = await returning();
    h.llm.next(answer.hang());
    room.message('Wartet mal', null);
    await h.clock.advance(0);
    expect(h.llm.calls[1]?.request.signal?.aborted).toBe(false);
    h.llm.next(
      answer.ok(
        scene([
          ['knurr', 'Alle Mann an Deck!'],
          ['mimi', 'Hier schaukelt es.'],
        ]),
      ),
    );
    room.move('cutter', ['knurr', 'mimi', 'pixel']);
    await h.clock.advance(0);
    expect(h.llm.calls[1]?.request.signal?.aborted).toBe(true);
    expect(device.lines().at(-1)).toBe('knurr: Alle Mann an Deck!');

    // The child moves on before the second bubble: it is never shown.
    room.move('tree-house', ['flora', 'mimi', 'pixel']);
    await h.clock.advance(20_000);
    expect(device.lines()).not.toContain('mimi: Hier schaukelt es.');
    expect(rooms.history(h.db, room.child.id, 50).map((message) => message.text)).not.toContain('Hier schaukelt es.');
  });

  it('needs no scene when the board is confirmed as it was or only the seats are swapped', async () => {
    const { room, child, device } = await returning();
    room.board(true);
    expect(room.move('box-room', ['bolle', 'pixel', 'flora', 'knurr', 'mimi'])).toBe(true);
    await h.clock.advance(20_000);
    expect(device.of('stage')).toHaveLength(0);
    expect(rooms.getRoomSetup(h.db, child.id).cast).toBeNull();

    expect(room.move('box-room', ['mimi', 'pixel', 'flora', 'knurr', 'bolle'])).toBe(true);
    await h.clock.advance(20_000);
    expect(device.of('stage')[0]?.cast.map((character) => character.id)).toEqual([
      'mimi',
      'pixel',
      'flora',
      'knurr',
      'bolle',
    ]);
    expect(h.llm.calls).toHaveLength(1);
    // Neither used up one of the three arrival scenes.
    for (const place of ['bakery', 'cutter', 'tree-house']) {
      room.move(place, ['bolle', 'pixel', 'mimi']);
      await h.clock.advance(20_000);
    }
    expect(h.llm.calls).toHaveLength(4);
  });

  it('refuses a choice that is not on offer and leaves the room as it is', async () => {
    const { room, child, device } = await returning((kid) =>
      rooms.saveExclusions(h.db, kid.id, ['knurr'], ['bolle', 'pixel', 'flora', 'mimi']),
    );
    for (const [place, cast] of [
      ['moon-base', ['bolle', 'pixel', 'mimi']],
      ['bakery', ['bolle', 'pixel']],
      ['bakery', ['bolle', 'pixel', 'pixel']],
      ['bakery', ['bolle', 'pixel', 'ghost']],
      ['bakery', ['bolle', 'pixel', 'knurr']],
    ] as const) {
      expect(room.move(place, cast), `${place} ${cast}`).toBe(false);
    }
    expect(device.of('stage')).toHaveLength(0);
    expect(h.llm.calls).toHaveLength(1);
    expect(rooms.getRoomSetup(h.db, child.id).backdrop).toBeNull();
    expect(room.snapshot().board?.characters.map((character) => character.id)).toEqual(shipped('knurr'));
  });

  it('shows nothing new behind the open picture board', async () => {
    const { room, device } = await returning();
    h.llm.next(
      answer.ok(
        scene([
          ['bolle', 'Erster Satz.'],
          ['flora', 'Zweiter Satz.'],
        ]),
      ),
    );
    room.message('Hallo', null);
    await h.clock.advance(0);
    room.board(true);
    await h.clock.advance(2 * 60_000);
    expect(device.lines().at(-1)).toBe('bolle: Erster Satz.');
    // Nobody starts talking among themselves while the child is choosing either.
    expect(h.llm.calls).toHaveLength(2);
    room.board(false);
    expect(device.lines().at(-1)).toBe('flora: Zweiter Satz.');
  });

  it('lets an excluded character leave before the next scene', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    h.llm.next(answer.ok(GREETING));
    const room = h.app.rooms.enter(child);
    const device = listener();
    room.attach(device.subscriber);
    await h.clock.advance(0);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);

    // Flora's line of the greeting is still waiting when the parents exclude her.
    rooms.saveExclusions(h.db, child.id, ['flora'], ['bolle', 'pixel', 'knurr', 'mimi']);
    h.app.rooms.restage(child.id);
    const stage = device.of('stage').at(-1);
    expect(stage?.cast.map((character) => character.id)).toEqual(['bolle', 'pixel', 'knurr', 'mimi']);
    expect(stage?.board?.characters.map((character) => character.id)).toEqual(shipped('flora'));
    await h.clock.advance(20_000);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
    expect(device.phases().at(-1)).toBe('waiting');

    room.message('Wo ist Flora?', 'flora');
    await h.clock.advance(0);
    expect(systemOf(1)).not.toContain('## flora');
    expect(promptOf(1)).not.toContain('The child clicked on');
    expect(castOf(room)).toEqual(['bolle', 'pixel', 'knurr', 'mimi']);
  });

  it('asks the director again when the cast changes under a scene it is still writing', async () => {
    const { room, child, device } = await returning();
    h.llm.next(answer.hang(), answer.ok(scene([['bolle', 'Da bin ich.']])));
    room.message('Hallo Flora', 'flora');
    await h.clock.advance(0);
    rooms.saveExclusions(h.db, child.id, ['flora'], ['bolle', 'pixel', 'knurr', 'mimi']);
    h.app.rooms.restage(child.id);
    await h.clock.advance(0);
    expect(h.llm.calls[1]?.request.signal?.aborted).toBe(true);
    expect(systemOf(2)).not.toContain('## flora');
    expect(promptOf(2)).toContain('The child has just written.');
    expect(promptOf(2)).not.toContain('The child clicked on');
    expect(device.lines().at(-1)).toBe('bolle: Da bin ich.');
  });

  it('only updates the board when the parents exclude someone who is not in the room', async () => {
    const { room, child, device } = await returning((kid) =>
      rooms.saveRoomChoice(h.db, kid.id, 'bakery', ['bolle', 'pixel', 'mimi']),
    );
    h.llm.next(
      answer.ok(
        scene([
          ['bolle', 'Erster Satz.'],
          ['mimi', 'Zweiter Satz.'],
        ]),
      ),
    );
    room.message('Hallo', null);
    await h.clock.advance(0);
    rooms.saveExclusions(h.db, child.id, ['flora'], ['bolle', 'pixel', 'mimi']);
    h.app.rooms.restage(child.id);
    expect(
      device
        .of('stage')
        .at(-1)
        ?.board?.characters.map((character) => character.id),
    ).toEqual(shipped('flora'));
    // The scene that was playing goes on.
    await h.clock.advance(20_000);
    expect(device.lines().at(-1)).toBe('mimi: Zweiter Satz.');
  });
});

describe('when the model lets the room down', () => {
  it('asks once more after an unusable answer and uses the second one', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.ok(scene([['nobody', 'Ich bin nicht im Raum.']])), answer.ok(scene([['mimi', 'Hallo.']])));
    room.message('Hallo', null);
    await h.clock.advance(0);
    expect(device.lines().at(-1)).toBe('mimi: Hallo.');
    expect(promptOf(2)).toContain('Your previous answer did not fit the output rules.');
  });

  it('lets the addressed character say a prepared line after two unusable answers', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.fail('format'), answer.ok(scene([['flora', 'Schau mal: www.example.com']])));
    room.message('Hallo Flora', 'flora');
    await h.clock.advance(0);
    expect(device.lines().at(-1)).toBe('flora: Oh, mein Notizbuch ist mir gerade weggerutscht. Einen Moment!');
    expect(h.llm.calls).toHaveLength(3);
    expect(device.phases().at(-1)).toBe('playing');
  });

  it('stays quiet instead of saying a prepared line out of the blue', async () => {
    const { device } = await entered();
    h.llm.next(answer.fail('format'), answer.fail('format'));
    await h.clock.advance(IDLE_AFTER);
    expect(h.llm.calls).toHaveLength(3);
    expect(device.lines()).toHaveLength(3);
    expect(device.phases().at(-1)).toBe('waiting');
  });

  it('lets the characters rest after three provider failures in a row and tells the parents why', async () => {
    const { room, device } = await entered();
    h.llm.next(answer.fail('credentials'), answer.fail('credentials'), answer.fail('credentials'));
    room.message('Eins', null);
    await h.clock.advance(20_000);
    room.message('Zwei', null);
    await h.clock.advance(20_000);
    // A provider that does not answer is not asked twice for the same step.
    expect(h.llm.calls).toHaveLength(3);
    expect(device.phases().at(-1)).toBe('waiting');
    room.message('Drei', null);
    await h.clock.advance(0);
    expect(device.phases().at(-1)).toBe('resting');
    expect(rooms.listNotices(h.db)).toEqual([{ kind: 'provider-failing', at: h.clock.now, detail: 'credentials' }]);

    // While resting, messages are kept but the model is left alone for a minute.
    room.message('Vier', null);
    await h.clock.advance(REST_SPAN - 1);
    expect(h.llm.calls).toHaveLength(4);
    expect(device.phases().at(-1)).toBe('resting');
    await h.clock.advance(1);
    h.llm.next(answer.ok(scene([['bolle', 'Da sind wir wieder!']])));
    room.message('Fünf', null);
    await h.clock.advance(0);
    expect(device.lines().at(-1)).toBe('bolle: Da sind wir wieder!');
    expect(promptOf(4)).toMatch(/Kim: Vier\n.*Kim: Fünf/);
  });

  it('does not count an unusable answer as a provider failure', async () => {
    const { room, device } = await entered();
    for (let i = 0; i < 4; i++) {
      h.llm.next(answer.fail('format'), answer.fail('format'));
      room.message(`Nachricht ${i}`, null);
      await h.clock.advance(20_000);
    }
    expect(device.phases()).not.toContain('resting');
    expect(rooms.listNotices(h.db)).toEqual([]);
  });
});
