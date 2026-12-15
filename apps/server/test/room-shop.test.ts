import type { Child, ChildInput, RoomSnapshot } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type Content, loadContent } from '../src/content.ts';
import { MAX_SHOP_SCENES, type Room } from '../src/engine/room.ts';
import * as questRuns from '../src/quest-store.ts';
import * as rooms from '../src/room-store.ts';
import * as shop from '../src/shop-store.ts';
import { CONTENT_DIR, type Harness, harness, listener, onlyQuests } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const DAY = 24 * 60 * 60_000;
const MONDAY = new Date(2026, 0, 5, 15).getTime();

type Device = ReturnType<typeof listener>;
let connections = 0;
let runs = 0;

async function rest(device: Device): Promise<void> {
  for (let step = 0; step < 240 && device.phases().at(-1) !== 'waiting'; step += 1) await h.clock.advance(250);
  expect(device.phases().at(-1)).toBe('waiting');
}

async function enter(child: Child): Promise<{ room: Room; device: Device }> {
  const room = h.app.rooms.enter(child);
  connections += 1;
  const device = listener(`connection-${connections}`);
  room.attach(device.subscriber);
  await rest(device);
  return { room, device };
}

/** Gives a child stars the way it earns them: as completed quests of one to three stars each. */
function earn(child: Child, stars: number): void {
  for (let left = stars; left > 0; left -= 3) {
    runs += 1;
    const run = questRuns.createRun(h.db, {
      childId: child.id,
      sessionId: `earlier-${runs}`,
      quest: 'naming',
      host: 'bolle',
      params: {},
      now: h.clock.now - DAY,
    });
    questRuns.saveRun(h.db, { ...run, state: 'completed', stars: Math.min(left, 3), endedAt: h.clock.now - DAY });
  }
}

/** A room without quests, of a child that has been here before and has stars. */
async function visit(stars: number, options: { content?: Content; profile?: Partial<ChildInput> } = {}) {
  h = await harness({ content: options.content ?? onlyQuests(), start: MONDAY });
  const { child, device: cookie } = h.addChild(options.profile);
  rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
  earn(child, stars);
  return { child, cookie, ...(await enter(child)) };
}

const directorCalls = () => h.llm.calls.filter((call) => !call.request.system.startsWith('You keep the memory'));
const lastPrompt = () => directorCalls().at(-1)?.request.prompt ?? '';
const post = (child: Child, path: string, cookie: string, body: unknown) =>
  h.request('POST', `/api/room/${child.id}/${path}`, { cookie, body });

describe('the star shop in the room', () => {
  it('shows what there is and the stars to spend, and takes a purchase', async () => {
    const { room, device } = await visit(7);
    expect(room.snapshot()).toMatchObject({ stars: 7, shop: { owned: [], placed: [], worn: {} } });
    expect(room.snapshot().shop.things).toHaveLength(30);

    expect(room.shop(true)).toBe(true);
    expect(room.buy('thing', 'pretzel')).toBe('bought');
    expect(device.of('shop')).toEqual([
      { type: 'shop', stars: 6, shop: expect.objectContaining({ owned: ['pretzel'], placed: [], worn: {} }) },
    ]);
    expect(room.buy('thing', 'crown')).toBe('too-few-stars');
    expect(room.buy('thing', 'pretzel')).toBe('owned');
    expect(room.buy('thing', 'moon-rock')).toBe('unknown');
    // Only a purchase that went through is told to the child view.
    expect(device.of('shop')).toHaveLength(1);
    expect(room.snapshot()).toMatchObject({ stars: 6, shop: { owned: ['pretzel'] } });
  });

  it('holds a scene back while it is open, as the picture board does', async () => {
    const { room, device } = await visit(3);
    const before = device.lines().length;
    room.shop(true);
    room.message('Hallo zusammen', null);
    await h.clock.advance(20_000);
    expect(device.lines().slice(before)).toEqual(['child: Hallo zusammen']);
    expect(device.phases().at(-1)).toBe('playing');
    // No idle scene starts behind the open shop either.
    const calls = directorCalls().length;
    await h.clock.advance(3 * 60_000);
    expect(directorCalls()).toHaveLength(calls);

    room.shop(false);
    await rest(device);
    expect(device.lines().length).toBeGreaterThan(before + 1);
  });

  it('lets the characters remark once on a decoration the child comes back with', async () => {
    const { room, device, child } = await visit(20);
    const before = device.lines().length;
    const calls = directorCalls().length;
    room.shop(true);
    expect(room.buy('thing', 'paper-lantern')).toBe('bought');
    // Nothing is said while the child is still choosing.
    await h.clock.advance(5000);
    expect(directorCalls()).toHaveLength(calls);

    room.shop(false);
    await rest(device);
    expect(directorCalls()).toHaveLength(calls + 1);
    expect(lastPrompt()).toContain('The child has just put something new into the room: "Paper lantern".');
    expect(lastPrompt()).toContain('Nobody mentions stars, prices, buying or a shop');
    expect(lastPrompt()).not.toContain('# Quest');
    expect(lastPrompt()).not.toContain('Occasion in this place');
    const [first, second] = device.lines().slice(before);
    expect(first).toMatch(/^[a-z]+: Oh, schau mal, Kim! Das ist neu hier\.$/);
    expect(second).toMatch(/^[a-z]+: Das sieht schön aus, /);
    expect(device.lines().slice(before)).toHaveLength(2);
    expect(room.snapshot().shop.placed).toEqual(['paper-lantern']);
    expect(shop.listUnlocks(h.db, child.id)).toEqual([
      { kind: 'thing', ref: 'paper-lantern', price: 6, boughtAt: expect.any(Number), usedBy: 'room' },
    ]);
  });

  it('has the character that got something to wear say thank you first', async () => {
    const { room, device } = await visit(20);
    room.shop(true);
    room.buy('thing', 'party-hat');
    expect(room.use('party-hat', 'mimi')).toBe(true);
    expect(device.of('shop').at(-1)).toMatchObject({ stars: 15, shop: { worn: { mimi: 'party-hat' } } });
    const before = device.lines().length;
    room.shop(false);
    await rest(device);
    expect(lastPrompt()).toContain('The child has just given Mimi something to wear: "Party hat".');
    expect(device.lines().slice(before)[0]).toBe('mimi: Oh! Ist das für mich? Danke, Kim!');
  });

  it('says nothing about a sticker, about what is put away, or about what nobody in the room wears', async () => {
    const { room, device } = await visit(30);
    const calls = directorCalls().length;
    const visitShop = async (act: () => void) => {
      room.shop(true);
      act();
      room.shop(false);
      await h.clock.advance(4000);
    };
    await visitShop(() => room.buy('thing', 'rocket'));
    // An accessory that is bought and not put on is in nobody's sight.
    await visitShop(() => room.buy('thing', 'bow-tie'));
    await visitShop(() => {
      room.buy('thing', 'kite');
      room.use('kite', null);
    });
    expect(room.snapshot().cast.map((character) => character.id)).not.toContain('nobody');
    expect(directorCalls()).toHaveLength(calls);
    expect(device.phases().at(-1)).toBe('waiting');
    expect(room.snapshot().shop).toMatchObject({ owned: ['rocket', 'bow-tie', 'kite'], placed: [], worn: {} });
  });

  it('remarks on what was done last, and only a few times per session', async () => {
    const { room, device } = await visit(60);
    const calls = directorCalls().length;
    const comeBackWith = async (thing: string) => {
      room.shop(true);
      room.buy('thing', thing);
      room.shop(false);
      await rest(device);
    };
    room.shop(true);
    room.buy('thing', 'kite');
    room.buy('thing', 'crown');
    room.use('crown', 'bolle');
    room.shop(false);
    await rest(device);
    expect(lastPrompt()).toContain('given Bolle something to wear: "Crown"');
    await comeBackWith('snail');
    expect(lastPrompt()).toContain('something new into the room: "Snail"');
    expect(MAX_SHOP_SCENES).toBe(2);
    await comeBackWith('rainbow');
    await comeBackWith('ladybird');
    expect(directorCalls()).toHaveLength(calls + 2);
    expect(room.snapshot().shop.placed).toEqual(['rainbow', 'ladybird']);
  });

  it('lets a scene that is under way finish instead of starting one about the shop', async () => {
    const { room, device } = await visit(20);
    room.message('Ich schaue mal in den Laden', null);
    room.shop(true);
    room.buy('thing', 'butterfly');
    await h.clock.advance(4000);
    const calls = directorCalls().length;
    room.shop(false);
    await rest(device);
    expect(directorCalls()).toHaveLength(calls);
    expect(lastPrompt()).toContain('The child has just written.');
  });

  it('counts the stars of a quest on top of what is left after shopping', async () => {
    h = await harness({ content: onlyQuests('naming'), start: MONDAY });
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    earn(child, 4);
    const { room, device } = await enter(child);
    const say = async (text: string) => {
      room.message(text, null);
      await rest(device);
    };
    for (const text of ['Hallo', 'Ich bin da', 'Ja, gern! Zimtwolke mit Zucker', 'Oder Mohnmond am Abend'])
      await say(text);
    // The last contribution completes the quest. The child spends stars before the stars are shown.
    room.message('Oder Butterblume, weil sie so gelb ist', null);
    await h.clock.advance(300);
    room.shop(true);
    expect(room.buy('thing', 'teacup')).toBe('bought');
    room.shop(false);
    await rest(device);
    const earned = device.of('stars')[0]?.earned ?? 0;
    expect(earned).toBeGreaterThan(0);
    expect(device.of('stars')).toEqual([{ type: 'stars', earned, total: 4 - 2 + earned }]);
    expect(room.snapshot().stars).toBe(2 + earned);
  });
});

describe('the star shop over the wire', () => {
  /** The room as a request for it shows it. */
  const connect = async (child: Child, cookie: string) => {
    const response = await h.request('GET', `/api/room/${child.id}`, { cookie });
    return response.json() as RoomSnapshot;
  };

  it('needs the device that owns the room', async () => {
    const { child, cookie, device } = await visit(9);
    const connection = device.subscriber.id;
    expect((await post(child, 'shop', '', { connection, open: true })).statusCode).toBe(401);
    expect((await post(child, 'buy', '', { connection, kind: 'thing', id: 'kite' })).statusCode).toBe(401);
    expect((await post(child, 'use', '', { connection, thing: 'kite', by: 'room' })).statusCode).toBe(401);
    const stranger = { connection: 'someone-else', open: true };
    expect((await post(child, 'shop', cookie, stranger)).json()).toMatchObject({ error: 'room_moved' });
    expect((await post(child, 'buy', cookie, { connection: 'x', kind: 'thing', id: 'kite' })).statusCode).toBe(409);
    expect((await post(child, 'buy', cookie, { connection, kind: 'gift', id: 'kite' })).statusCode).toBe(400);
    expect((await post(child, 'use', cookie, { connection, thing: 'kite' })).statusCode).toBe(400);
    expect((await connect(child, cookie)).stars).toBe(9);
  });

  it('buys, places and puts away, and says why something cannot be had', async () => {
    const { child, cookie, device } = await visit(9);
    const connection = device.subscriber.id;
    expect((await post(child, 'shop', cookie, { connection, open: true })).json()).toEqual({ ok: true });
    expect((await post(child, 'buy', cookie, { connection, kind: 'thing', id: 'rainbow' })).json()).toMatchObject({
      error: 'too_few_stars',
    });
    expect((await post(child, 'buy', cookie, { connection, kind: 'thing', id: 'moon-rock' })).json()).toMatchObject({
      error: 'not_on_offer',
    });
    expect((await post(child, 'buy', cookie, { connection, kind: 'thing', id: 'kite' })).json()).toEqual({ ok: true });
    expect((await post(child, 'buy', cookie, { connection, kind: 'thing', id: 'kite' })).json()).toMatchObject({
      error: 'not_on_offer',
    });
    expect((await post(child, 'use', cookie, { connection, thing: 'kite', by: 'bolle' })).json()).toMatchObject({
      error: 'not_on_offer',
    });
    expect((await post(child, 'use', cookie, { connection, thing: 'kite', by: null })).json()).toEqual({ ok: true });
    expect(await connect(child, cookie)).toMatchObject({ stars: 3, shop: { owned: ['kite'], placed: [] } });
    expect((await post(child, 'use', cookie, { connection, thing: 'kite', by: 'room' })).json()).toEqual({ ok: true });
    expect((await connect(child, cookie)).shop.placed).toEqual(['kite']);
    expect(device.of('shop').map((event) => event.stars)).toEqual([3, 3, 3]);
  });

  it('shows the room of a child that is not in it with its stars and its things', async () => {
    h = await harness({ start: MONDAY });
    const { child, device: cookie } = h.addChild();
    earn(child, 5);
    const room = h.app.rooms.enter(child);
    const device = listener('first');
    room.attach(device.subscriber);
    await rest(device);
    room.buy('thing', 'apple');
    room.end('left');
    expect(await connect(child, cookie)).toMatchObject({ stars: 4, shop: { owned: ['apple'] } });
  });

  it('opens a place that costs stars and lets the room move there', async () => {
    const shipped = loadContent(CONTENT_DIR);
    const bakery = shipped.backdrops.get('bakery');
    if (!bakery) throw new Error('The bakery is missing.');
    const content: Content = {
      ...shipped,
      quests: new Map(),
      backdrops: new Map([...shipped.backdrops, ['garden', { ...bakery, id: 'garden', number: 8, price: 40 }]]),
    };
    const { child, cookie, device, room } = await visit(41, { content });
    const connection = device.subscriber.id;
    const cast = ['bolle', 'pixel', 'flora'];
    const garden = () => room.snapshot().board?.places.find((place) => place.id === 'garden');
    expect(garden()).toMatchObject({ price: 40, open: false });
    expect((await post(child, 'move', cookie, { connection, backdrop: 'garden', cast })).json()).toMatchObject({
      error: 'not_on_offer',
    });
    expect((await post(child, 'buy', cookie, { connection, kind: 'place', id: 'garden' })).json()).toEqual({
      ok: true,
    });
    expect(garden()).toMatchObject({ price: 40, open: true });
    expect(
      device
        .of('stage')
        .at(-1)
        ?.board?.places.find((place) => place.id === 'garden')?.open,
    ).toBe(true);
    expect(device.of('shop').at(-1)?.stars).toBe(1);
    expect((await post(child, 'move', cookie, { connection, backdrop: 'garden', cast })).json()).toEqual({ ok: true });
    expect(room.snapshot().place).toMatchObject({ id: 'garden', open: true });
  });
});
