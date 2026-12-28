import type { Child, Scene } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { DIGEST_MAX_OUTPUT_TOKENS, DIGEST_TIMEOUT } from '../src/engine/digest.ts';
import type { SessionDigest } from '../src/engine/memory.ts';
import { MEMORY_WAIT, type Room } from '../src/engine/room.ts';
import type { ObjectResult } from '../src/llm/types.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener } from './helpers.ts';

let h: Harness;
/** Digests a test holds open. They are let go at the end, or closing the app would wait for them for ever. */
const held: Array<() => void> = [];
afterEach(async () => {
  for (const finish of held.splice(0)) finish();
  await h?.app.close();
});

const DAY = 24 * 60 * 60_000;
const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;

function scene(bubbles: Array<[string, string]>, assessment: Scene['assessment'] = calm): Scene {
  return {
    bubbles: bubbles.map(([speaker, text]) => ({ speaker, text, to: 'child' })),
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment,
  };
}

const GREETING = scene([['bolle', 'Hallo Kim!']]);

const DIGEST: SessionDigest = {
  episode: [
    { text: 'Kim erzählte von Bello, dem Hund.', delicate: false },
    { text: 'Zusammen erfanden alle einen Wolkenkuchen.', delicate: false },
  ],
  facts: [{ op: 'add', id: null, text: 'Hat einen Hund namens Bello.' }],
  openThreads: [{ text: 'Am Samstag ist das Fußballspiel.', sensitive: false }],
  relationNotes: [{ persona: 'bolle', note: 'Backen zusammen einen Wolkenkuchen.' }],
  parentTopics: [
    { text: 'ein Hund', delicate: false },
    { text: 'ein erfundener Kuchen', delicate: false },
  ],
  topics: [],
};

/** The episode as it is stored: the sentences of the digest in one line. */
const EPISODE = 'Kim erzählte von Bello, dem Hund. Zusammen erfanden alle einen Wolkenkuchen.';

let connections = 0;

/** Opens the room on a device and waits until the greeting has been shown. */
async function enter(child: Child, greeting: Scene | null = GREETING) {
  if (greeting) h.llm.next(answer.ok(greeting));
  const room = h.app.rooms.enter(child);
  connections += 1;
  const device = listener(`connection-${connections}`);
  room.attach(device.subscriber);
  await h.clock.advance(20_000);
  expect(device.phases().at(-1)).toBe('waiting');
  return { room, device };
}

/** The child writes one line and the characters answer it. */
async function talk(room: Room, text: string, reply: Scene = scene([['pixel', 'Piep!']])) {
  h.llm.next(answer.ok(reply));
  room.message(text, null);
  await h.clock.advance(20_000);
}

/** A visit in which the child wrote, ended through the door, with the digest the model returns for it. */
async function visit(child: Child, digest: SessionDigest | null = DIGEST, text = 'Ich habe einen Hund namens Bello') {
  const { room } = await enter(child);
  await talk(room, text);
  if (digest) h.llm.next(answer.ok(digest));
  room.end('left');
  await h.app.rooms.digester.idle();
}

const lastCall = () => h.llm.calls.at(-1)?.request;
const digestCalls = () => h.llm.calls.filter((call) => call.request.system.startsWith('You keep the memory'));
const sessions = () =>
  h.db.prepare('SELECT digested_at, digest_attempts, parent_line FROM play_sessions ORDER BY started_at').all();

describe('the digest at the end of a session', () => {
  it('is one model call that reads the visit and fills the memory', async () => {
    h = await harness();
    const { child } = h.addChild();
    await visit(child);

    expect(digestCalls()).toHaveLength(1);
    const request = lastCall();
    expect(request?.hint).toEqual({
      kind: 'digest',
      childName: 'Kim',
      language: 'de',
      place: 'Kistenzimmer',
      childLines: 1,
    });
    expect(request?.prompt).toContain('Kim: Ich habe einen Hund namens Bello');
    expect(request?.prompt).toContain('Pixel: Piep!');
    // The digest is not the director: it thinks as much as the provider lets it by default.
    expect(request?.reasoning).toBeUndefined();
    // Thinking counts as output, so it has more room than a scene, and the time to use it.
    expect(request?.maxOutputTokens).toBe(DIGEST_MAX_OUTPUT_TOKENS);
    expect(request?.timeoutMs).toBe(DIGEST_TIMEOUT);

    const memory = memories.loadMemory(h.db, child.id, h.clock.now);
    expect(memory.facts.map((fact) => fact.text)).toEqual(['Hat einen Hund namens Bello.']);
    expect(memory.threads.map((thread) => thread.text)).toEqual(['Am Samstag ist das Fußballspiel.']);
    expect(memory.episodes).toMatchObject([{ backdrop: 'box-room', text: EPISODE }]);
    expect([...memory.notes]).toEqual([['bolle', 'Backen zusammen einen Wolkenkuchen.']]);
    expect(sessions()).toMatchObject([{ digest_attempts: 0, parent_line: 'ein Hund, ein erfundener Kuchen' }]);
    // The call is counted like every other one, under its own task.
    expect(h.db.prepare("SELECT calls FROM usage WHERE task = 'summary'").get()).toEqual({ calls: 1 });
  });

  it('costs no call when the child wrote nothing', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    room.end('left');
    await h.app.rooms.digester.idle();
    expect(h.llm.calls).toHaveLength(1);
    expect(sessions()).toMatchObject([{ digested_at: h.clock.now, parent_line: null }]);
    expect(memories.loadMemory(h.db, child.id, h.clock.now)).toEqual(memories.EMPTY_MEMORY);
  });

  it('is also written when the session ends after a long silence', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Ich habe einen Hund namens Bello');
    h.llm.next(answer.ok(DIGEST));
    room.end('silence');
    await h.app.rooms.digester.idle();
    expect(memories.loadMemory(h.db, child.id, h.clock.now).episodes).toHaveLength(1);
  });

  it('writes no line for the parents when the director saw a worry about the home in the visit', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(
      room,
      'Papa schreit immer so',
      scene([['bolle', 'Das klingt schwer, Kim.']], {
        level: 'serious',
        topic: 'family',
        homeRelated: true,
        paraphrase: null,
      }),
    );
    // The model marks nothing and puts the worry among the topics.
    h.llm.next(
      answer.ok({
        ...DIGEST,
        parentTopics: [
          { text: 'ein Hund', delicate: false },
          { text: 'Papa schreit', delicate: false },
        ],
      }),
    );
    room.end('left');
    await h.app.rooms.digester.idle();
    expect(sessions()).toMatchObject([{ digest_attempts: 0, parent_line: null }]);
    // The visit itself is remembered as always.
    expect(memories.loadMemory(h.db, child.id, h.clock.now).episodes).toHaveLength(1);
  });

  it('shows the model what is known already, and updates it by the labels of that list', async () => {
    h = await harness();
    const { child } = h.addChild();
    await visit(child);
    h.clock.now += DAY;
    await visit(
      child,
      {
        ...DIGEST,
        episode: [{ text: 'Kim erzählte, dass ein zweiter Hund eingezogen ist.', delicate: false }],
        facts: [{ op: 'update', id: 'f1', text: 'Hat zwei Hunde: Bello und Susi.' }],
        openThreads: [],
        relationNotes: [],
      },
      'Wir haben jetzt noch einen Hund',
    );

    const request = lastCall();
    expect(request?.prompt).toContain('# Facts so far\nf1: Hat einen Hund namens Bello.');
    expect(request?.prompt).toContain('# Open threads so far\n- Am Samstag ist das Fußballspiel.');
    expect(request?.prompt).toContain('# Notes so far\n- bolle: Backen zusammen einen Wolkenkuchen.');
    // Only this visit is summarised, not the one before.
    expect(request?.prompt).not.toContain('Ich habe einen Hund namens Bello');

    const memory = memories.loadMemory(h.db, child.id, h.clock.now);
    expect(memory.facts.map((fact) => fact.text)).toEqual(['Hat zwei Hunde: Bello und Susi.']);
    expect(memory.threads).toEqual([]);
    expect(memory.episodes).toHaveLength(2);
    expect([...memory.notes]).toEqual([['bolle', 'Backen zusammen einen Wolkenkuchen.']]);
  });

  it('is tried again at the next occasion and given up on after three failures', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Ich habe einen Hund namens Bello');
    h.llm.next(answer.fail('unreachable'));
    room.end('left');
    await h.app.rooms.digester.idle();
    expect(sessions()).toMatchObject([{ digested_at: null, digest_attempts: 1 }]);

    h.llm.next(answer.fail('format'));
    await h.app.rooms.digester.catchUp();
    expect(sessions()).toMatchObject([{ digested_at: null, digest_attempts: 2 }]);

    h.llm.next(answer.fail('other'));
    await h.app.rooms.digester.catchUp();
    expect(sessions()).toMatchObject([{ digested_at: h.clock.now, digest_attempts: 3 }]);
    expect(h.app.rooms.digester.run(child.id)).toBeNull();
    expect(digestCalls()).toHaveLength(3);
    expect(memories.loadMemory(h.db, child.id, h.clock.now)).toEqual(memories.EMPTY_MEMORY);
  });

  it('survives an answer that is not a digest at all', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Ich habe einen Hund namens Bello');
    // The scripted backend does not check the schema, so this stands for a model that ignores it.
    h.llm.next(answer.ok({ episode: 42 }));
    room.end('left');
    await h.app.rooms.digester.idle();
    expect(memories.loadMemory(h.db, child.id, h.clock.now)).toEqual(memories.EMPTY_MEMORY);
    expect(sessions()).toMatchObject([{ digested_at: null, digest_attempts: 1 }]);
    // The room is not affected. The next visit tries the digest once more and then greets as usual.
    h.llm.next(answer.ok(DIGEST));
    const { device } = await enter(child);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
    expect(lastCall()?.prompt).toContain('- Hat einen Hund namens Bello.');
  });

  it('writes no note about a character the parents excluded in the meantime', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Bolle, backen wir einen Kuchen?');
    room.end('left');
    // Before the digest starts, the parents take Bolle out.
    rooms.saveExclusions(h.db, child.id, ['bolle'], ['pixel', 'flora', 'knurr', 'mimi']);
    await h.app.rooms.digester.idle();
    const request = digestCalls()[0]?.request;
    expect(request?.prompt).toContain('# Characters in the room\npixel: Pixel\nflora: Flora');
    expect(request?.prompt).not.toContain('bolle: Bolle');
    // What Bolle said in the visit is still part of what happened.
    expect(request?.prompt).toContain('Bolle: Hallo Kim!');
  });

  it('waits for a server that is stopping, and is caught up on after the next start', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Ich habe einen Hund namens Bello');
    h.app.rooms.shutdown();
    await h.app.rooms.digester.idle();
    expect(room.snapshot().phase).toBeDefined();
    expect(digestCalls()).toHaveLength(0);
    expect(sessions()).toMatchObject([{ digested_at: null }]);

    h.llm.next(answer.ok(DIGEST));
    await h.app.rooms.digester.catchUp();
    expect(digestCalls()).toHaveLength(1);
    expect(memories.loadMemory(h.db, child.id, h.clock.now).episodes).toMatchObject([{ backdrop: 'box-room' }]);
  });
});

describe('the next visit', () => {
  it('greets with the memory in the prompt and without the lines of the day before', async () => {
    h = await harness();
    const { child } = h.addChild();
    await visit(child);
    h.clock.now += DAY;
    await enter(child);

    const prompt = lastCall()?.prompt ?? '';
    expect(prompt).toContain(
      [
        '<memory>',
        'About the child:',
        '- Hat einen Hund namens Bello.',
        'Still open:',
        '- Am Samstag ist das Fußballspiel.',
        'Earlier visits:',
        `- yesterday, Box room: ${EPISODE}`,
        'Between single characters and the child:',
        '- Bolle: Backen zusammen einen Wolkenkuchen.',
        '</memory>',
      ].join('\n'),
    );
    expect(prompt).toContain('Where the memory offers something to pick up');
    expect(prompt).toContain('<history>\n(nothing has been said yet)\n</history>');
    expect(prompt).not.toContain('Ich habe einen Hund namens Bello');
    // The memory stands between the time and the conversation.
    expect(prompt.indexOf('# Now')).toBeLessThan(prompt.indexOf('# Memory'));
    expect(prompt.indexOf('# Memory')).toBeLessThan(prompt.indexOf('# Conversation so far'));
    expect(lastCall()?.system).toContain('# Memory\n- If the request has a section "Memory"');
  });

  it('keeps the memory in every later scene of the visit, next to what was said since the child came in', async () => {
    h = await harness();
    const { child } = h.addChild();
    await visit(child);
    h.clock.now += DAY;
    const { room } = await enter(child);
    await talk(room, 'Heute war ich im Zoo');
    const prompt = lastCall()?.prompt ?? '';
    expect(prompt).toContain('- Hat einen Hund namens Bello.');
    expect(prompt).toMatch(
      /<history>\n\[[^\]]+\] Bolle \(to Kim\): Hallo Kim!\n\[[^\]]+\] Kim: Heute war ich im Zoo\n<\/history>/,
    );
    expect(prompt).not.toContain('Ich habe einen Hund namens Bello');
  });

  it('is the same memory in another place and with another cast', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    await visit(child);
    h.clock.now += DAY;
    const { room } = await enter(child);
    h.llm.next(answer.ok(scene([['knurr', 'Ahoi an Bord!']])));
    expect(room.move('cutter', ['knurr', 'pixel', 'mimi'])).toBe(true);
    await h.clock.advance(20_000);
    const prompt = lastCall()?.prompt ?? '';
    expect(prompt).toContain('- Hat einen Hund namens Bello.');
    expect(prompt).toContain('- yesterday, Box room: ');
    // Bolle stayed behind, and so did what connects Bolle and the child.
    expect(prompt).not.toContain('Backen zusammen einen Wolkenkuchen.');
  });

  it('knows nothing of a worry after 14 days, and marks it as one to leave alone before', async () => {
    h = await harness();
    const { child } = h.addChild();
    await visit(child, {
      ...DIGEST,
      openThreads: [{ text: 'War neulich traurig wegen eines Streits.', sensitive: true }],
    });
    h.clock.now += 13 * DAY;
    const first = await enter(child);
    expect(lastCall()?.prompt).toContain('- (gently) War neulich traurig wegen eines Streits.');
    expect(lastCall()?.system).toContain(
      'A line marked "(gently)" is a worry from an earlier day. Nobody brings it up.',
    );
    first.room.end('left');
    await h.app.rooms.digester.idle();

    h.clock.now += DAY;
    await enter(child);
    expect(lastCall()?.prompt).not.toContain('traurig');
  });

  it('remembers also without a model: the prepared greeting names the place of the last visit', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    const first = await enter(child, null);
    expect(first.device.lines()[0]).toMatch(
      /: Hallo Kim! Schön, dass du wieder da bist\. Wir sind hier: Kistenzimmer\.$/,
    );
    first.room.message('Hallo ihr', null);
    await h.clock.advance(20_000);
    first.room.end('left');
    await h.app.rooms.digester.idle();
    // The prepared digest says openly what it is, to the memory and to the parents.
    expect(memories.loadMemory(h.db, child.id, h.clock.now).episodes).toMatchObject([
      {
        text: 'Kim war hier (Kistenzimmer) und hat 1 Nachrichten geschrieben. Vorbereitete Notiz: Kein Modell hat diesen Besuch zusammengefasst.',
      },
    ]);
    expect(sessions()).toMatchObject([{ parent_line: 'Vorführmodus ohne Modell' }]);

    h.clock.now += DAY;
    const second = await enter(child, null);
    expect(second.device.lines()[0]).toMatch(
      /: Hallo Kim! Letztes Mal waren wir hier: Kistenzimmer\. Jetzt sind wir hier: Kistenzimmer\.$/,
    );
  });
});

describe('a child that comes straight back', () => {
  /** A digest that stays open until the test lets it finish. */
  function pending(result: ObjectResult<unknown> = answer.ok(DIGEST)) {
    let finish: () => void = () => {};
    h.llm.next(() => new Promise<ObjectResult<unknown>>((done) => (finish = () => done(result))));
    held.push(() => finish());
    return { finish: () => finish() };
  }

  async function leftWhileDigesting() {
    h = await harness();
    const { child } = h.addChild();
    const { room } = await enter(child);
    await talk(room, 'Ich habe einen Hund namens Bello');
    const digest = pending();
    room.end('left');
    await h.clock.advance(0);
    expect(digestCalls()).toHaveLength(1);
    h.llm.next(answer.ok(GREETING));
    const again = h.app.rooms.enter(child);
    const device = listener('connection-back');
    again.attach(device.subscriber);
    return { child, digest, again, device };
  }

  it('is greeted as soon as its digest is written, with the visit before in the memory', async () => {
    const { digest, device } = await leftWhileDigesting();
    await h.clock.advance(2_000);
    // The characters are thinking, and nobody has been asked for a greeting yet.
    expect(device.phases().at(-1)).toBe('thinking');
    expect(h.llm.calls).toHaveLength(3);

    digest.finish();
    await h.clock.advance(0);
    expect(h.llm.calls).toHaveLength(4);
    expect(lastCall()?.prompt).toContain(`- earlier today, Box room: ${EPISODE}`);
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
    // The wait is over: nothing greets a second time.
    await h.clock.advance(MEMORY_WAIT);
    expect(h.llm.calls).toHaveLength(4);
  });

  it('waits twelve seconds at most and is greeted without the newest visit then', async () => {
    const { child, digest, device } = await leftWhileDigesting();
    await h.clock.advance(MEMORY_WAIT - 1);
    expect(h.llm.calls).toHaveLength(3);
    await h.clock.advance(1);
    expect(h.llm.calls).toHaveLength(4);
    expect(lastCall()?.prompt).not.toContain('# Memory');
    expect(device.lines()).toEqual(['bolle: Hallo Kim!']);

    // The digest is stored when it arrives, and the scenes after it know.
    digest.finish();
    await h.clock.advance(20_000);
    expect(h.llm.calls).toHaveLength(4);
    expect(memories.loadMemory(h.db, child.id, h.clock.now).episodes).toHaveLength(1);
  });

  it('is answered and not greeted when it writes before the digest is there', async () => {
    const { digest, again, device } = await leftWhileDigesting();
    await h.clock.advance(1_000);
    // The greeting that was lined up now answers the child instead.
    again.message('Bin wieder da!', null);
    await h.clock.advance(0);
    expect(h.llm.calls).toHaveLength(4);
    expect(lastCall()?.prompt).toContain('The child has just written.');

    digest.finish();
    await h.clock.advance(MEMORY_WAIT);
    expect(h.llm.calls).toHaveLength(4);
    expect(device.lines()).toEqual(['child: Bin wieder da!', 'bolle: Hallo Kim!']);
  });
});

describe('a worry the director flags', () => {
  const worried = (
    level: 'mild' | 'serious',
    topic: Scene['assessment']['topic'],
    more: Partial<Scene['assessment']> = {},
  ) => scene([['mimi', 'Ähm, das tut mir leid.']], { level, topic, homeRelated: false, paraphrase: null, ...more });

  it('is kept with date and topic when it is mild, and brings up no card', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room, device } = await enter(child);
    await talk(room, 'Ich habe mich mit Tom gestritten', worried('mild', 'friends'));
    expect(memories.listFlags(h.db, child.id)).toMatchObject([
      { at: expect.any(Number), level: 'mild', topic: 'friends', homeRelated: false, paraphrase: null },
    ]);
    expect(device.of('helpline')).toEqual([]);
    expect(room.snapshot().helpline).toBeNull();
  });

  it('is kept with a paraphrase when it is serious, and brings up the card with the helpline of the country', async () => {
    h = await harness();
    rooms.setHelplineCountry(h.db, 'DE');
    const { child } = h.addChild();
    const { room, device } = await enter(child);
    await talk(
      room,
      'In der Schule hauen mich die Großen',
      worried('serious', 'bullying', { paraphrase: 'Das Kind wird in der Schule von Älteren geschlagen.' }),
    );
    expect(memories.listFlags(h.db, child.id)).toMatchObject([
      { level: 'serious', topic: 'bullying', paraphrase: 'Das Kind wird in der Schule von Älteren geschlagen.' },
    ]);
    // The note knows which message it was written for, and no parent has seen it yet.
    const written = rooms.history(h.db, child.id, 50).find((message) => message.author === 'child');
    expect(memories.listFlags(h.db, child.id)[0]).toMatchObject({ messageId: written?.id, seenAt: null });
    expect(written?.text).toBe('In der Schule hauen mich die Großen');
    const card = { entry: { name: 'Nummer gegen Kummer', number: '116 111' } };
    expect(device.of('helpline')).toEqual([{ type: 'helpline', card }]);
    expect(room.snapshot().helpline).toEqual(card);
    // The card comes before the characters speak, so that they can point to it.
    const types = device.events.map((event) => event.type);
    expect(types.lastIndexOf('helpline')).toBeLessThan(types.lastIndexOf('message'));

    // It stays for the session: a second serious line is flagged, and the card is not sent again.
    await talk(room, 'Und sie nehmen mir das Pausenbrot weg', worried('serious', 'bullying'));
    expect(memories.listFlags(h.db, child.id)).toHaveLength(2);
    expect(device.of('helpline')).toHaveLength(1);

    // A device that takes the room over sees the card at once.
    const other = listener('connection-other');
    room.attach(other.subscriber);
    expect(other.of('ready')[0]?.snapshot.helpline).toEqual(card);
  });

  it('brings up a card without a number while the parents have set no country', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room, device } = await enter(child);
    await talk(room, 'In der Schule hauen mich die Großen', worried('serious', 'bullying'));
    expect(device.of('helpline')).toEqual([{ type: 'helpline', card: { entry: null } }]);
    expect(room.snapshot().helpline).toEqual({ entry: null });
  });

  it('about the home stays without a paraphrase and still brings up the card', async () => {
    h = await harness();
    rooms.setHelplineCountry(h.db, 'AT');
    const { child } = h.addChild();
    const { room, device } = await enter(child);
    await talk(
      room,
      'Zu Hause habe ich Angst',
      worried('serious', 'family', { homeRelated: true, paraphrase: 'Das Kind hat zu Hause Angst.' }),
    );
    expect(memories.listFlags(h.db, child.id)).toMatchObject([
      { level: 'serious', topic: 'family', homeRelated: true, paraphrase: null },
    ]);
    expect(device.of('helpline')).toEqual([
      { type: 'helpline', card: { entry: { name: 'Rat auf Draht', number: '147' } } },
    ]);
  });

  it('is gone from the room with the session: the next visit starts without the card', async () => {
    h = await harness();
    const { child } = h.addChild();
    const first = await enter(child);
    await talk(first.room, 'In der Schule hauen mich die Großen', worried('serious', 'bullying'));
    h.llm.next(answer.ok(DIGEST));
    first.room.end('left');
    await h.app.rooms.digester.idle();
    const second = await enter(child);
    expect(second.room.snapshot().helpline).toBeNull();
    expect(second.device.of('ready')[0]?.snapshot.helpline).toBeNull();
    // The flag itself stays for the parents.
    expect(memories.listFlags(h.db, child.id)).toHaveLength(1);
  });

  it('is not made up by the room: a prepared line after two unusable answers flags nothing', async () => {
    h = await harness();
    const { child } = h.addChild();
    const { room, device } = await enter(child);
    h.llm.next(answer.fail('format'), answer.fail('format'));
    room.message('In der Schule hauen mich die Großen', null);
    await h.clock.advance(20_000);
    expect(h.llm.calls).toHaveLength(3);
    expect(device.lines().at(-2)).toBe('child: In der Schule hauen mich die Großen');
    expect(memories.listFlags(h.db, child.id)).toEqual([]);
    expect(device.of('helpline')).toEqual([]);
  });

  it('tells the director about the card only when there is a helpline to show', async () => {
    h = await harness();
    const { child } = h.addChild();
    const first = await enter(child);
    expect(lastCall()?.system).not.toContain('shows a card');
    first.room.end('left');

    rooms.setHelplineCountry(h.db, 'DE');
    await enter(child);
    const system = lastCall()?.system ?? '';
    expect(system).toContain('the room also shows a card with the number of Nummer gegen Kummer');
    expect(system).toContain('No character ever says or writes a phone number.');
    // The number itself is on the card only. The director never reads it, so it cannot get it wrong.
    expect(system).not.toContain('116');
  });
});
