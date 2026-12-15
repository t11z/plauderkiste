import { type Child, type Emoji, readingPause, revealDuration, type Scene } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { IDLE_AFTER, REACTION_WAIT, REST_SPAN, type Room, SILENCE_END, TYPING_SPAN } from '../src/engine/room.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener } from './helpers.ts';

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

const promptOf = (index: number) => h.llm.calls[index]?.request.prompt ?? '';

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

  it('greets a returning child differently and says how long it was away', async () => {
    const { room, child } = await entered();
    room.end('left');
    h.clock.now += 3 * 60 * 60_000;
    h.llm.next(answer.ok(GREETING));
    h.app.rooms.enter(child).attach(listener('connection-2').subscriber);
    await h.clock.advance(0);
    expect(promptOf(1)).toContain('The child enters the room, 3 hours after the last visit.');
    expect(promptOf(1)).toContain('Bolle (to Kim): Hallo Kim!');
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

  it('leave the provider settings for thinking alone', async () => {
    await entered();
    expect(h.llm.calls[0]?.request.reasoning).toBeUndefined();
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
