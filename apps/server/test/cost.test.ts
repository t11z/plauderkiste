import {
  BUDGET_WARNING,
  type Child,
  type CostOverview,
  MAX_BUDGET,
  type ModelChoice,
  type Scene,
} from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content.ts';
import * as costs from '../src/cost.ts';
import { type Db, migrate, openDb } from '../src/db.ts';
import { CURFEW, type Room } from '../src/engine/room.ts';
import type { ObjectResult } from '../src/llm/types.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';
import { CONTENT_DIR, type Harness, harness, kim, listener, MINUTE } from './helpers.ts';

const { prices } = loadContent(CONTENT_DIR);
const DAY = 24 * 60 * MINUTE;
const MILLION = 1_000_000;
/** Noon of a local calendar day, so that a test names the day it means. */
const noon = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime();
const HAIKU = { provider: 'anthropic', model: 'claude-haiku-5-5' } as const;

function freshDb(): Db {
  const db = openDb(':memory:');
  migrate(db);
  return db;
}

/** Tokens used on a day. The small model costs 0.10 dollars per million in and 0.50 out. */
function use(
  db: Db,
  at: number,
  tokens: { input?: number; cached?: number; output?: number },
  entry: { childId?: string | null; task?: string; provider?: string; model?: string } = {},
): void {
  rooms.addUsage(db, {
    day: rooms.localDay(at),
    childId: entry.childId ?? null,
    task: entry.task ?? 'dialogue',
    provider: entry.provider ?? HAIKU.provider,
    model: entry.model ?? HAIKU.model,
    inputTokens: tokens.input ?? 0,
    cachedInputTokens: tokens.cached ?? 0,
    outputTokens: tokens.output ?? 0,
    estimated: false,
  });
}

describe('a billing period', () => {
  it('is the calendar month unless another day is set', () => {
    expect(costs.periodOf('2026-12-22', 1)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(costs.periodOf('2026-12-01', 1)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(costs.periodOf('2027-02-28', 1)).toEqual({ start: '2027-02-01', end: '2027-02-28' });
    expect(costs.periodOf('2028-02-10', 1)).toEqual({ start: '2028-02-01', end: '2028-02-29' });
  });

  it('begins on the day the parents set and ends the day before the next one', () => {
    expect(costs.periodOf('2026-12-14', 15)).toEqual({ start: '2026-11-15', end: '2026-12-14' });
    expect(costs.periodOf('2026-12-15', 15)).toEqual({ start: '2026-12-15', end: '2027-01-14' });
    expect(costs.periodOf('2027-01-03', 15)).toEqual({ start: '2026-12-15', end: '2027-01-14' });
    expect(costs.periodOf('2027-03-01', 28)).toEqual({ start: '2027-02-28', end: '2027-03-27' });
    expect(costs.periodOf('2027-02-27', 28)).toEqual({ start: '2027-01-28', end: '2027-02-27' });
  });

  it('is stored only when it differs from the calendar month', () => {
    const db = freshDb();
    expect(costs.startDay(db)).toBe(1);
    costs.setStartDay(db, 15);
    expect(costs.startDay(db)).toBe(15);
    costs.setStartDay(db, 1);
    expect(rooms.getSetting(db, 'cost.start_day')).toBeNull();
  });
});

describe('the price of a model', () => {
  const priceOf = (provider: string, model: string, own = {}) => costs.priceOf(prices, own, provider, model);

  it('comes from the shipped table, also for a dated snapshot of the model', () => {
    const haiku = { input: 0.1, cachedInput: 0.01, output: 0.5 };
    expect(priceOf('anthropic', 'claude-haiku-5-5')).toEqual({ source: 'shipped', price: haiku, shipped: haiku });
    expect(priceOf('anthropic', 'claude-haiku-4-5-20251001').price).toEqual({ input: 1, cachedInput: 0.1, output: 5 });
    expect(priceOf('openai', 'gpt-5.4-mini-2026-03-05').price).toEqual({
      input: 0.75,
      cachedInput: 0.075,
      output: 4.5,
    });
    expect(priceOf('google', 'gemini-4-neon-001').price).toEqual({ input: 3, cachedInput: 0.15, output: 15 });
    expect(priceOf('google', 'gemini-2.5-flash-lite').price).toEqual({ input: 0.1, cachedInput: 0.01, output: 0.4 });
  });

  it('is not inherited from a model with a similar name', () => {
    expect(priceOf('anthropic', 'claude-opus-5').price?.input).toBe(5);
    expect(priceOf('anthropic', 'claude-opus-5-5').price?.input).toBe(4);
    expect(priceOf('openai', 'gpt-5.4').price?.input).toBe(2.5);
    expect(priceOf('openai', 'gpt-5.4-mini').price?.input).toBe(0.75);
    expect(priceOf('google', 'gemini-3.5-flash').price?.output).toBe(9);
    expect(priceOf('google', 'gemini-3.5-flash-lite').price?.output).toBe(2.5);
    // A model nobody has priced yet stays unknown.
    for (const [provider, model] of [
      ['anthropic', 'claude-haiku-5-5-turbo'],
      ['anthropic', 'claude-opus-5-7'],
      ['anthropic', 'claude-haiku-6'],
      ['openai', 'gpt-7-luna'],
      ['google', 'gemini-4-carbon-lite'],
      ['somebody', 'else'],
    ] as const) {
      expect(priceOf(provider, model)).toEqual({ source: 'unknown', price: null, shipped: null });
    }
  });

  it('has patterns that are anchored at both ends, and only one of them matches a model', () => {
    const known = [
      'claude-fable-5-2',
      'claude-mythos-5-1',
      'claude-fable-5',
      'claude-opus-5-6',
      'claude-opus-4-8',
      'claude-opus-4-1',
      'claude-sonnet-5-5',
      'claude-sonnet-5',
      'claude-sonnet-4-6',
      'claude-haiku-5-5',
      'gpt-6.3-astra',
      'gpt-6-sol',
      'gpt-6-luna',
      'gpt-5.6-luna',
      'gpt-5.5-pro',
      'gpt-5.5',
      'gpt-4o-mini',
      'gemini-4-argon',
      'gemini-4-carbon',
      'gemini-4-neon',
      'gemini-4-hydrogen',
      'gemini-helium',
      'gemini-3.8-flash',
      'gemini-3.1-flash-lite',
      'gemini-2.5-pro',
    ];
    for (const list of Object.values(prices)) {
      for (const entry of list.prices) {
        expect(entry.match.startsWith('^') && entry.match.endsWith('$'), entry.match).toBe(true);
        expect(entry.cachedInput, entry.match).toBeLessThanOrEqual(entry.input);
      }
      for (const model of known) {
        const hits = list.prices.filter((entry) => new RegExp(entry.match).test(model));
        expect(hits.length, model).toBeLessThanOrEqual(1);
      }
    }
    for (const model of known) {
      const provider = model.startsWith('claude') ? 'anthropic' : model.startsWith('gpt') ? 'openai' : 'google';
      expect(priceOf(provider, model).source, model).toBe('shipped');
    }
  });

  it('is zero for a local model and for the demo', () => {
    expect(priceOf('ollama', 'llama3.3:70b')).toMatchObject({ source: 'free', price: { input: 0, output: 0 } });
    expect(priceOf('fake', 'prepared-scenes').source).toBe('free');
  });

  it('is the one the parents entered, until they take it back', () => {
    const db = freshDb();
    const mine = { input: 3, cachedInput: 1, output: 9 };
    costs.setOwnPrice(db, 'anthropic', 'claude-haiku-5-5', mine);
    costs.setOwnPrice(db, 'openai', 'gpt-7-luna', mine);
    const at = noon(2026, 12, 22);
    use(db, at, { input: MILLION });
    use(db, at, { input: MILLION }, { provider: 'openai', model: 'gpt-7-luna' });
    const models = costs.costOverview(db, prices, at).models;
    expect(models).toMatchObject([
      { model: 'claude-haiku-5-5', source: 'own', price: mine, shipped: { input: 0.1 }, cost: 3 },
      { model: 'gpt-7-luna', source: 'own', price: mine, shipped: null, cost: 3 },
    ]);
    costs.setOwnPrice(db, 'anthropic', 'claude-haiku-5-5', null);
    costs.setOwnPrice(db, 'openai', 'gpt-7-luna', null);
    expect(costs.costOverview(db, prices, at).models).toMatchObject([
      { model: 'claude-haiku-5-5', source: 'shipped', cost: 0.1 },
      { model: 'gpt-7-luna', source: 'unknown', price: null, cost: null },
    ]);
    expect(rooms.getSetting(db, 'cost.prices')).toBeNull();
  });
});

describe('the cost overview', () => {
  it('is empty before the first call, and still names the period', () => {
    const db = freshDb();
    expect(costs.costOverview(db, prices, noon(2026, 12, 22))).toEqual({
      period: { start: '2026-12-01', end: '2026-12-31', startDay: 1 },
      soFar: 0,
      projected: 0,
      byChild: [],
      byTask: [],
      models: [],
      budget: null,
      state: 'none',
      stopped: false,
      sources: [],
    } satisfies CostOverview);
  });

  it('prices cached input lower, and splits what was spent by child and by task', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    const kimId = store.createChild(db, kim, at).id;
    const samId = store.createChild(db, { ...kim, nickname: 'Sam' }, at).id;
    // 2 million in, half of it from the cache, and 1 million out: 0.10 + 0.01 + 0.50.
    use(db, at, { input: 2 * MILLION, cached: MILLION, output: MILLION }, { childId: kimId });
    use(db, at - 3 * DAY, { output: 2 * MILLION }, { childId: samId, task: 'summary' });
    use(db, at, { input: MILLION }, { task: 'test' });
    const overview = costs.costOverview(db, prices, at);
    expect(overview.soFar).toBeCloseTo(0.61 + 1 + 0.1, 10);
    expect(overview.byChild).toEqual([
      { childId: samId, cost: 1 },
      { childId: kimId, cost: expect.closeTo(0.61, 10) },
      { childId: null, cost: 0.1 },
    ]);
    expect(overview.byTask).toEqual([
      { task: 'dialogue', cost: expect.closeTo(0.61, 10) },
      { task: 'summary', cost: 1 },
      { task: 'test', cost: 0.1 },
    ]);
    expect(overview.models).toMatchObject([
      { provider: 'anthropic', model: 'claude-haiku-5-5', inputTokens: 3 * MILLION, cachedInputTokens: MILLION },
    ]);
    expect(overview.sources).toEqual([
      { provider: 'anthropic', url: prices.anthropic.source, checked: prices.anthropic.checked },
    ]);

    // A deleted profile keeps its share of the cost, in the line without a profile.
    rooms.detachUsage(db, samId);
    expect(costs.costOverview(db, prices, at).byChild).toEqual([
      { childId: null, cost: 1.1 },
      { childId: kimId, cost: expect.closeTo(0.61, 10) },
    ]);
  });

  it('counts only the running period, from the day the parents set', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, noon(2026, 11, 30), { output: 4 * MILLION });
    use(db, noon(2026, 12, 1), { output: 2 * MILLION });
    use(db, noon(2026, 12, 20), { output: 2 * MILLION });
    expect(costs.spent(db, prices, at)).toBe(2);
    costs.setStartDay(db, 15);
    expect(costs.costOverview(db, prices, at)).toMatchObject({
      period: { start: '2026-12-15', end: '2027-01-14', startDay: 15 },
      soFar: 1,
    });
    costs.setStartDay(db, 28);
    expect(costs.spent(db, prices, at)).toBe(4);
  });

  it('shows the tokens of a model without a price and leaves them out of every amount', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, at, { output: MILLION });
    use(db, at, { input: 5 * MILLION, output: MILLION }, { provider: 'openai', model: 'gpt-7-luna' });
    use(db, at, { input: 9 * MILLION }, { provider: 'ollama', model: 'llama3.3' });
    use(db, at, { input: 9 * MILLION }, { provider: 'fake', model: 'prepared-scenes' });
    const overview = costs.costOverview(db, prices, at);
    expect(overview.soFar).toBe(0.5);
    expect(overview.byTask).toEqual([{ task: 'dialogue', cost: 0.5 }]);
    expect(overview.models.map((model) => [model.model, model.source, model.cost])).toEqual([
      ['claude-haiku-5-5', 'shipped', 0.5],
      ['llama3.3', 'free', 0],
      ['prepared-scenes', 'free', 0],
      ['gpt-7-luna', 'unknown', null],
    ]);
    expect(overview.models.at(-1)).toMatchObject({ inputTokens: 5 * MILLION, outputTokens: MILLION });
    // Only providers with a price page of their own are named as sources.
    expect(overview.sources.map((source) => source.provider)).toEqual(['anthropic', 'openai']);
  });

  it('lists the model in use before its first call', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    const listed = costs.costOverview(db, prices, at, { provider: 'openai', model: 'gpt-7-luna' }).models;
    expect(listed).toEqual([
      {
        provider: 'openai',
        model: 'gpt-7-luna',
        source: 'unknown',
        price: null,
        shipped: null,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        cost: null,
      },
    ]);
    use(db, at, { output: MILLION });
    expect(costs.costOverview(db, prices, at, HAIKU).models).toHaveLength(1);
  });
});

describe('the projection', () => {
  it('adds the daily average of the last fourteen days for every day still to come', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    // Fourteen days back from today, the 9th to the 22nd: 7 dollars. The 8th is too old to count.
    use(db, noon(2026, 12, 8), { output: 20 * MILLION });
    use(db, noon(2026, 12, 9), { output: 6 * MILLION });
    use(db, noon(2026, 12, 22), { output: 8 * MILLION });
    const overview = costs.costOverview(db, prices, at);
    expect(overview.soFar).toBe(17);
    // Nine days follow the 22nd of December.
    expect(overview.projected).toBeCloseTo(17 + (7 / 14) * 9, 10);
  });

  it('takes the average over the days since the first call while there are fewer than fourteen', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, noon(2026, 12, 20), { output: 6 * MILLION });
    // Three days of use, the 20th to the 22nd: one dollar a day.
    expect(costs.costOverview(db, prices, at).projected).toBeCloseTo(3 + 1 * 9, 10);
    // On the last day of the period nothing is still to come.
    expect(costs.costOverview(db, prices, noon(2026, 12, 31)).projected).toBe(3);
  });

  it('looks at the use of the period before when a new one has just begun', () => {
    const db = freshDb();
    use(db, noon(2026, 12, 25), { output: 28 * MILLION });
    const overview = costs.costOverview(db, prices, noon(2027, 1, 2));
    expect(overview.soFar).toBe(0);
    // Nine days of use so far, the 25th to the 2nd, and 29 days of January still to come.
    expect(overview.projected).toBeCloseTo((14 / 9) * 29, 10);
  });

  it('stays at what was spent once the budget has stopped the rooms', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, at, { output: 10 * MILLION });
    costs.setBudget(db, { amount: 5, stop: false });
    expect(costs.costOverview(db, prices, at).projected).toBeGreaterThan(5);
    costs.setBudget(db, { amount: 5, stop: true });
    expect(costs.costOverview(db, prices, at)).toMatchObject({ projected: 5, stopped: true });
  });
});

describe('the budget', () => {
  it('warns at eighty percent and is reached at a hundred', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    const state = () => costs.costOverview(db, prices, at).state;
    expect(state()).toBe('none');
    costs.setBudget(db, { amount: 10, stop: false });
    expect(state()).toBe('ok');
    use(db, at, { output: 15.9 * MILLION });
    expect(state()).toBe('ok');
    use(db, at, { output: 0.1 * MILLION });
    expect(costs.spent(db, prices, at)).toBeCloseTo(10 * BUDGET_WARNING, 10);
    expect(state()).toBe('warning');
    use(db, at, { output: 3.9 * MILLION });
    expect(state()).toBe('warning');
    use(db, at, { output: 0.1 * MILLION });
    expect(state()).toBe('reached');
    costs.setBudget(db, null);
    expect(state()).toBe('none');
    expect(rooms.getSetting(db, 'cost.budget')).toBeNull();
  });

  it('stops the rooms only if the parents asked for that, and only until the next period', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, at, { output: 10 * MILLION });
    expect(costs.stopped(db, prices, at)).toBe(false);
    costs.setBudget(db, { amount: 5, stop: false });
    expect(costs.costOverview(db, prices, at)).toMatchObject({ state: 'reached', stopped: false });
    expect(costs.stopped(db, prices, at)).toBe(false);
    costs.setBudget(db, { amount: 5, stop: true });
    expect(costs.stopped(db, prices, at)).toBe(true);
    expect(costs.stopped(db, prices, noon(2026, 12, 31))).toBe(true);
    expect(costs.stopped(db, prices, noon(2027, 1, 1))).toBe(false);
    costs.setBudget(db, { amount: 5.01, stop: true });
    expect(costs.stopped(db, prices, at)).toBe(false);
  });

  it('stops no room while the model in use costs nothing', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    use(db, at, { output: 10 * MILLION });
    costs.setBudget(db, { amount: 5, stop: true });
    expect(costs.stopped(db, prices, at, HAIKU)).toBe(true);
    // Nobody knows what a model without a price costs, so the stop holds for it.
    expect(costs.stopped(db, prices, at, { provider: 'openai', model: 'gpt-7-luna' })).toBe(true);
    const free: ModelChoice[] = [
      { provider: 'ollama', model: 'llama3.3' },
      { provider: 'fake', model: 'demo' },
    ];
    for (const choice of free) {
      expect(costs.stopped(db, prices, at, choice)).toBe(false);
      const overview = costs.costOverview(db, prices, at, choice);
      expect(overview).toMatchObject({ state: 'reached', stopped: false });
      // There is no price to enter for it, so it is not listed before it was used.
      expect(overview.models.map((model) => model.model)).toEqual([HAIKU.model]);
      expect(overview.projected).toBeGreaterThan(overview.soFar);
    }
  });

  it('cannot be reached by a model without a price', () => {
    const db = freshDb();
    const at = noon(2026, 12, 22);
    costs.setBudget(db, { amount: 0.01, stop: true });
    use(db, at, { output: 900 * MILLION }, { provider: 'openai', model: 'gpt-7-luna' });
    use(db, at, { output: 900 * MILLION }, { provider: 'ollama', model: 'llama3.3' });
    expect(costs.stopped(db, prices, at)).toBe(false);
    costs.setOwnPrice(db, 'openai', 'gpt-7-luna', { input: 1, cachedInput: 1, output: 1 });
    expect(costs.stopped(db, prices, at)).toBe(true);
  });
});

/* ------------------------------------------------------------------- over HTTP */

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

describe('the cost routes', () => {
  const routes = [
    ['/api/parent/cost/budget', { budget: { amount: 5, stop: true } }],
    ['/api/parent/cost/start-day', { day: 15 }],
    ['/api/parent/cost/prices', { ...HAIKU, price: { input: 1, cachedInput: 1, output: 1 } }],
  ] as const;

  it('are for parents only', async () => {
    h = await harness();
    const { device } = h.addChild();
    for (const [url, body] of routes) {
      expect((await h.request('PUT', url, { body })).statusCode).toBe(401);
      expect((await h.request('PUT', url, { body, cookie: device })).statusCode).toBe(401);
    }
    expect(costs.budget(h.db)).toBeNull();
  });

  it('answer with the overview as it stands after the change', async () => {
    h = await harness();
    const cookie = h.signIn(h.parentId);
    use(h.db, h.clock.now, { output: 4 * MILLION });
    const put = async (url: string, body: unknown) => {
      const response = await h.request('PUT', url, { cookie, body });
      expect(response.statusCode).toBe(200);
      return response.json() as CostOverview;
    };
    expect(await put('/api/parent/cost/budget', { budget: { amount: 2.5, stop: false } })).toMatchObject({
      soFar: 2,
      budget: { amount: 2.5, stop: false },
      state: 'warning',
      stopped: false,
    });
    expect(
      await put('/api/parent/cost/prices', { ...HAIKU, price: { input: 1, cachedInput: 1, output: 1 } }),
    ).toMatchObject({ soFar: 4, state: 'reached', models: [{ source: 'own', shipped: { output: 0.5 } }] });
    expect(await put('/api/parent/cost/prices', { ...HAIKU, price: null })).toMatchObject({ soFar: 2 });
    expect((await put('/api/parent/cost/start-day', { day: 28 })).period.startDay).toBe(28);
    expect(await put('/api/parent/cost/budget', { budget: null })).toMatchObject({ budget: null, state: 'none' });

    const overview = await h.request('GET', '/api/parent/overview', { cookie });
    expect(overview.json().cost).toMatchObject({ soFar: 2, period: { startDay: 28 }, budget: null });
  });

  it('turn away what is no budget, no day of every month and no price', async () => {
    h = await harness();
    const cookie = h.signIn(h.parentId);
    const price = { input: 1, cachedInput: 1, output: 1 };
    const bad: Array<[string, unknown]> = [
      ['/api/parent/cost/budget', { budget: { amount: 0, stop: true } }],
      ['/api/parent/cost/budget', { budget: { amount: -1, stop: true } }],
      ['/api/parent/cost/budget', { budget: { amount: MAX_BUDGET + 1, stop: true } }],
      ['/api/parent/cost/budget', { budget: { amount: 5 } }],
      ['/api/parent/cost/budget', {}],
      ['/api/parent/cost/start-day', { day: 0 }],
      ['/api/parent/cost/start-day', { day: 29 }],
      ['/api/parent/cost/start-day', { day: 1.5 }],
      ['/api/parent/cost/prices', { ...HAIKU, price: { ...price, output: -1 } }],
      ['/api/parent/cost/prices', { ...HAIKU, price: { input: 1 } }],
      ['/api/parent/cost/prices', { provider: 'somebody', model: 'else', price }],
      ['/api/parent/cost/prices', { provider: 'anthropic', model: '', price }],
    ];
    for (const [url, body] of bad) {
      expect((await h.request('PUT', url, { cookie, body })).statusCode, JSON.stringify(body)).toBe(400);
    }
    // A local model and the demo cost nothing, so there is nothing to enter.
    for (const provider of ['ollama', 'fake']) {
      const response = await h.request('PUT', '/api/parent/cost/prices', {
        cookie,
        body: { provider, model: 'any', price },
      });
      expect(response.statusCode).toBe(409);
      expect(response.json().error).toBe('free_model');
    }
    expect(costs.costOverview(h.db, prices, h.clock.now)).toMatchObject({ budget: null, period: { startDay: 1 } });
    expect(rooms.getSetting(h.db, 'cost.prices')).toBeNull();
  });
});

/* -------------------------------------------------------------- the budget stop */

const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;

function scene(bubbles: Array<[string, string]>, assessment: Scene['assessment'] = calm): Scene {
  return {
    bubbles: bubbles.map(([speaker, text]) => ({ speaker, text, to: 'child' })),
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment,
  };
}

/** A model call that costs one dollar with the small model: ten million tokens in. */
const dollar = (object: unknown): ObjectResult<unknown> => ({
  ok: true,
  object,
  usage: { inputTokens: 10 * MILLION, cachedInputTokens: 0, outputTokens: 0, estimated: false },
  ms: 5,
});

const LINES = [
  'Wir werden jetzt müde, Kim. Bis zum nächsten Mal!',
  'Jetzt fallen uns die Augen zu, Kim. Bis zum nächsten Mal!',
];

type Visit = { room: Room; child: Child; device: ReturnType<typeof listener>; cookie: string };

/**
 * A room of a child that has been here before, with the small model of a provider that charges,
 * twenty seconds into the visit: the greeting has been shown and has cost a dollar.
 */
async function visiting(budget: { amount: number; stop: boolean } | null, selection = true): Promise<Visit> {
  h = await harness({ env: { ANTHROPIC_API_KEY: 'sk-from-the-environment' } });
  if (selection) rooms.setSetting(h.db, 'llm.selection', HAIKU);
  costs.setBudget(h.db, budget);
  const { child, device: cookie } = h.addChild();
  rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
  h.llm.next(dollar(scene([['bolle', 'Hallo Kim!']])));
  const room = h.app.rooms.enter(child);
  const device = listener();
  room.attach(device.subscriber);
  await h.clock.advance(20_000);
  expect(device.lines()).toEqual(['bolle: Hallo Kim!']);
  return { room, child, device, cookie };
}

/** The child writes, and a character answers with the given line. The answer costs a dollar. */
async function talk(visit: Visit, text: string, by: string, reply: string, assessment = calm as Scene['assessment']) {
  h.llm.next(dollar(scene([[by, reply]], assessment)));
  visit.room.message(text, null);
  await h.clock.advance(15_000);
}

/**
 * The same, for the answer that reaches the budget: it stops the moment the last line is out, while
 * the child is still reading it and the room is still open.
 */
async function talkToTheEnd(
  visit: Visit,
  text: string,
  by: string,
  reply: string,
  assessment: Scene['assessment'] = calm,
) {
  h.llm.next(dollar(scene([[by, reply]], assessment)));
  visit.room.message(text, null);
  for (let step = 0; step < 80 && !/nächsten Mal!$/.test(visit.device.lines().at(-1) ?? ''); step += 1) {
    await h.clock.advance(250);
  }
  expect(visit.device.lines().slice(-2)[0]).toBe(`${by}: ${reply}`);
}

const directed = () => h.llm.calls.filter((call) => call.request.hint !== undefined && 'event' in call.request.hint);
const spent = () => costs.spent(h.db, prices, h.clock.now);
const session = () =>
  h.db.prepare('SELECT end_reason FROM play_sessions ORDER BY started_at').all() as Array<{
    end_reason: string | null;
  }>;

describe('when the budget is reached and the parents asked for a stop', () => {
  it('the scene that was paid for is shown, a character says the last line, and the room sleeps', async () => {
    const visit = await visiting({ amount: 2.5, stop: true });
    const { child, device, cookie } = visit;
    await talk(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    expect(spent()).toBe(2);
    expect(device.of('closed')).toEqual([]);

    await talkToTheEnd(visit, 'Und du, Pixel?', 'pixel', 'Ich mag Schrauben.');
    expect(spent()).toBe(3);
    // The answer came, and the fixed line follows it. It promises no tomorrow.
    expect(device.lines().slice(-2)).toEqual(['pixel: Ich mag Schrauben.', `pixel: ${LINES[0]}`]);
    const calls = directed().length;
    await h.clock.advance(30_000);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'budget' });
    expect(session()).toEqual([{ end_reason: 'limit' }]);
    expect(directed()).toHaveLength(calls);

    // Nobody enters: no visit begins and no scene is asked for.
    expect(h.app.rooms.asleep(child.id)).toBe('budget');
    const channel = await h.request('GET', `/api/room/${child.id}/events`, { cookie });
    const events = channel.payload
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)) as { type: string; snapshot?: { asleep: string | null } });
    expect(events).toMatchObject([{ type: 'night', snapshot: { asleep: 'budget' } }]);
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect(session()).toHaveLength(1);
    expect(directed()).toHaveLength(calls);

    // Tomorrow changes nothing. The next period does.
    h.clock.now += DAY;
    expect(h.app.rooms.asleep(child.id)).toBe('budget');
    h.clock.now += 31 * DAY;
    expect(h.app.rooms.asleep(child.id)).toBeNull();
  });

  it('a message of the child is still answered and assessed for two minutes', async () => {
    const visit = await visiting({ amount: 1.5, stop: true });
    const { child, device } = visit;
    await talkToTheEnd(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    expect(device.lines().at(-1)).toBe(`flora: ${LINES[0]}`);

    const worry = { level: 'serious', topic: 'bullying', homeRelated: false, paraphrase: 'Wird gehauen.' } as const;
    await talkToTheEnd(visit, 'Die hauen mich immer.', 'bolle', 'Das ist nicht in Ordnung.', worry);
    expect(directed().at(-1)?.request.hint).toMatchObject({ closing: 'now' });
    expect(device.lines().slice(-2)).toEqual(['bolle: Das ist nicht in Ordnung.', `bolle: ${LINES[1]}`]);
    expect(device.of('helpline')).toHaveLength(1);
    expect(h.db.prepare('SELECT level FROM flags WHERE child_id = ?').all(child.id)).toEqual([{ level: 'serious' }]);

    // After the two minutes nothing is answered any more, and the cost stays where it is.
    await h.clock.advance(CURFEW);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'budget' });
    // Three calls of a dollar each, and the summary of the visit, which the demo answers for next to nothing.
    expect(spent()).toBeCloseTo(3, 2);
  });

  it('a larger budget lets the characters stay up, and one that is lowered sends them to sleep', async () => {
    const visit = await visiting({ amount: 1.5, stop: true });
    const { child, device } = visit;
    const cookie = h.signIn(h.parentId);
    const budget = (body: unknown) => h.request('PUT', '/api/parent/cost/budget', { cookie, body });
    await talkToTheEnd(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    expect(device.lines().at(-1)).toBe(`flora: ${LINES[0]}`);

    // The last line was said. With more money it was a yawn.
    expect((await budget({ budget: { amount: 10, stop: true } })).json()).toMatchObject({
      state: 'ok',
      stopped: false,
    });
    await h.clock.advance(3 * MINUTE);
    expect(device.of('closed')).toEqual([]);
    expect(h.app.rooms.find(child.id)).not.toBeNull();
    await talk(visit, 'Bist du noch da?', 'flora', 'Na klar!');
    expect(device.lines().at(-1)).toBe('flora: Na klar!');

    // Lowered below what is spent: the room does not wait for the next call.
    await budget({ budget: { amount: 2, stop: true } });
    expect(device.lines().at(-1)).toBe(`flora: ${LINES[1]}`);
    // Without the stop the budget only warns.
    await budget({ budget: { amount: 2, stop: false } });
    await h.clock.advance(3 * MINUTE);
    expect(device.of('closed')).toEqual([]);
    // No budget at all, and then a price of the parents' own that brings the old one back into reach.
    await budget({ budget: { amount: 100, stop: true } });
    await h.request('PUT', '/api/parent/cost/prices', {
      cookie,
      body: { ...HAIKU, price: { input: 10, cachedInput: 10, output: 10 } },
    });
    // Whoever spoke last says it: in the quiet minutes before, the characters talked among themselves.
    expect(device.lines().at(-1)).toMatch(/Wir schlafen jetzt, Kim\. Bis zum nächsten Mal!$/);
    await h.clock.advance(30_000);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'budget' });
  });

  it('the budget counts before the day, because it does not end tomorrow', async () => {
    const visit = await visiting({ amount: 100, stop: true });
    const { child, device } = visit;
    rooms.setDayLimit(h.db, child.id, 1);
    h.app.rooms.dayChanged(child.id);
    await h.clock.advance(2 * MINUTE);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
    expect(h.app.rooms.asleep(child.id)).toBe('day');
    costs.setBudget(h.db, { amount: 0.5, stop: true });
    expect(h.app.rooms.asleep(child.id)).toBe('budget');
    expect(h.app.rooms.snapshotOf(child).asleep).toBe('budget');
  });
});

describe('what a budget does not stop', () => {
  it('a room when the parents asked for no stop', async () => {
    const visit = await visiting({ amount: 1.5, stop: false });
    await talk(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    await talk(visit, 'Und du?', 'pixel', 'Ich mag Schrauben.');
    expect(spent()).toBe(3);
    expect(visit.device.lines().at(-1)).toBe('pixel: Ich mag Schrauben.');
    expect(h.app.rooms.asleep(visit.child.id)).toBeNull();
    expect(costs.costOverview(h.db, prices, h.clock.now).state).toBe('reached');
  });

  it('a room once the parents go back to the demo, until they choose a model that charges again', async () => {
    const visit = await visiting({ amount: 1.5, stop: true });
    const { child, device } = visit;
    const cookie = h.signIn(h.parentId);
    await talkToTheEnd(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    expect(device.lines().at(-1)).toBe(`flora: ${LINES[0]}`);

    expect((await h.request('DELETE', '/api/parent/llm/selection', { cookie })).statusCode).toBe(200);
    await h.clock.advance(3 * MINUTE);
    expect(device.of('closed')).toEqual([]);
    expect(h.app.rooms.find(child.id)).not.toBeNull();
    const overview = (await h.request('GET', '/api/parent/overview', { cookie })).json().cost;
    expect(overview).toMatchObject({ state: 'reached', stopped: false });

    // The model that charges is chosen again: the room does not wait for its next call.
    h.llm.next(dollar(scene([['bolle', 'Test.']])));
    expect((await h.request('PUT', '/api/parent/llm/selection', { cookie, body: HAIKU })).statusCode).toBe(200);
    expect(device.lines().at(-1)).toMatch(/Bis zum nächsten Mal!$/);
    await h.clock.advance(30_000);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'budget' });
    expect(h.app.rooms.asleep(child.id)).toBe('budget');
  });

  it('the demo, which costs nothing', async () => {
    const visit = await visiting({ amount: 0.01, stop: true }, false);
    await talk(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    await talk(visit, 'Und du?', 'pixel', 'Ich mag Schrauben.');
    expect(spent()).toBe(0);
    expect(visit.device.lines().at(-1)).toBe('pixel: Ich mag Schrauben.');
    expect(h.app.rooms.asleep(visit.child.id)).toBeNull();
  });
});
