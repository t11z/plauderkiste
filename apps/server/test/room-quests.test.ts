import type { Child, ChildInput } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { Room } from '../src/engine/room.ts';
import * as questRuns from '../src/quest-store.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener, onlyQuests } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const DAY = 24 * 60 * 60_000;
/** A Monday afternoon by the clock of the machine, so that the tests hold in every time zone. */
const MONDAY = new Date(2026, 0, 5, 15).getTime();
const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;

type Device = ReturnType<typeof listener>;
let connections = 0;

/** Lets the scene that is being written or shown play to its end. */
async function rest(device: Device): Promise<void> {
  for (let step = 0; step < 240 && device.phases().at(-1) !== 'waiting'; step += 1) await h.clock.advance(250);
  expect(device.phases().at(-1)).toBe('waiting');
}

/** Opens the room on a device and waits until the greeting has been shown. */
async function enter(child: Child): Promise<{ room: Room; device: Device }> {
  const room = h.app.rooms.enter(child);
  connections += 1;
  const device = listener(`connection-${connections}`);
  room.attach(device.subscriber);
  await rest(device);
  return { room, device };
}

/**
 * A room whose catalogue holds only the named quests, of a child that has been here before. The
 * model is the built-in one of the demo mode unless a test lines up an answer: it takes every offer
 * up and counts every message, so the quests run by the rules of the room alone.
 */
async function visit(ids: string[], profile: Partial<ChildInput> = {}) {
  h = await harness({ content: onlyQuests(...ids), start: MONDAY });
  const { child } = h.addChild(profile);
  rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
  return { child, ...(await enter(child)) };
}

/** The child writes one line, and the scene that answers it is shown to its end. */
async function say(room: Room, device: Device, text: string): Promise<void> {
  room.message(text, null);
  await rest(device);
}

const directorCalls = () => h.llm.calls.filter((call) => !call.request.system.startsWith('You keep the memory'));
const digestCalls = () => h.llm.calls.filter((call) => call.request.system.startsWith('You keep the memory'));
const lastPrompt = () => directorCalls().at(-1)?.request.prompt ?? '';
const runsOf = (child: Child) => questRuns.listRuns(h.db, child.id);
const nameIn = (room: Room, id: string) => room.snapshot().cast.find((character) => character.id === id)?.name ?? '';

/** What the last speaker said at the end of the scene, over as many bubbles as it took. */
function lastWords(device: Device): string {
  const lines = device.lines();
  const by = lines.at(-1)?.split(': ')[0] ?? '';
  const own: string[] = [];
  for (const line of lines.toReversed()) {
    if (!line.startsWith(`${by}: `)) break;
    own.unshift(line.slice(by.length + 2));
  }
  return `${by}: ${own.join(' ')}`;
}

function firstRun(child: Child) {
  const [run] = runsOf(child);
  if (!run) throw new Error('No quest has been drawn.');
  return run;
}

describe('a quest in the room', () => {
  it('is offered after two messages, played with the child, and brings stars once the scene is through', async () => {
    const { room, child, device } = await visit(['naming']);
    await say(room, device, 'Hallo, ich bin wieder da');
    expect(lastPrompt()).not.toContain('# Quest');
    expect(runsOf(child)).toEqual([]);

    await say(room, device, 'Heute war ich lange im Garten');
    expect(lastPrompt()).toContain('# Quest\nThe room has a small game ready.');
    const run = firstRun(child);
    expect(run).toMatchObject({ quest: 'naming', state: 'offered' });
    // The room makes the offer, after a scene that is one bubble shorter for it.
    expect(device.lines().at(-1)).toBe(
      `${run.host}: Ich habe etwas ganz Neues, und es hat noch keinen Namen. Hilfst du mir, einen zu finden?`,
    );
    expect(device.lines().at(-4)).toBe('child: Heute war ich lange im Garten');

    await say(room, device, 'Ja! Vielleicht heißt es Krümelkönig vom Zuckerberg');
    expect(lastPrompt()).toContain('has just offered a small game');
    expect(firstRun(child)).toMatchObject({ state: 'active', contributions: 1 });

    await say(room, device, 'Oder Wolkenkuchen mit ganz viel Sahne obendrauf');
    expect(lastPrompt()).toContain('The child has made 1 of 3 contributions.');
    expect(device.of('stars')).toEqual([]);
    expect(room.snapshot().stars).toBe(0);

    await say(room, device, 'Oder Sonnenschein, weil es so schön gelb leuchtet');
    expect(lastPrompt()).toContain('The child has made 2 of 3 contributions.');
    expect(lastPrompt()).toContain('the game is complete with it');
    expect(firstRun(child)).toMatchObject({ state: 'completed', contributions: 3, stars: 3 });
    // The characters cheer first. The stars come when the room is quiet again, and nothing follows them.
    expect(device.lines().at(-1)).toBe(`${run.host}: Geschafft! Das hat Spaß gemacht, Kim.`);
    const at = device.events.findIndex((event) => event.type === 'stars');
    expect(device.events.slice(at)).toEqual([
      { type: 'stars', earned: 3, total: 3 },
      { type: 'phase', phase: 'waiting' },
    ]);
    expect(device.events.slice(0, at).at(-1)).toMatchObject({ type: 'message' });
    expect(room.snapshot().stars).toBe(3);

    // The quest is over: the next scene knows of none, and a new one is not drawn right away.
    await say(room, device, 'Das war lustig');
    expect(lastPrompt()).not.toContain('# Quest');
    expect(runsOf(child)).toHaveLength(1);
  });

  it('shows a device that connects later the stars the child has', async () => {
    const { room, child, device } = await visit(['naming']);
    for (const text of ['Hallo', 'Ich bin da', 'Ja, gern! Zimtwolke', 'Oder Mohnmond', 'Oder Butterblume'])
      await say(room, device, text);
    const earned = firstRun(child).stars;
    expect(earned).toBeGreaterThan(0);

    const later = listener('connection-later');
    room.attach(later.subscriber);
    expect(later.of('ready')[0]?.snapshot.stars).toBe(earned);
    expect(h.app.rooms.snapshotOf(child).stars).toBe(earned);
  });

  it('adds the words to type itself, as the last bubble of the scene, within the bubbles a scene may have', async () => {
    const { room, child, device } = await visit(['magic-spell']);
    await say(room, device, 'Hallo zusammen');
    await say(room, device, 'Was macht ihr gerade?');
    const run = firstRun(child);
    expect(run).toMatchObject({ quest: 'magic-spell', state: 'offered' });
    const target = run.params.target ?? '';
    expect(target).toBe('Abrakadabra, Deckel, spring auf!');
    const host = nameIn(room, run.host);

    // The model takes the game up with as many bubbles as a scene may have. The room keeps two and adds its own.
    h.llm.next(
      answer.ok({
        bubbles: [
          { speaker: 'bolle', text: 'Oh, wie aufregend!', to: 'child' },
          { speaker: 'flora', text: 'Ich halte die Lampe.', to: 'child' },
          { speaker: 'mimi', text: 'Ich drücke die Daumen.', to: 'child' },
        ],
        reactions: [],
        quest: { state: 'active', contributionCounts: false },
        assessment: calm,
      }),
    );
    await say(room, device, 'Ja, ich versuche es!');
    expect(lastPrompt()).toContain(
      `If the child takes it up, the room itself adds one line right after your scene, spoken by ${host}: the exact words to type.`,
    );
    expect(lastPrompt()).toContain('write at most 2 bubbles yourself');
    expect(device.lines().slice(-3)).toEqual([
      'bolle: Oh, wie aufregend!',
      'flora: Ich halte die Lampe.',
      `${run.host}: ${target}`,
    ]);
    expect(firstRun(child)).toMatchObject({ state: 'active', attempts: 0 });

    // A try that is not quite it: the room says the words once more, and nothing is given away.
    await say(room, device, 'Abrakadabra Deckel spring auf');
    expect(lastPrompt()).toContain(`The words to type: "${target}"`);
    expect(lastPrompt()).toContain('The child has just tried (try 1 of 3)');
    expect(device.lines().slice(-2)).toEqual([`${run.host}: Fast! Versuch es noch einmal.`, `${run.host}: ${target}`]);
    expect(device.of('stars')).toEqual([]);

    await say(room, device, target);
    expect(lastPrompt()).toContain('The child has just typed them exactly right.');
    expect(device.lines().at(-1)).toBe(`${run.host}: Ganz genau, Kim! Es hat geklappt!`);
    expect(device.of('stars')).toEqual([{ type: 'stars', earned: 2, total: 2 }]);
    expect(firstRun(child)).toMatchObject({ state: 'completed', stars: 2 });
  });

  it('keeps the line of the room within the two bubbles of a child that reads slowly', async () => {
    const { room, child, device } = await visit(['magic-spell'], { readingLevel: 1 });
    await say(room, device, 'Hallo zusammen');
    await say(room, device, 'Was macht ihr gerade?');
    const run = firstRun(child);
    h.llm.next(
      answer.ok({
        bubbles: [
          { speaker: 'bolle', text: 'Oh, wie aufregend!', to: 'child' },
          { speaker: 'flora', text: 'Ich halte die Lampe.', to: 'child' },
        ],
        reactions: [],
        quest: { state: 'active', contributionCounts: false },
        assessment: calm,
      }),
    );
    const before = device.lines().length;
    await say(room, device, 'Ja!');
    expect(lastPrompt()).toContain('write at most one bubble yourself');
    expect(device.lines().slice(before)).toEqual([
      'child: Ja!',
      'bolle: Oh, wie aufregend!',
      `${run.host}: ${run.params.target}`,
    ]);
  });

  it('asks the questions of a guessing game itself and counts the answers', async () => {
    const { room, child, device } = await visit(['riddle-time']);
    await say(room, device, 'Hallo zusammen');
    await say(room, device, 'Was macht ihr gerade?');
    await say(room, device, 'Ja, ich rate mit!');
    const rounds = firstRun(child).params.rounds ?? [];
    expect(rounds.length).toBeGreaterThanOrEqual(2);
    const host = firstRun(child).host;
    expect(device.lines().at(-1)).toBe(`${host}: ${rounds[0]?.q}`);

    for (const [index, round] of rounds.entries()) {
      await say(room, device, round.a[0] ?? '');
      expect(lastPrompt()).toContain(`The question was: "${round.q}" The answer that counts: "${round.a[0]}".`);
      expect(lastPrompt()).toContain('The child has just answered it right.');
      const next = rounds[index + 1];
      if (next) expect(device.lines().at(-1)).toBe(`${host}: ${next.q}`);
    }
    const stars = Math.min(rounds.length, 3);
    expect(firstRun(child)).toMatchObject({ state: 'completed', stars });
    expect(device.of('stars')).toEqual([{ type: 'stars', earned: stars, total: stars }]);
    expect(device.lines().slice(-2)).toEqual([
      `${host}: Richtig, Kim!`,
      `${host}: Das war die letzte. Gut gespielt, Kim!`,
    ]);
  });

  it('makes an offer again that the child did not get to see', async () => {
    // A long offer takes two bubbles for a child that begins to read.
    const { room, child, device } = await visit(['magic-spell'], { readingLevel: 1 });
    await say(room, device, 'Hallo zusammen');

    room.message('Heute war ich lange im Garten', null);
    // The offer has begun, and before its question appears, the child has sent its next line.
    for (let step = 0; step < 240 && !device.lines().at(-1)?.includes('alte Schatzkiste'); step += 1)
      await h.clock.advance(250);
    expect(lastPrompt()).toContain('The room has a small game ready.');
    expect(device.lines().at(-1)).toContain('Ich habe eine alte Schatzkiste gefunden!');
    expect(device.lines().some((line) => line.includes('Machst du mit?'))).toBe(false);
    room.message('Und dort saß ein Igel', null);
    await h.clock.advance(0);
    expect(firstRun(child)).toMatchObject({ state: 'drawn' });
    expect(lastPrompt()).toContain('The room has a small game ready.');

    await rest(device);
    expect(firstRun(child)).toMatchObject({ state: 'offered' });
    expect(device.lines().filter((line) => line.includes('Machst du mit?'))).toHaveLength(1);
    // Only now is the next message read as an answer to the offer.
    await say(room, device, 'Au ja!');
    expect(lastPrompt()).toContain('has just offered a small game');
  });

  it('rests when the parents take the character that leads it out of the room', async () => {
    const { room, child, device } = await visit(['naming']);
    for (const text of ['Hallo zusammen', 'Ich war im Garten', 'Ja! Zimtwolke']) await say(room, device, text);
    const run = firstRun(child);
    expect(run.state).toBe('active');

    const response = await h.request('PUT', `/api/parent/children/${child.id}/exclusions`, {
      cookie: h.signIn(h.parentId),
      body: { excluded: [run.host] },
    });
    expect(response.statusCode).toBe(200);
    expect(firstRun(child)).toMatchObject({ state: 'declined', stars: null });
    await say(room, device, 'Nanu?');
    expect(lastPrompt()).not.toContain('# Quest');
    expect(device.of('stars')).toEqual([]);
  });

  it('ends with the session when it is not finished, and can be drawn again the next day', async () => {
    const { room, child, device } = await visit(['naming']);
    for (const text of ['Hallo zusammen', 'Ich war im Garten', 'Ja! Zimtwolke']) await say(room, device, text);
    room.end('left');
    await h.app.rooms.digester.idle();
    expect(firstRun(child)).toMatchObject({ state: 'dropped', stars: null });

    h.clock.now += DAY;
    const next = await enter(child);
    await say(next.room, next.device, 'Hallo, da bin ich wieder');
    await say(next.room, next.device, 'Heute war Sport');
    expect(runsOf(child).map((run) => run.state)).toEqual(['dropped', 'offered']);
  });
});

describe('a quest over several days', () => {
  it('has a letter in a bottle answered in the greeting of a later visit, and the memory carries it over', async () => {
    const first = await visit(['message-in-a-bottle']);
    const { child } = first;
    // A greeting has the occasion of the place, unless there is a letter to answer.
    expect(lastPrompt()).toContain('Occasion in this place');
    await say(first.room, first.device, 'Hallo zusammen');
    await say(first.room, first.device, 'Was gibt es Neues?');
    const letter = firstRun(child);
    const traveller = letter.params.traveller ?? '';
    expect(traveller).not.toBe('');
    expect(traveller).not.toBe(letter.host);
    const name = nameIn(first.room, traveller);
    expect(lastWords(first.device)).toBe(
      `${letter.host}: ${name} bricht nach heute zu einer kleinen Reise auf. Wollen wir einen Brief in eine Flasche stecken, für unterwegs?`,
    );
    for (const text of [
      `Ja! Hallo ${name}, ich hoffe, deine Reise wird schön.`,
      'Ich habe heute im Garten einen Igel gesehen. Gibt es bei dir auch Igel?',
      'Viele Grüße und bis bald, Kim',
    ])
      await say(first.room, first.device, text);
    expect(firstRun(child)).toMatchObject({ state: 'completed', due: true });
    expect(first.device.of('stars')).toHaveLength(1);

    first.room.end('left');
    await h.app.rooms.digester.idle();
    expect(digestCalls()).toHaveLength(1);
    expect(digestCalls()[0]?.request.prompt).toContain(
      `# To be continued\n- Kim wrote a letter in a bottle to ${name}, who will answer it at a later visit.`,
    );

    h.clock.now += DAY;
    const second = await enter(child);
    const greeting = directorCalls().at(-1)?.request.prompt ?? '';
    expect(greeting).toContain(
      `# Quest\nSomething to come back to: at the last visit the child put a letter into a bottle for ${name}`,
    );
    expect(greeting).not.toContain('Occasion in this place');
    expect(second.device.lines().at(-1)).toBe(
      `${traveller}: Ich bin wieder da, Kim! Deinen Brief habe ich unterwegs gelesen. Danke!`,
    );
    expect(firstRun(child)).toMatchObject({ state: 'completed', due: false });
    // The answer brings no stars of its own, and the letter is answered once.
    expect(second.device.of('stars')).toEqual([]);
    expect(second.room.snapshot().stars).toBe(firstRun(child).stars);
  });

  it('goes on with the next chapter of a story, which the memory is told to keep', async () => {
    const first = await visit(['to-be-continued']);
    const { child } = first;
    for (const text of [
      'Hallo zusammen',
      'Was gibt es Neues?',
      'Ja! Es war einmal ein kleiner Drache, der nicht fliegen konnte.',
      'Dann traf er eine Maus, die ihm das Springen beibrachte.',
      'Plötzlich wuchsen ihm bunte Flügel aus Papier!',
    ])
      await say(first.room, first.device, text);
    expect(firstRun(child)).toMatchObject({ state: 'completed', due: true, params: { chapter: 1 } });
    first.room.end('left');
    await h.app.rooms.digester.idle();
    expect(digestCalls()[0]?.request.prompt).toContain(
      '# To be continued\n- Kim and the characters are inventing a story chapter by chapter, and chapter 1 was written in this visit.',
    );

    h.clock.now += DAY;
    const second = await enter(child);
    await say(second.room, second.device, 'Hallo, da bin ich wieder');
    await say(second.room, second.device, 'Heute war Sport');
    const [, chapter] = runsOf(child);
    expect(chapter).toMatchObject({ quest: 'to-be-continued', state: 'offered', params: { chapter: 2 } });
    expect(second.device.lines().at(-1)).toBe(
      `${chapter?.host}: Unsere Geschichte ist noch nicht zu Ende! Wollen wir heute das nächste Kapitel schreiben?`,
    );
  });

  it('is forgotten with the memory: after a reset the story starts anew, and the stars stay', async () => {
    const first = await visit(['to-be-continued']);
    const { child } = first;
    for (const text of ['Hallo', 'Was gibt es Neues?', 'Ja! Es war einmal ein Drache.', 'Er traf eine Maus.', 'Hui!'])
      await say(first.room, first.device, text);
    const stars = firstRun(child).stars;
    expect(firstRun(child)).toMatchObject({ state: 'completed', due: true });

    const reset = await h.request('POST', `/api/parent/children/${child.id}/memory/reset`, {
      cookie: h.signIn(h.parentId),
    });
    expect(reset.statusCode).toBe(200);
    expect(firstRun(child)).toMatchObject({ state: 'completed', due: false, stars });
    expect(h.app.rooms.snapshotOf(child).stars).toBe(stars);

    h.clock.now += DAY;
    const second = await enter(child);
    await say(second.room, second.device, 'Hallo, da bin ich wieder');
    await say(second.room, second.device, 'Heute war Sport');
    expect(runsOf(child)[1]).toMatchObject({ state: 'offered', params: { chapter: 1 } });
    expect(lastWords(second.device)).toContain('Ich kenne eine Geschichte, die für einen Tag viel zu lang ist.');
  });
});

describe('the kinds of games the parents allow', () => {
  const allow = (childId: string, cookie: string, off: unknown) =>
    h.request('PUT', `/api/parent/children/${childId}/quest-types`, { cookie, body: { off } });

  it('are set per child, by a parent only', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child, device } = h.addChild();
    expect((await allow(child.id, '', ['planning'])).statusCode).toBe(401);
    expect((await allow(child.id, device, ['planning'])).statusCode).toBe(401);
    expect((await allow('unknown', parent, ['planning'])).statusCode).toBe(404);
    expect((await allow(child.id, parent, 'planning')).statusCode).toBe(400);
    expect((await allow(child.id, parent, ['chess'])).statusCode).toBe(400);
    expect(questRuns.questTypesOff(h.db, child.id)).toEqual([]);

    // The answer lists them in the order of the catalogue, whatever order they came in.
    expect((await allow(child.id, parent, ['planning', 'word-games'])).json()).toEqual({
      childId: child.id,
      place: 'box-room',
      cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'],
      excluded: [],
      questTypesOff: ['word-games', 'planning'],
      day: { limit: 30, extra: 0, used: 0 },
    });
    const overview = (await h.request('GET', '/api/parent/overview?language=de', { cookie: parent })).json();
    expect(overview.rooms[0].questTypesOff).toEqual(['word-games', 'planning']);

    // All six may be off: then the room is conversation only.
    const all = ['telling', 'inventing', 'explaining', 'word-games', 'together', 'planning'];
    expect((await allow(child.id, parent, all)).json().questTypesOff).toEqual(all);
    expect((await allow(child.id, parent, [])).json().questTypesOff).toEqual([]);
  });

  it('end a game of a kind that is switched off while it is open, and none of that kind is offered', async () => {
    const { room, child, device } = await visit(['magic-spell']);
    await say(room, device, 'Hallo zusammen');
    await say(room, device, 'Was macht ihr gerade?');
    expect(firstRun(child).state).toBe('offered');

    const parent = h.signIn(h.parentId);
    expect((await allow(child.id, parent, ['telling'])).statusCode).toBe(200);
    expect(firstRun(child).state).toBe('offered');
    expect((await allow(child.id, parent, ['word-games'])).statusCode).toBe(200);
    expect(firstRun(child)).toMatchObject({ state: 'dropped', stars: null });

    for (const text of ['Aha', 'Und dann?', 'Erzähl mal', 'Noch etwas?', 'Und jetzt?']) {
      await say(room, device, text);
      expect(lastPrompt()).not.toContain('# Quest');
    }
    expect(runsOf(child)).toHaveLength(1);
  });

  it('offer nothing at all in a room whose child has every kind switched off', async () => {
    h = await harness({ start: MONDAY });
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    questRuns.setQuestTypesOff(h.db, child.id, [
      'telling',
      'inventing',
      'explaining',
      'word-games',
      'together',
      'planning',
    ]);
    const { room, device } = await enter(child);
    for (const text of ['Hallo', 'Ich bin da', 'Was nun?', 'Aha']) {
      await say(room, device, text);
      expect(lastPrompt()).not.toContain('# Quest');
    }
    expect(runsOf(child)).toEqual([]);
  });
});

describe('what is kept of a quest', () => {
  it('holds nothing the child wrote, and goes when the profile is deleted', async () => {
    const { room, child, device } = await visit(['naming']);
    const written = ['Hallo zusammen', 'Ich war im Garten', 'Ja! Zimtwolke', 'Oder Mohnmond', 'Oder Butterblume'];
    for (const text of written) await say(room, device, text);
    expect(firstRun(child)).toMatchObject({ state: 'completed', contributions: 3 });

    const rows = h.db.prepare('SELECT * FROM quest_runs').all();
    expect(rows).toHaveLength(1);
    const stored = JSON.stringify(rows);
    for (const word of ['Garten', 'Zimtwolke', 'Mohnmond', 'Butterblume']) expect(stored).not.toContain(word);
    // How much was typed is kept as a number, for the child's own yardstick.
    expect(firstRun(child).chars).toBeGreaterThan(0);

    const removed = await h.request('DELETE', `/api/parent/children/${child.id}`, { cookie: h.signIn(h.parentId) });
    expect(removed.statusCode).toBe(200);
    expect(h.db.prepare('SELECT count(*) AS rows FROM quest_runs').get()).toEqual({ rows: 0 });
  });
});
