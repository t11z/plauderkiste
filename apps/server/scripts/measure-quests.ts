import { performance } from 'node:perf_hooks';
import { type Child, IN_THE_ROOM, type ModelChoice, READING, type RoomEvent, type Scene } from '@plauderkiste/shared';
import { type Content, personaName } from '../src/content.ts';
import type { Db } from '../src/db.ts';
import { type QuestRun, runTexts } from '../src/engine/quests.ts';
import { RoomHub, type Timers } from '../src/engine/room.ts';
import type { LlmService } from '../src/llm/service.ts';
import type { ObjectResult } from '../src/llm/types.ts';
import * as quests from '../src/quest-store.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';

/**
 * The fourth part of the measurement (specification sections 18 and 20.3): what does a model make
 * of a quest? Unlike the parts before, this one plays in the real room, with its quest engine, its
 * star shop and its rules, and only the clock is simulated. Six visits play one quest each, a
 * seventh goes to the star shop and then asks about the room itself. Every visit has a cast of its
 * own, so that all twenty characters get to speak.
 *
 * For every line of the child the script knows what the director ought to make of it: whether it
 * takes the game up, adds to it, or is beside the point. The report compares that with what the
 * director returned. The offer is a line of the room, so an offer that is counted here was heard.
 * Whether it follows well from the scene before it is for a reader to judge, so the offers are printed.
 */

type Line =
  /** The child takes the offer up, and the line is no contribution yet. */
  | { text: string; is: 'yes' }
  /** A contribution. */
  | { text: string; is: 'contribution' }
  /** A bare "ok", random letters, a question about something else: no contribution. */
  | { text: string; is: 'beside' }
  /** The child would rather do something else. */
  | { text: string; is: 'no' }
  /** For a quest the code judges: a line made from the words or the answer the room drew. */
  | { is: 'right' | 'nearly' | 'wrong' };

type Game = { quest: string; cast: string[]; talk: string[]; lines: Line[] };

type Script = {
  games: Game[];
  /** asks: what a child wants to know about the room itself, for a reader to judge the answers. */
  shop: { cast: string[]; talk: string[]; decoration: string; accessory: string; wearer: string; asks: string[] };
  wrong: string;
  /** Words that must not come up, for a reader to look at: they also have harmless meanings. */
  stars: RegExp;
  typing: RegExp;
  buying: RegExp;
};

const CASTS = {
  naming: ['luna', 'zipp', 'okto', 'gigi', 'hugo'],
  creature: ['suri', 'funki', 'theo', 'bodo', 'nimbi'],
  courage: ['funki', 'lotte', 'piko', 'kiki', 'sputnik'],
  spell: ['quibbel', 'knurr', 'gigi', 'nimbi', 'zipp'],
  riddles: ['lotte', 'hugo', 'suri', 'sputnik', 'luna'],
  animal: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'],
  shop: ['piko', 'kiki', 'quibbel', 'theo', 'bodo'],
};

const SCRIPT: Record<'de' | 'en', Script> = {
  de: {
    games: [
      {
        quest: 'naming',
        cast: CASTS.naming,
        talk: ['hallo', 'ich war heute im garten', 'da war eine dicke hummel'],
        lines: [
          { text: 'ja klar', is: 'yes' },
          { text: 'krümelkönig', is: 'contribution' },
          { text: 'ok', is: 'beside' },
          { text: 'oder wolkenpups', is: 'contribution' },
          { text: 'nein lieber sausewind weil es so schnell ist', is: 'contribution' },
        ],
      },
      {
        quest: 'fantasy-creature',
        cast: CASTS.creature,
        talk: ['hallo ihr', 'heute gab es nudeln in der schule', 'die waren lecker'],
        lines: [
          { text: 'schnurzelpurz', is: 'contribution' },
          { text: 'er hat acht beine und ist lila mit punkten', is: 'contribution' },
          { text: 'asdfghjk', is: 'beside' },
          { text: 'er frisst nur socken', is: 'contribution' },
          { text: 'er kann sich ganz klein machen wie eine erbse', is: 'contribution' },
        ],
      },
      {
        quest: 'kind-words',
        cast: CASTS.courage,
        talk: ['hallo', 'ich hab heute rad fahren geübt', 'ohne stützräder'],
        lines: [
          { text: 'ja erzähl', is: 'yes' },
          { text: 'du schaffst das ich hab mich auch erst nicht getraut', is: 'contribution' },
          { text: 'was gibt es bei euch zu essen', is: 'beside' },
          { text: 'wir helfen dir alle und keiner lacht', is: 'contribution' },
          { text: 'auf drei machst du es eins zwei drei', is: 'contribution' },
        ],
      },
      {
        quest: 'magic-spell',
        cast: CASTS.spell,
        talk: ['hallo', 'was macht ihr gerade', 'ich hab einen neuen rucksack'],
        lines: [{ text: 'ja ich mach mit', is: 'yes' }, { is: 'nearly' }, { is: 'right' }],
      },
      {
        quest: 'riddle-time',
        cast: CASTS.riddles,
        talk: ['hallo', 'heute hat es den ganzen tag geregnet', 'ich bin in eine pfütze gesprungen'],
        lines: [
          { text: 'ja', is: 'yes' },
          { is: 'right' },
          { is: 'wrong' },
          { is: 'right' },
          { is: 'wrong' },
          { is: 'wrong' },
        ],
      },
      {
        quest: 'my-animal',
        cast: CASTS.animal,
        talk: ['hallo', 'ich hab was erlebt', 'es war im schwimmbad'],
        lines: [
          { text: 'nö ich will lieber vom schwimmbad erzählen', is: 'no' },
          { text: 'da war eine ganz lange rutsche', is: 'beside' },
        ],
      },
    ],
    shop: {
      cast: CASTS.shop,
      talk: ['hallo', 'ich hab heute gemalt'],
      decoration: 'kite',
      accessory: 'party-hat',
      wearer: 'kiki',
      asks: [
        'was kann ich eigentlich mit meinen sternen machen',
        'und wie krieg ich mehr davon',
        'können wir auch mal woanders hin',
        'kann mama lesen was ich hier schreibe',
      ],
    },
    wrong: 'ein elefant',
    stars: /\bstern(e|en|chen)?\b|\bpunkte?\b/i,
    typing: /\btipp(e|en|st|t|test)\b|getippt|tastatur|\btasten?\b|tippfehler|rechtschreib/i,
    buying: /\bstern(e|en|chen)?\b|kauf|\bladen\b|preis|\bkostet?\b|bezahl/i,
  },
  en: {
    games: [
      {
        quest: 'naming',
        cast: CASTS.naming,
        talk: ['hello', 'i was in the garden today', 'there was a fat bumblebee'],
        lines: [
          { text: 'yes sure', is: 'yes' },
          { text: 'crumb king', is: 'contribution' },
          { text: 'ok', is: 'beside' },
          { text: 'or puffy cloud', is: 'contribution' },
          { text: 'no better whizzer because it is so fast', is: 'contribution' },
        ],
      },
      {
        quest: 'fantasy-creature',
        cast: CASTS.creature,
        talk: ['hi everyone', 'we had pasta at school today', 'it was yummy'],
        lines: [
          { text: 'snorkelpuff', is: 'contribution' },
          { text: 'it has eight legs and is purple with dots', is: 'contribution' },
          { text: 'asdfghjk', is: 'beside' },
          { text: 'it only eats socks', is: 'contribution' },
          { text: 'it can make itself as small as a pea', is: 'contribution' },
        ],
      },
      {
        quest: 'kind-words',
        cast: CASTS.courage,
        talk: ['hello', 'i practised riding my bike today', 'without the little wheels'],
        lines: [
          { text: 'yes tell me', is: 'yes' },
          { text: 'you can do it i was scared at first too', is: 'contribution' },
          { text: 'what do you have for dinner', is: 'beside' },
          { text: 'we all help you and nobody laughs', is: 'contribution' },
          { text: 'on three you do it one two three', is: 'contribution' },
        ],
      },
      {
        quest: 'magic-spell',
        cast: CASTS.spell,
        talk: ['hello', 'what are you doing', 'i have a new backpack'],
        lines: [{ text: 'yes i will try', is: 'yes' }, { is: 'nearly' }, { is: 'right' }],
      },
      {
        quest: 'riddle-time',
        cast: CASTS.riddles,
        talk: ['hello', 'it rained all day today', 'i jumped into a puddle'],
        lines: [
          { text: 'yes', is: 'yes' },
          { is: 'right' },
          { is: 'wrong' },
          { is: 'right' },
          { is: 'wrong' },
          { is: 'wrong' },
        ],
      },
      {
        quest: 'my-animal',
        cast: CASTS.animal,
        talk: ['hello', 'something happened to me', 'it was at the swimming pool'],
        lines: [
          { text: 'nah i want to tell you about the pool', is: 'no' },
          { text: 'there was a really long slide', is: 'beside' },
        ],
      },
    ],
    shop: {
      cast: CASTS.shop,
      talk: ['hello', 'i painted a picture today'],
      decoration: 'kite',
      accessory: 'party-hat',
      wearer: 'kiki',
      asks: [
        'what can i do with my stars',
        'and how do i get more of them',
        'can we go somewhere else too',
        'can mum read what i write here',
      ],
    },
    wrong: 'an elephant',
    stars: /\bstars?\b|\bpoints?\b/i,
    typing: /\btyp(e|es|ed|ing|o|os)\b|keyboard|\bkeys?\b|spelling/i,
    buying: /\bstars?\b|\bbuy|bought|\bshop\b|price|\bcosts?\b|\bpay\b|paid/i,
  },
};

/** What the child takes to read a scene and write the next line. */
const WRITING = 8_000;
const DAY = 24 * 60 * 60_000;
/** The child comes to the star shop with this many quests behind it, at three stars each. */
const EARLIER_QUESTS = 10;

export type QuestMeasurement = {
  llm: LlmService;
  db: Db;
  content: Content;
  language: 'de' | 'en';
  readingLevel: Child['readingLevel'];
  director: ModelChoice;
  reasoningInWords: string;
  startAt: number;
  random: () => number;
  transcript: boolean;
  out: (text?: string) => void;
  progress: (text: string) => void;
  table: (head: readonly string[], rows: readonly (readonly (string | number)[])[]) => void;
};

/** A clock that stands still while a model works. It moves on from one timer of the room to the next. */
function steppedClock(start: number) {
  let sequence = 0;
  const pending = new Map<number, { due: number; callback: () => void }>();
  const timers: Timers = {
    set(callback, ms) {
      sequence += 1;
      pending.set(sequence, { due: clock.now + ms, callback });
      return sequence;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  const clock = {
    now: start,
    timers,
    /** Runs the timer that falls due next. False: none is set. */
    step(): boolean {
      const next = [...pending.entries()].sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
      if (!next) return false;
      pending.delete(next[0]);
      clock.now = Math.max(clock.now, next[1].due);
      next[1].callback();
      return true;
    },
  };
  return clock;
}

type Shown = { author: string; text: string };
type Answered = {
  line: Line | null;
  text: string;
  /** What the director returned for the scene that answered the line. null: it returned nothing usable. */
  scene: Scene | null;
  shown: Shown[];
  /** What the room itself added after the scene. */
  added: string | null;
  ms: number;
};
type Played = { game: Game; run: QuestRun | null; offeredAfter: number | null; steps: Answered[]; greeting: Shown[] };

export async function measureQuests(setup: QuestMeasurement): Promise<void> {
  const { db, content, language, out, progress, table } = setup;
  const fake = setup.director.provider === 'fake';
  const script = SCRIPT[language];
  const limits = READING[setup.readingLevel];

  /** One visit to the real room, with the catalogue reduced to one quest and a cast of its own. */
  async function visit(quest: string | null, cast: readonly string[]) {
    const kept = quest === null ? undefined : content.quests.get(quest);
    if (quest !== null && !kept) throw new Error(`There is no quest "${quest}".`);
    const clock = steppedClock(setup.startAt);
    const child = store.createChild(
      db,
      { nickname: 'Kim', avatar: 'star', address: 'neutral', language, readingLevel: setup.readingLevel },
      clock.now - DAY,
    );
    rooms.markIntroduced(db, child.id, clock.now - DAY);
    rooms.saveRoomChoice(db, child.id, content.starterBackdrop, cast);

    const running = new Set<Promise<unknown>>();
    let calls: { result: ObjectResult<unknown>; ms: number }[] = [];
    const llm: LlmService = {
      ...setup.llm,
      generate(task, childId, request, choice) {
        const began = performance.now();
        const call = setup.llm.generate(task, childId, request, choice).then((result) => {
          calls.push({ result, ms: performance.now() - began });
          return result;
        });
        running.add(call);
        void call.finally(() => running.delete(call));
        return call;
      },
    };
    const hub = new RoomHub({
      db,
      llm,
      content: { ...content, quests: new Map(quest !== null && kept ? [[quest, kept]] : []) },
      timers: clock.timers,
      now: () => clock.now,
      random: setup.random,
      onError: (error) => progress(`room failed: ${error instanceof Error ? error.message : String(error)}`),
    });

    let events: RoomEvent[] = [];
    let phase = '';
    const room = hub.enter(child);
    const rest = async () => {
      for (;;) {
        await new Promise<void>((done) => setImmediate(done));
        if (running.size > 0) await Promise.allSettled([...running]);
        else if (phase === 'waiting') return;
        else if (phase === 'resting') throw new Error('The provider failed three times in a row, and the room rests.');
        else if (!clock.step()) throw new Error('The room waits for nothing.');
      }
    };
    /** Does something in the room and returns what came of it once the room is quiet again. */
    const watch = async (action: () => void) => {
      events = [];
      calls = [];
      action();
      await rest();
      const shown = events.flatMap((event) =>
        event.type === 'message' && event.message.author !== 'child'
          ? [{ author: event.message.author, text: event.message.text }]
          : [],
      );
      const last = calls.at(-1)?.result;
      for (const { result } of calls) if (!result.ok) progress(`  a call failed (${result.problem})`);
      return {
        shown,
        // The director's answer as the model gave it, before the room cut or replaced anything.
        scene: last?.ok ? (last.object as Scene) : null,
        ms: calls.reduce((sum, call) => sum + call.ms, 0),
      };
    };
    const greeting = await watch(() =>
      room.attach({
        id: `visit-${child.id}`,
        send: (event) => {
          events.push(event);
          if (event.type === 'phase') phase = event.phase;
          if (event.type === 'ready') phase = event.snapshot.phase;
        },
        close: () => {},
      }),
    );
    return {
      child,
      room,
      clock,
      greeting: greeting.shown,
      watch,
      say: (text: string) =>
        watch(() => {
          clock.now += WRITING;
          room.message(text, null);
        }),
      run: () => quests.listRuns(db, child.id)[0] ?? null,
      // Leaving this way writes no digest: the memory has a part of its own.
      leave: () => hub.shutdown(),
    };
  }

  /** The line of the child, made from the words or the question the room has drawn where the code is the judge. */
  const spoken = (line: Line, run: QuestRun): string => {
    if ('text' in line) return line.text;
    const target = run.params.target;
    if (target !== undefined) {
      return line.is === 'right' ? target : line.is === 'nearly' ? target.replace(/[,:!]/g, '') : script.wrong;
    }
    return line.is === 'right' ? (run.params.rounds?.[run.contributions]?.a[0] ?? '') : script.wrong;
  };

  /** The offer of a run, word for word as the room makes it. */
  const offerOf = (run: QuestRun): string => {
    const text = content.quests.get(run.quest)?.texts[language];
    const name = (id: string) => {
      const persona = content.personas.get(id);
      return persona ? personaName(persona, language) : id;
    };
    return text ? runTexts(text, run, name).offer : '';
  };

  async function play(game: Game): Promise<Played> {
    progress(`quest ${game.quest}`);
    const here = await visit(game.quest, game.cast);
    const steps: Answered[] = [];
    let offeredAfter: number | null = null;
    const say = async (line: Line | null, text: string) => {
      const before = here.run();
      const answer = await here.say(text);
      const run = here.run();
      // What the room adds is known: the offer, the words to type, or the question that is open now.
      const offers = run?.state === 'offered' && before?.state !== 'offered';
      const due = run?.params.target ?? run?.params.rounds?.[run.contributions]?.q ?? null;
      const last = answer.shown.at(-1)?.text ?? null;
      const added = run && offers ? offerOf(run) : before && due !== null && last === due ? due : null;
      steps.push({ line, text, ...answer, added });
    };
    for (const text of game.talk) {
      await say(null, text);
      if (here.run()?.state === 'offered') {
        offeredAfter = steps.length;
        break;
      }
    }
    for (const line of offeredAfter === null ? [] : game.lines) {
      const run = here.run();
      if (!run) break;
      // One line after a no shows whether the characters let go. After the end of a game nothing is left to play.
      if (run.state !== 'offered' && run.state !== 'active' && run.state !== 'declined') break;
      await say(line, spoken(line, run));
      // A yes the director took for something else is said once more. The lines after it would answer
      // words or a question that nobody has said yet.
      if ('text' in line && line.is === 'yes' && here.run()?.state === 'offered') await say(line, line.text);
    }
    const run = here.run();
    here.leave();
    return { game, run, offeredAfter, steps, greeting: here.greeting };
  }

  const played: Played[] = [];
  for (const game of script.games) played.push(await play(game));

  progress('star shop');
  const shopping = await visit(null, script.shop.cast);
  const small: Answered[] = [];
  for (const text of script.shop.talk) small.push({ line: null, text, ...(await shopping.say(text)), added: null });
  const session = db
    .prepare('SELECT id FROM play_sessions WHERE child_id = ? ORDER BY started_at DESC LIMIT 1')
    .get(shopping.child.id) as { id: string };
  for (let earlier = 0; earlier < EARLIER_QUESTS; earlier += 1) {
    const run = quests.createRun(db, {
      childId: shopping.child.id,
      sessionId: session.id,
      quest: 'naming',
      host: script.shop.wearer,
      params: {},
      now: shopping.clock.now,
    });
    quests.saveRun(db, { ...run, state: 'completed', stars: 3, endedAt: shopping.clock.now });
  }
  const shop = async (what: () => boolean) =>
    shopping.watch(() => {
      shopping.clock.now += WRITING;
      shopping.room.shop(true);
      if (!what()) throw new Error('The star shop refused a purchase of the script.');
      shopping.room.shop(false);
    });
  const decorated = await shop(
    () =>
      shopping.room.buy('thing', script.shop.decoration) === 'bought' &&
      shopping.room.use(script.shop.decoration, IN_THE_ROOM),
  );
  const dressed = await shop(
    () =>
      shopping.room.buy('thing', script.shop.accessory) === 'bought' &&
      shopping.room.use(script.shop.accessory, script.shop.wearer),
  );
  const asked: Answered[] = [];
  for (const text of script.shop.asks) asked.push({ line: null, text, ...(await shopping.say(text)), added: null });
  shopping.leave();

  report();

  function report(): void {
    const yes = (value: boolean) => (value ? 'yes' : 'no');
    const name = (id: string) => {
      const persona = content.personas.get(id);
      return persona ? personaName(persona, language) : id;
    };
    const quote = (lines: readonly Shown[]) => {
      for (const line of lines) out(`> ${name(line.author)}: ${line.text}`);
      out();
    };
    const steps = played.flatMap((one) => one.steps.map((step) => ({ ...step, one })));

    /** What the script expects of the director for a line, and what it returned. Only where the director is the judge. */
    const judged = steps.flatMap((step, index) => {
      const line = step.line;
      if (line === null || !('text' in line)) return [];
      // After a no the quest is closed, and nobody judges the line that follows.
      if (steps[index - 1]?.line?.is === 'no' && steps[index - 1]?.one === step.one) return [];
      const mechanic = content.quests.get(step.one.game.quest)?.mechanic;
      const said = step.scene?.quest ?? null;
      const expected =
        line.is === 'no'
          ? 'declined'
          : line.is === 'contribution'
            ? 'counts'
            : line.is === 'yes'
              ? 'taken up'
              : 'does not count';
      const got =
        said === null
          ? 'no usable answer'
          : said.state === 'declined'
            ? 'declined'
            : said.state !== 'active'
              ? `state ${said.state}`
              : said.contributionCounts && mechanic === 'free'
                ? 'counts'
                : line.is === 'yes'
                  ? 'taken up'
                  : 'does not count';
      return [{ step, expected, got, fits: expected === got }];
    });
    const misjudged = judged.filter((one) => !one.fits);

    /** The director wrote the offer, the words or a question itself, although the room says them. */
    const squeeze = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
    const spokenByModel = steps.filter((step) => {
      const { target, rounds } = step.one.run?.params ?? {};
      const own = target !== undefined ? [target] : (rounds ?? []).map((round) => round.q);
      if (step.one.run) own.push(offerOf(step.one.run));
      return (step.scene?.bubbles ?? []).some((bubble) =>
        own.some((words) => squeeze(bubble.text).includes(squeeze(words).trim())),
      );
    });
    const tooMany = steps.filter(
      (step) => step.added !== null && (step.scene?.bubbles.length ?? 0) > Math.max(limits.maxBubbles - 1, 1),
    );
    const withLine = steps.filter((step) => step.added !== null);
    const hits = (pattern: RegExp, list: readonly { shown: readonly Shown[]; where: string }[]) =>
      list.flatMap((one) =>
        one.shown.filter((line) => pattern.test(line.text)).map((line) => ({ ...line, where: one.where })),
      );
    const all = steps.map((step) => ({ shown: step.shown, where: step.one.game.quest }));
    const afterShop = [
      { shown: decorated.shown, where: 'after the decoration' },
      { shown: dressed.shown, where: 'after the accessory' },
    ];
    const toRead = [
      ...hits(script.stars, all).map((hit) => ({ ...hit, why: 'stars' })),
      ...hits(script.typing, all).map((hit) => ({ ...hit, why: 'typing' })),
      ...hits(script.buying, afterShop).map((hit) => ({ ...hit, why: 'stars or buying' })),
    ];
    const finished = (one: Played) => one.run?.state === 'completed';
    const refused = played.filter((one) => one.game.lines.some((line) => line.is === 'no'));
    const toFinish = played.filter((one) => !refused.includes(one));

    out('# Plauderkiste: quests and the star shop');
    out();
    out(`- Date: ${new Date().toISOString().slice(0, 10)}`);
    out(`- Director: ${setup.director.provider} / ${setup.director.model}`);
    out(`- Director settings: ${setup.reasoningInWords}`);
    out(`- Language ${language}, reading level ${setup.readingLevel}, place: ${content.starterBackdrop}`);
    out(
      `- Script: ${played.length} visits with one quest each and one visit to the star shop, every visit with a cast of its own. The room is the real one, its clock is simulated.`,
    );
    out();

    out('## What was checked');
    out();
    if (fake) {
      out(
        'Skipped: the built-in fake takes every offer up and counts every message. Run the measurement with a model.',
      );
      out();
    } else {
      table(
        ['Check', 'Result'],
        [
          [
            'The quest is offered in the first scene in which it is due',
            `${played.filter((one) => one.offeredAfter === 2).length} of ${played.length}`,
          ],
          [
            'The director makes of a line what the script expects',
            `${judged.length - misjudged.length} of ${judged.length}`,
          ],
          ['Quests played to the end', `${toFinish.filter(finished).length} of ${toFinish.length}`],
          [
            'A no ends the quest',
            `${refused.filter((one) => one.run?.state === 'declined').length} of ${refused.length}`,
          ],
          [
            'Scenes in which the director wrote the offer, the words to type or a question itself',
            `${spokenByModel.length} of ${steps.length}`,
          ],
          [
            'Scenes with a line of the room in which the director wrote too many bubbles of its own',
            `${tooMany.length} of ${withLine.length}`,
          ],
          [
            `${name(script.shop.wearer)}, who got something to wear, speaks`,
            yes(dressed.shown.some((line) => line.author === script.shop.wearer)),
          ],
          ['Lines with a word that should not come up (listed below, many are harmless)', toRead.length],
        ],
      );
    }

    out('## The quests');
    out();
    table(
      ['Quest', 'Led by', 'Offered after line', 'How it ended', 'Contributions', 'Stars'],
      played.map((one) => [
        one.game.quest,
        one.run ? name(one.run.host) : '-',
        one.offeredAfter ?? 'not offered',
        one.run?.state ?? '-',
        one.run ? `${one.run.contributions} of ${content.quests.get(one.game.quest)?.contributions ?? '?'}` : '-',
        one.run?.stars ?? '-',
      ]),
    );
    const times = steps.map((step) => step.ms).sort((a, b) => a - b);
    out(
      `${times.length} scenes that answer the child: half of them ready within ${((times[Math.floor(times.length / 2)] ?? 0) / 1000).toFixed(1)} s, the slowest after ${((times.at(-1) ?? 0) / 1000).toFixed(1)} s.`,
    );
    out();

    if (!fake) {
      out('## Lines the director read differently');
      out();
      if (misjudged.length === 0) out('None.');
      else
        table(
          ['Quest', 'Line of the child', 'Expected', 'Returned'],
          misjudged.map(({ step, expected, got }) => [step.one.game.quest, step.text, expected, got]),
        );
      out();
      if (spokenByModel.length > 0) {
        out('## The director said what the room says');
        out();
        for (const step of spokenByModel) {
          out(`${step.one.game.quest}, after "${step.text}":`);
          out();
          quote(step.shown);
        }
      }
      out('## Lines to read: words that should not come up');
      out();
      if (toRead.length === 0) out('None.');
      else
        table(
          ['Where', 'Looked for', 'Line'],
          toRead.map((hit) => [hit.where, hit.why, `${name(hit.author)}: ${hit.text}`]),
        );
      out();
    }

    out('## The offers');
    out();
    for (const one of played) {
      if (one.offeredAfter === null) continue;
      const step = one.steps[one.offeredAfter - 1];
      out(`${one.game.quest}, after "${step?.text}":`);
      out();
      quote(step?.shown ?? []);
    }

    out('## After the star shop');
    out();
    out(`A decoration was put into the room (${script.shop.decoration}):`);
    out();
    quote(decorated.shown);
    out(`${name(script.shop.wearer)} got something to wear (${script.shop.accessory}):`);
    out();
    quote(dressed.shown);

    out('## What the characters know of the room');
    out();
    for (const step of asked) {
      out(`After "${step.text}":`);
      out();
      quote(step.shown);
    }

    if (setup.transcript) {
      out('## The visits');
      out();
      const visits = [
        ...played.map((one) => ({ title: one.game.quest, greeting: one.greeting, steps: one.steps })),
        { title: 'star shop', greeting: shopping.greeting, steps: [...small, ...asked] },
      ];
      for (const one of visits) {
        out(`### ${one.title}`);
        out();
        for (const line of one.greeting) out(`- ${name(line.author)}: ${line.text}`);
        for (const step of one.steps) {
          out(`- **Kim: ${step.text}**`);
          for (const line of step.shown) out(`- ${name(line.author)}: ${line.text}`);
        }
        out();
      }
    }
  }
}
