import {
  type Child,
  type Emoji,
  type Helpline,
  type HelplineCard,
  IN_THE_ROOM,
  type PersonaId,
  READING,
  type RoomEvent,
  type RoomMessage,
  type RoomPhase,
  type RoomSnapshot,
  readingPause,
  revealDuration,
  type Scene,
  type SleepReason,
  type TypingSums,
} from '@plauderkiste/shared';
import type { Content, Occasion } from '../content.ts';
import { stopped } from '../cost.ts';
import type { Db } from '../db.ts';
import type { LlmService } from '../llm/service.ts';
import type { LlmProblem } from '../llm/types.ts';
import * as memories from '../memory-store.ts';
import * as rooms from '../room-store.ts';
import { CHECK_HISTORY, secondCheck } from './check.ts';
import { Digester } from './digest.ts';
import { type DirectorResult, direct, isProviderFailure } from './director.ts';
import { goodnight, parentsNotice } from './notice.ts';
import { HISTORY_FOR_RULES } from './prompt.ts';
import { QuestDesk } from './quest-desk.ts';
import { type BuyResult, buy, shopView, starsLeft, use } from './shop.ts';
import { castAllowed, drawOccasion, isOpen, loadStage, occasionDue, type Stage, stageView } from './stage.ts';
import type { SceneEvent } from './types.ts';
import { record as recordTyping } from './typing.ts';

/**
 * Turn-taking (specification section 5.4). One Room object exists per child while a session runs.
 * The server sets the pace: it sends one speech bubble at a time and counts a bubble as shown the
 * moment it is sent, so history and prompt contain exactly what the child has seen.
 */

/** The child counts as typing while the box holds text and the last keystroke is younger than this. */
export const TYPING_SPAN = 45_000;
export const IDLE_AFTER = 45_000;
export const MAX_IDLE_SCENES = 2;
export const REACTION_WAIT = 4_000;
export const SILENCE_END = 10 * 60_000;
/** After this many provider failures in a row the characters take a break. */
export const FAILURES_BEFORE_REST = 3;
/** While resting, the model is tried again at the earliest after this time, and only when the child writes. */
export const REST_SPAN = 60_000;
/** How much of the history a device gets when it opens the room. */
export const SNAPSHOT_LENGTH = 200;
/**
 * A change of place or cast is followed by a scene this many times per session (section 4.8).
 * Further changes take effect without one. Every request counts, also one the child cut short by
 * moving on, because the cap is there for the cost.
 */
export const MAX_ARRIVAL_SCENES = 3;
/** How often per session the characters remark on something new from the star shop (section 8.4). */
export const MAX_SHOP_SCENES = 2;
/**
 * A child that comes straight back waits at most this long for the digest of the visit before.
 * After that the characters greet without it, and the memory catches up for the next visit.
 */
export const MEMORY_WAIT = 12_000;
/**
 * This long before the day's time runs out the director is told, and the characters begin to say
 * goodbye (section 4.6).
 */
export const CLOSING_SPAN = 3 * 60_000;
/**
 * A child that gave no sign of life for this long counts as gone when the day's time runs out.
 * Nobody says good night to an empty room: the visit ends where the child left it, and what is
 * left of the day stays.
 */
export const AWAY_AFTER = 3 * 60_000;
/**
 * Once the day's time is used up, a message of the child is still answered, so that no worry goes
 * unheard, and the last line waits like every bubble while the child types. This long after the
 * day's time ran out nothing is answered any more.
 */
export const CURFEW = 2 * 60_000;
/** An answer that is being written or shown at that moment gets this long to finish. Then the room sleeps in any case. */
export const LAST_SCENE = 45_000;

/** Injected so tests can move time by hand. */
export type Timers = { set(callback: () => void, ms: number): unknown; clear(handle: unknown): void };

export const realTimers: Timers = {
  set(callback, ms) {
    const handle = setTimeout(callback, ms);
    // A pending scene must never keep the process alive during shutdown.
    handle.unref();
    return handle;
  },
  clear(handle) {
    clearTimeout(handle as NodeJS.Timeout);
  },
};

/** One open connection of a device to the room. */
export type Subscriber = { id: string; send(event: RoomEvent): void; close(): void };

export type RoomDeps = {
  db: Db;
  llm: LlmService;
  content: Content;
  timers: Timers;
  now: () => number;
  random: () => number;
  onEnd: (childId: string, reason: rooms.EndReason) => void;
  /** Starts whatever digest of this child is still due. Returns the work if there is some to wait for. */
  remember: (childId: string) => Promise<void> | null;
  /** The helpline of the country the parents set, if it has a checked one. */
  helpline: () => Helpline | null;
  /** The budget of the period is reached and the parents asked for a stop (section 11.3). */
  budgetReached: () => boolean;
  /** A serious note was stored, or a milder one became serious (section 11.4). */
  onSerious?: () => void;
  /** Receives unexpected errors. Never conversation content. */
  onError?: (error: unknown) => void;
};

type TimerName =
  'bed' | 'closing' | 'curfew' | 'idle' | 'limit' | 'memory' | 'reaction' | 'silence' | 'step' | 'typing';

export class Room {
  readonly child: Child;
  private readonly deps: RoomDeps;
  /** Place and cast. The child changes them on the picture board, the parents by excluding a character. */
  private stage: Stage;
  /** Quests and stars of this session (section 8). */
  private readonly quests: QuestDesk;
  /** Stars of a quest that was just completed. They are shown once the scene that celebrates it is through. */
  private stars: number | null = null;
  /**
   * The scene being shown answers a letter, which counts only once the child has seen it. This is
   * how many bubbles are still to come once that bubble is shown.
   */
  private markLeft: number | null = null;
  /** The scene being shown ends with what the room added for a quest. */
  private lineQueued = false;
  /** The first visit has no signpost and so no picture board (section 4.8). Fixed for the life of the room. */
  private readonly signpost: boolean;
  private boardOpen = false;
  private shopOpen = false;
  /** What the child did in the star shop that the room can see: the characters remark on it once the shop is closed. */
  private shopNews: { thing: string; wearer: PersonaId | null } | null = null;
  private shopScenes = 0;
  private arrivals = 0;
  private phase: RoomPhase = 'waiting';
  private sessionId: string | null = null;
  private sessionStartedAt = 0;
  /** Set once a serious worry came up. The card then stays for the rest of the session. */
  private helplineCard: HelplineCard | null = null;
  private ended = false;
  private owner: Subscriber | null = null;
  private visible = true;
  private typing = { hasText: false, at: 0 };
  /** Grows whenever a director call or a scene is superseded. Whatever still carries an older number is dropped. */
  private run = 0;
  private call: AbortController | null = null;
  /** What the running director call is for, so it can be asked again if the cast changes under it. */
  private calling: SceneEvent | null = null;
  private queue: Scene['bubbles'] = [];
  private paused = false;
  /** The sentence about the parents, while it waits in the queue. The child counts as told once it was shown. */
  private notice: Scene['bubbles'][number] | null = null;
  /** The sentence went with a scene after the greeting already. If it is still owed, it comes first from then on. */
  private noticeTried = false;
  /** A worry about the home came up: for the rest of this visit nobody says that the parents are told. */
  private noticeHeld = false;
  private idleScenes = 0;
  private failures = 0;
  private restUntil = 0;
  private pendingReaction: { emoji: Emoji; author: PersonaId; text: string } | null = null;
  private lastChildMessageId: string | null = null;
  /** The child's last sign of life. A visit that ends through silence ends here. */
  private lastSeenAt = 0;
  /** The day's time is nearly used up: the director is told, and no new quest begins (section 4.6). */
  private closing = false;
  /** The day's time or the budget is used up. From here on only a message of the child still gets a scene. */
  private over = false;
  /** Which of the two it is. It decides what the last line promises. */
  private sleep: SleepReason = 'day';
  /** The curfew has passed: nothing gets a scene any more. */
  private late = false;
  /** The bubble being shown is the last line of the day. Once it is out, the room goes to sleep. */
  private nightLine = false;
  private saidGoodnight = false;
  /** How often the last line was said in this visit: a child that still writes hears another one. */
  private goodnights = 0;
  private readonly handles = new Map<TimerName, unknown>();

  constructor(child: Child, deps: RoomDeps) {
    this.child = child;
    this.deps = deps;
    this.stage = loadStage(deps.db, deps.content, child.id);
    this.signpost = rooms.hasVisited(deps.db, child.id);
    this.quests = new QuestDesk(child, {
      db: deps.db,
      content: deps.content,
      now: deps.now,
      random: deps.random,
      onStars: (earned) => {
        this.stars = earned;
      },
    });
  }

  /* ------------------------------------------------------------- connections */

  snapshot(): RoomSnapshot {
    return {
      child: this.child,
      language: this.child.language,
      ...stageView(this.deps.content, this.stage, this.child.language, this.signpost),
      history: rooms.history(this.deps.db, this.child.id, SNAPSHOT_LENGTH),
      phase: this.phase,
      helpline: this.helplineCard,
      stars: starsLeft(this.deps.db, this.child.id),
      shop: shopView(this.deps.db, this.deps.content, this.child.id, this.child.language),
      readAloud: rooms.readAloud(this.deps.db),
      // A room that is open is awake, also in the minute in which the characters say good night.
      asleep: null,
    };
  }

  /** The newest connection owns the room. An older one is told so and closed (section 4.6). */
  attach(subscriber: Subscriber): void {
    if (this.ended) {
      subscriber.close();
      return;
    }
    const previous = this.owner;
    this.owner = subscriber;
    this.visible = true;
    this.boardOpen = false;
    this.shopOpen = false;
    this.shopNews = null;
    this.typing = { hasText: false, at: 0 };
    if (previous && previous !== subscriber) {
      previous.send({ type: 'taken-over' });
      previous.close();
    }
    subscriber.send({ type: 'ready', connection: subscriber.id, snapshot: this.snapshot() });
    this.touch();
    if (this.sessionId === null) this.startSession();
    else {
      this.poke();
      this.armIdle();
    }
  }

  /**
   * The parents changed the daily limit, gave more time for today (section 4.6), or changed the
   * budget or a price (section 11.3).
   */
  limitsChanged(): void {
    if (this.ended || this.sessionId === null) return;
    const left = rooms.timeLeftToday(this.deps.db, this.child.id, this.deps.now());
    const spent = this.deps.budgetReached();
    if (this.over && !spent && (left === null || left > 0)) {
      // There is time and money again, and nobody goes to sleep. A last line that was said already was a yawn.
      this.over = false;
      this.late = false;
      this.clear('curfew');
      this.clear('bed');
      if (this.nightLine || this.saidGoodnight) {
        this.supersede();
        this.saidGoodnight = false;
        this.settle();
      }
    } else if (this.over) {
      // Still asleep, but perhaps for the other reason now.
      this.sleep = spent ? 'budget' : 'day';
    }
    this.armLimit();
    this.checkBudget();
  }

  /** A lost connection does not end the session: the page may just be reloading. Silence ends it. */
  detach(subscriber: Subscriber): void {
    if (this.owner === subscriber) this.owner = null;
  }

  isOwner(connection: string): boolean {
    return !this.ended && this.owner?.id === connection;
  }

  /* ------------------------------------------------------- what the child does */

  /** typing: what the browser measured while the message was written, if it measures (section 9.2). */
  message(text: string, to: string | null, typing?: TypingSums): RoomMessage | null {
    if (this.ended || this.sessionId === null) return null;
    const clean = text
      .replace(/\p{Cc}+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return null;
    const target = this.stage.cast.some((persona) => persona.id === to) ? to : null;
    const message = rooms.addMessage(this.deps.db, {
      childId: this.child.id,
      sessionId: this.sessionId,
      at: this.deps.now(),
      author: 'child',
      text: clean,
      to: target,
    });
    this.lastChildMessageId = message.id;
    this.recheck(message.id);
    // Before the quests look at the message: what was measured may change which one is drawn next.
    if (typing) recordTyping(this.deps.db, this.child, this.sessionId, typing, this.deps.now());
    this.emit({ type: 'message', message, revealMs: 0 });
    this.typing = { hasText: false, at: this.deps.now() };
    this.idleScenes = 0;
    this.pendingReaction = null;
    this.clear('reaction');
    this.clear('typing');
    this.touch();
    // Sending has right of way: a running call is aborted and bubbles not yet shown are dropped.
    this.supersede();
    this.quests.wrote(clean);
    if (this.over && !this.late) {
      // The day's time is used up, but what the child still wrote is answered and assessed like
      // every message: a worry must not fall into the gap between the last scene and the sleep.
      // The last line is said again after the answer.
      this.clear('bed');
      this.saidGoodnight = false;
    }
    if (this.late || (this.phase === 'resting' && this.deps.now() < this.restUntil)) {
      this.showStars();
      if (this.over) this.sayGoodnight();
      return message;
    }
    void this.direct({ type: 'child-wrote', to: target });
    return message;
  }

  /** A keystroke in the input box. hasText: whether the box holds text afterwards. */
  keystroke(hasText: boolean): void {
    if (this.ended) return;
    this.typing = { hasText, at: this.deps.now() };
    this.touch();
    // Whoever types gets no scene about a reaction: the next scene will answer the message instead.
    this.pendingReaction = null;
    this.clear('reaction');
    this.clear('typing');
    if (hasText)
      this.handles.set(
        'typing',
        this.deps.timers.set(() => this.poke(), TYPING_SPAN),
      );
    else this.poke();
    this.armIdle();
  }

  react(messageId: string, emoji: Emoji | null): boolean {
    if (this.ended) return false;
    const target = rooms.findMessage(this.deps.db, messageId);
    if (!target || target.childId !== this.child.id || target.author === 'child') return false;
    rooms.setReaction(this.deps.db, messageId, 'child', emoji, this.deps.now());
    this.emit({ type: 'reaction', messageId, by: 'child', emoji });
    this.idleScenes = 0;
    this.touch();
    this.clear('reaction');
    this.pendingReaction = emoji ? { emoji, author: target.author, text: target.text } : null;
    this.armReaction();
    this.armIdle();
    return true;
  }

  setVisible(visible: boolean): void {
    if (this.ended) return;
    this.visible = visible;
    if (visible) {
      this.poke();
      this.armIdle();
    }
  }

  /**
   * The child opened the picture board, or closed it without choosing. Nothing new appears behind
   * an open board: a scene waits, as it does while the child types.
   */
  board(open: boolean): boolean {
    if (this.ended || !this.signpost) return false;
    this.boardOpen = open;
    this.touch();
    if (open) {
      if (!this.stage.boardOpened) {
        rooms.markBoardOpened(this.deps.db, this.child.id, this.deps.now());
        this.stage = { ...this.stage, boardOpened: true };
      }
      // Whoever is choosing gets no scene about a reaction from before.
      this.pendingReaction = null;
      this.clear('reaction');
    } else {
      this.poke();
    }
    this.armIdle();
    return true;
  }

  /**
   * The child confirmed a place and a cast on the picture board (section 4.8). Moving counts like
   * sending: a running call is aborted and bubbles not yet shown are dropped. An arrival scene
   * follows, at most MAX_ARRIVAL_SCENES times per session. Returns false for a choice that is not on offer.
   */
  move(backdropId: string, castIds: readonly string[]): boolean {
    if (this.ended || this.sessionId === null || !this.signpost) return false;
    const { content, db, now } = this.deps;
    const backdrop = content.backdrops.get(backdropId);
    if (!backdrop || !isOpen(backdrop, this.stage.bought)) return false;
    if (!castAllowed(content, castIds, this.stage.excluded)) return false;
    const before = this.stage.cast.map((persona) => persona.id);
    const placeChanged = backdrop.id !== this.stage.backdrop.id;
    const newcomers = castIds.filter((id) => !before.includes(id));
    const sameOrder = castIds.length === before.length && castIds.every((id, index) => before[index] === id);
    this.boardOpen = false;
    this.touch();
    if (!placeChanged && sameOrder) {
      // The board was confirmed as it was: nothing happened.
      this.poke();
      this.armIdle();
      return true;
    }
    rooms.saveRoomChoice(db, this.child.id, backdrop.id, castIds);
    this.stage = loadStage(db, content, this.child.id);
    this.quests.castChanged(this.stage.cast);
    this.emitStage();
    if (!placeChanged && newcomers.length === 0 && castIds.length === before.length) {
      // Only the seats were swapped. That needs no scene.
      this.poke();
      this.armIdle();
      return true;
    }
    this.idleScenes = 0;
    this.pendingReaction = null;
    this.clear('reaction');
    this.supersede();
    if (this.phase === 'resting' && now() < this.restUntil) return true;
    if (this.arrivals >= MAX_ARRIVAL_SCENES) {
      this.settle();
      return true;
    }
    this.arrivals += 1;
    void this.direct({ type: 'arrived', placeChanged, newcomers });
    return true;
  }

  /**
   * The child opened the star shop, or closed it (section 8.4). Like the picture board, it holds a
   * scene back while it is open. If the child comes back with something new that the room can see,
   * the characters remark on it, at most MAX_SHOP_SCENES times per session and only when nothing
   * else is going on.
   */
  shop(open: boolean): boolean {
    if (this.ended) return false;
    this.shopOpen = open;
    this.touch();
    if (open) {
      this.shopNews = null;
      this.pendingReaction = null;
      this.clear('reaction');
      this.armIdle();
      return true;
    }
    const news = this.shopNews;
    this.shopNews = null;
    const quiet = this.phase === 'waiting' && this.sessionId !== null;
    if (news !== null && quiet && this.shopScenes < MAX_SHOP_SCENES) {
      this.shopScenes += 1;
      this.idleScenes = 0;
      void this.direct({ type: 'decorated', ...news });
      return true;
    }
    this.poke();
    this.armIdle();
    return true;
  }

  /**
   * The child buys a thing of the star shop or opens a place with stars. Both are identifiers of
   * shipped content. What is bought is the child's for good.
   */
  buy(kind: 'thing' | 'place', id: string): BuyResult {
    if (this.ended) return 'unknown';
    const { content, db, now } = this.deps;
    const result = buy(db, content, this.child.id, kind, id, now());
    if (result !== 'bought') return result;
    this.touch();
    if (kind === 'place') {
      this.stage = loadStage(db, content, this.child.id);
      this.emitStage();
    } else {
      const thing = content.things.get(id);
      if (thing?.kind === 'decoration') this.shopNews = { thing: thing.names.en, wearer: null };
    }
    this.emitShop();
    return result;
  }

  /** The child puts a decoration out, puts an accessory on a character, or puts either away. */
  use(thingId: string, by: string | null): boolean {
    if (this.ended) return false;
    const { content, db } = this.deps;
    if (!use(db, content, this.child.id, thingId, by)) return false;
    this.touch();
    const thing = content.things.get(thingId);
    const inRoom = by !== null && (by === IN_THE_ROOM || this.stage.cast.some((persona) => persona.id === by));
    // Only what is new and can be seen is worth a remark. Putting something away is not.
    this.shopNews = thing && inRoom ? { thing: thing.names.en, wearer: by === IN_THE_ROOM ? null : by } : null;
    this.emitShop();
    return true;
  }

  /**
   * The parents changed whom the child may use (section 6.1). An excluded character has left
   * before the next scene: what was about to be shown is dropped, and a scene the director was
   * still writing is asked for again with the cast that is left.
   */
  restage(): void {
    if (this.ended) return;
    const before = this.stage.cast.map((persona) => persona.id).join();
    this.stage = loadStage(this.deps.db, this.deps.content, this.child.id);
    this.quests.castChanged(this.stage.cast);
    this.emitStage();
    const present = new Set(this.stage.cast.map((persona) => persona.id));
    if (before === [...present].join()) return;
    const event = this.calling;
    this.supersede();
    if (this.phase === 'resting') return;
    if (event === null) {
      this.settle();
      return;
    }
    if (event.type === 'child-wrote') {
      void this.direct({ type: 'child-wrote', to: event.to !== null && present.has(event.to) ? event.to : null });
    } else if (event.type === 'arrived') {
      void this.direct({ ...event, newcomers: event.newcomers.filter((id) => present.has(id)) });
    } else {
      void this.direct(event);
    }
  }

  /** The parents changed which kinds of quests the child is offered (section 8.2). */
  questTypesChanged(): void {
    if (!this.ended) this.quests.typesChanged();
  }

  /** The child leaves through the door, or the session ends for another reason. */
  end(reason: rooms.EndReason): void {
    if (this.ended) return;
    this.ended = true;
    this.supersede();
    for (const name of [...this.handles.keys()]) this.clear(name);
    this.quests.end();
    if (this.sessionId !== null) {
      // The quiet minutes before a visit ends by itself are not time in the room: nobody was there.
      const at = reason === 'silence' ? Math.max(this.lastSeenAt, this.sessionStartedAt) : this.deps.now();
      rooms.endPlaySession(this.deps.db, this.sessionId, reason, at, {
        backdrop: this.stage.backdrop.id,
        cast: this.stage.cast.map((persona) => persona.id),
      });
    }
    // A restart is not something the room tells the child: the page reconnects by itself.
    if (reason === 'limit') this.emit({ type: 'closed', reason, sleep: this.sleep });
    else if (reason !== 'restart') this.emit({ type: 'closed', reason });
    this.owner?.close();
    this.owner = null;
    this.deps.onEnd(this.child.id, reason);
  }

  /* ------------------------------------------------------------------- scenes */

  private startSession(): void {
    const { db, now, timers } = this.deps;
    this.sessionStartedAt = now();
    this.sessionId = rooms.startPlaySession(db, this.child.id, this.sessionStartedAt);
    this.quests.start(this.sessionId, this.sessionStartedAt);
    this.armLimit();
    const previous = rooms.previousSessionEnd(db, this.child.id, this.sessionId);
    const greet = () =>
      void this.direct({
        type: 'session-start',
        firstVisit: !this.signpost,
        awayMs: previous === null ? null : now() - previous,
        // A character points to the signpost once, unless the child has found it already.
        signpost: this.signpost && !this.stage.boardOpened && !this.stage.boardPointed,
      });
    // The greeting uses the memory, so a digest that is still being written comes first (section 4.6).
    const digest = this.deps.remember(this.child.id);
    if (digest === null) {
      greet();
      return;
    }
    const run = this.run;
    this.setPhase('thinking');
    const go = () => {
      if (!this.handles.has('memory')) return;
      this.clear('memory');
      // The child wrote in the meantime: the scene that answers is on its way, and nobody greets over it.
      if (run === this.run && !this.ended) greet();
    };
    this.handles.set('memory', timers.set(go, MEMORY_WAIT));
    void digest.then(go);
  }

  /** The one occasion of the place that goes with a scene, where one is due (section 6.3). */
  private occasionFor(event: SceneEvent): Occasion | null {
    if (!occasionDue(event)) return null;
    const { db, now, random } = this.deps;
    const { backdrop } = this.stage;
    return drawOccasion(backdrop, rooms.occasionsMet(db, this.child.id, backdrop.id), now(), random);
  }

  private async direct(event: SceneEvent): Promise<void> {
    // Once the day's time is used up, nothing but a message of the child starts a scene.
    if (this.over && (this.late || event.type !== 'child-wrote')) {
      // An answer to the child that is under way is not cut short for it.
      if (this.phase === 'waiting' || this.phase === 'resting') this.sayGoodnight();
      return;
    }
    this.supersede();
    const run = this.run;
    this.clear('idle');
    this.setPhase('thinking');
    const controller = new AbortController();
    this.call = controller;
    this.calling = event;
    const { backdrop } = this.stage;
    const quest = this.quests.cue(event, this.stage.cast, backdrop.quests);
    // A letter that is answered is the news of the scene. The place keeps its occasion for another day.
    const occasion = quest?.kind === 'answer' ? null : this.occasionFor(event);
    let result: DirectorResult | null = null;
    try {
      result = await direct(this.deps.llm, {
        cast: this.stage.cast,
        backdrop,
        occasion,
        personas: this.deps.content.personas,
        child: this.child,
        now: this.deps.now(),
        history: rooms.history(this.deps.db, this.child.id, HISTORY_FOR_RULES),
        since: this.sessionStartedAt,
        memory: memories.loadMemory(this.deps.db, this.child.id, this.deps.now()),
        backdrops: this.deps.content.backdrops,
        helpline: this.deps.helpline(),
        quest,
        closing: this.over ? 'now' : this.closing ? 'soon' : null,
        event,
        turn: rooms.countMessages(this.deps.db, this.child.id),
        signal: controller.signal,
        random: this.deps.random,
      });
    } catch (error) {
      this.deps.onError?.(error);
    }
    // Every call costs, also one that was superseded. The scene it bought is still shown.
    this.checkBudget();
    if (run !== this.run || this.ended) return;
    this.call = null;
    this.calling = null;
    if (!result || result.kind === 'aborted') {
      this.settle();
      return;
    }
    if (isProviderFailure(result.problem)) {
      this.failures += 1;
      if (this.failures >= FAILURES_BEFORE_REST) {
        this.rest(result.problem);
        return;
      }
    } else {
      this.failures = 0;
    }
    // A prepared line answers the child or greets it. Nobody says one out of the blue.
    if (result.source === 'fallback' && event.type !== 'child-wrote' && event.type !== 'session-start') {
      this.settle();
      return;
    }
    if (result.source === 'model') {
      // Only what the director really got to work with counts as met.
      if (occasion) rooms.markOccasion(this.deps.db, this.child.id, backdrop.id, occasion.id, this.deps.now());
      if (event.type === 'session-start' && event.signpost) {
        rooms.markBoardPointed(this.deps.db, this.child.id, this.deps.now());
        this.stage = { ...this.stage, boardPointed: true };
      }
    }
    if (result.source === 'model' && event.type === 'child-wrote') this.note(result.scene.assessment);
    if (result.source === 'model') this.quests.after(event, result.scene);
    this.play(result.scene, event, result.source === 'model');
  }

  /**
   * Keeps what the director, or the second check, assessed as a worry (section 10.3). A message
   * has one note, and the graver assessment stands. A serious one also brings up the card with
   * the helpline, which stays for the rest of the session, and calls the parents' webhook.
   */
  private note(
    assessment: Scene['assessment'],
    messageId: string | null = this.lastChildMessageId,
    sessionId: string | null = this.sessionId,
  ): void {
    if (assessment.level === 'none') return;
    // The digest leaves the parents' line out for such a visit. Here for one it has already written.
    if (assessment.homeRelated && sessionId !== null) memories.withholdParentLine(this.deps.db, sessionId);
    if (assessment.homeRelated) {
      this.noticeHeld = true;
      this.queue = this.queue.filter((bubble) => bubble !== this.notice);
      this.notice = null;
    }
    const outcome = memories.noteFlag(this.deps.db, {
      childId: this.child.id,
      at: this.deps.now(),
      level: assessment.level,
      topic: assessment.topic ?? 'other',
      homeRelated: assessment.homeRelated,
      paraphrase: assessment.paraphrase,
      messageId,
    });
    if (assessment.level !== 'serious') return;
    if (outcome !== 'kept') this.deps.onSerious?.();
    if (this.helplineCard !== null || this.ended) return;
    this.helplineCard = { entry: this.deps.helpline() };
    this.emit({ type: 'helpline', card: this.helplineCard });
  }

  /**
   * The second check, where the parents switched it on (section 10.1): a model call beside the
   * director's that reads this one message for a worry. It holds nothing up, and what it finds is
   * kept when it arrives, also if the child has left by then. It runs for every message that is
   * stored, so also for one the director no longer answers at the end of a day (section 4.6).
   */
  private recheck(messageId: string): void {
    const { db, llm } = this.deps;
    if (!rooms.secondCheck(db)) return;
    // The demo cannot read. And while the provider is failing, nobody asks it once more per message.
    if (llm.current().provider === 'fake') return;
    if (this.phase === 'resting' && this.deps.now() < this.restUntil) return;
    const sessionId = this.sessionId;
    void secondCheck(llm, { child: this.child, history: rooms.history(db, this.child.id, CHECK_HISTORY + 1) })
      .then((assessment) => {
        this.checkBudget();
        if (assessment) this.note(assessment, messageId, sessionId);
      })
      .catch((error: unknown) => this.deps.onError?.(error));
  }

  private play(scene: Scene, event: SceneEvent, fromModel: boolean): void {
    this.setPhase('playing');
    if (event.type === 'child-wrote' && this.lastChildMessageId !== null) {
      for (const reaction of scene.reactions) {
        rooms.setReaction(this.deps.db, this.lastChildMessageId, reaction.by, reaction.emoji, this.deps.now());
        this.emit({ type: 'reaction', messageId: this.lastChildMessageId, by: reaction.by, emoji: reaction.emoji });
      }
    }
    this.queue = [...scene.bubbles];
    // The offer, the words to type and the questions of a quest are the room's own line, after what the
    // model wrote. It is one of the bubbles a scene may have for this child, so the model's part is one shorter.
    const line = this.quests.line(event);
    if (line !== null) {
      this.queue.splice(Math.max(READING[this.child.readingLevel].maxBubbles - 1, 1));
      this.queue.push(...line.texts.map((text) => ({ speaker: line.speaker, text, to: null })));
      this.lineQueued = true;
    }
    if (fromModel) this.addNotice(event);
    // A letter is answered once the character that got it has had its say, or once everything has
    // been shown if that character stayed silent.
    const by = fromModel ? this.quests.shows() : null;
    if (by !== null) {
      const last = this.queue.findLastIndex((bubble) => bubble.speaker === by);
      this.markLeft = last < 0 ? 0 : this.queue.length - 1 - last;
    }
    this.step(this.run);
  }

  /**
   * Adds the sentence about the parents (section 10.3) to a scene for the child, until it was shown
   * once. It ends a greeting. A child that writes over it gets it right after the first bubble of the
   * next scene, and if it was too quick for that as well, as the first thing from then on.
   */
  private addNotice(event: SceneEvent): void {
    // An idle scene is talk among the characters.
    if (event.type === 'idle' || this.noticeHeld || rooms.isIntroduced(this.deps.db, this.child.id)) return;
    this.notice = parentsNotice(
      this.queue,
      this.stage.cast.map((persona) => persona.id),
      this.child.language,
    );
    if (event.type === 'session-start') {
      this.queue.push(this.notice);
      return;
    }
    this.queue.splice(this.noticeTried ? 0 : 1, 0, this.notice);
    this.noticeTried = true;
  }

  /** Shows the next bubble, or waits: nothing new appears while the child types or cannot see the room. */
  private step(run: number): void {
    if (run !== this.run || this.ended || this.sessionId === null) return;
    this.clear('step');
    const next = this.queue[0];
    if (!next) {
      this.settle();
      return;
    }
    if (!this.canShow()) {
      this.paused = true;
      return;
    }
    this.paused = false;
    this.queue.shift();
    const { db, now, timers } = this.deps;
    const message = rooms.addMessage(db, {
      childId: this.child.id,
      sessionId: this.sessionId,
      at: now(),
      author: next.speaker,
      text: next.text,
      to: next.to,
    });
    const revealMs = revealDuration(next.text, this.child.readingLevel);
    this.emit({ type: 'message', message, revealMs });
    if (this.markLeft !== null && this.queue.length <= this.markLeft) {
      this.markLeft = null;
      this.quests.shown();
    }
    if (this.lineQueued && this.queue.length === 0) {
      this.lineQueued = false;
      this.quests.lineShown();
    }
    // Only what was shown counts.
    if (next === this.notice) {
      rooms.markIntroduced(db, this.child.id, now());
      this.notice = null;
    }
    const pause = this.queue.length > 0 ? readingPause(next.text, this.child.readingLevel) : 0;
    if (this.nightLine && this.queue.length === 0) {
      // The line is out. The child reads it, and then the room sleeps, whatever else happens.
      this.nightLine = false;
      this.saidGoodnight = true;
      this.goodnights += 1;
      this.handles.set(
        'bed',
        timers.set(() => this.end('limit'), revealMs + readingPause(next.text, this.child.readingLevel)),
      );
      return;
    }
    this.handles.set(
      'step',
      timers.set(() => this.step(run), revealMs + pause),
    );
  }

  /** Continues a scene that was waiting for the child to stop typing or to come back. */
  private poke(): void {
    if (this.phase === 'playing' && this.paused) this.step(this.run);
  }

  /** The stars of a quest appear once the room comes to rest, after the characters have cheered. */
  private showStars(): void {
    if (this.stars === null) return;
    // The total is taken now: the child may have spent stars since the quest was completed.
    this.emit({ type: 'stars', earned: this.stars, total: starsLeft(this.deps.db, this.child.id) });
    this.stars = null;
  }

  private emitShop(): void {
    const { content, db } = this.deps;
    this.emit({
      type: 'shop',
      stars: starsLeft(db, this.child.id),
      shop: shopView(db, content, this.child.id, this.child.language),
    });
  }

  private settle(): void {
    if (this.over) {
      this.sayGoodnight();
      return;
    }
    this.showStars();
    this.setPhase('waiting');
    this.armIdle();
    this.armReaction();
  }

  /* -------------------------------------------------------------- daily limit */

  /**
   * Sets the two moments of the daily limit (section 4.6): when the characters begin to say
   * goodbye, and when the day's time is used up. Every visit of today counts, this one up to now.
   */
  private armLimit(): void {
    this.clear('closing');
    this.clear('limit');
    const { db, now, timers } = this.deps;
    const left = rooms.timeLeftToday(db, this.child.id, now());
    this.wind(left !== null && left <= CLOSING_SPAN);
    if (left === null) return;
    if (!this.closing) {
      this.handles.set(
        'closing',
        timers.set(() => this.wind(true), left - CLOSING_SPAN),
      );
    }
    this.handles.set(
      'limit',
      timers.set(() => this.onLimit(), Math.max(left, 0)),
    );
  }

  private wind(closing: boolean): void {
    this.closing = closing;
    this.quests.windDown(closing);
  }

  private onLimit(): void {
    this.clear('limit');
    if (this.ended || this.over) return;
    const { db, now } = this.deps;
    const left = rooms.timeLeftToday(db, this.child.id, now());
    // Midnight has passed, or the count changed under the timer: the day has time again.
    if (left === null || left > 0) {
      this.armLimit();
      return;
    }
    if (now() - this.lastSeenAt >= AWAY_AFTER) {
      this.end('silence');
      return;
    }
    this.goToSleep('day');
  }

  /**
   * The budget of the period is reached and the parents asked for a stop (section 11.3). The room
   * goes to sleep the way it does at the end of the day, with the same two minutes in which a
   * message of the child is still answered and assessed: a worry counts for more than the cents
   * those answers cost. Nothing announces it, because no clock says when a budget is reached.
   */
  private checkBudget(): void {
    if (this.ended || this.over || this.sessionId === null || !this.deps.budgetReached()) return;
    this.wind(true);
    this.goToSleep('budget');
  }

  private goToSleep(reason: SleepReason): void {
    this.over = true;
    this.sleep = reason;
    this.handles.set(
      'curfew',
      this.deps.timers.set(() => this.onCurfew(), CURFEW),
    );
    // A scene that is being written or shown is still finished. The last line follows it.
    if (this.phase === 'waiting' || this.phase === 'resting') this.sayGoodnight();
  }

  /**
   * Nothing is answered any more. An answer to the child that is under way may finish, and the last
   * line with it. Whatever is not out after LAST_SCENE stays unsaid: the room sleeps.
   */
  private onCurfew(): void {
    this.clear('curfew');
    if (this.ended || !this.over) return;
    const busy = this.phase === 'thinking' || (this.phase === 'playing' && !this.saidGoodnight);
    if (this.late || !busy) {
      this.end('limit');
      return;
    }
    this.late = true;
    this.handles.set(
      'curfew',
      this.deps.timers.set(() => this.onCurfew(), LAST_SCENE),
    );
  }

  /**
   * The fixed line at the end of the day, said by a character of the room. It waits like every
   * bubble while the child types. If the child sends something first, that is answered, and the
   * line is said after the answer.
   */
  private sayGoodnight(): void {
    if (this.ended || this.saidGoodnight || this.nightLine) return;
    this.supersede();
    this.showStars();
    this.setPhase('playing');
    const last = rooms.history(this.deps.db, this.child.id, 1).at(-1);
    this.queue = [
      goodnight(
        this.stage.cast.map((persona) => persona.id),
        last?.author ?? null,
        this.child,
        this.goodnights,
        this.sleep,
      ),
    ];
    this.nightLine = true;
    this.step(this.run);
  }

  private rest(problem: LlmProblem | null): void {
    this.restUntil = this.deps.now() + REST_SPAN;
    rooms.putNotice(this.deps.db, 'provider-failing', problem ?? 'other', this.deps.now());
    this.setPhase('resting');
    // The day's time ran out while the model was failing: the fixed line needs no model.
    if (this.over) this.sayGoodnight();
  }

  private supersede(): void {
    this.run += 1;
    this.call?.abort();
    this.call = null;
    this.calling = null;
    this.queue = [];
    this.paused = false;
    this.notice = null;
    this.markLeft = null;
    this.lineQueued = false;
    this.nightLine = false;
    this.clear('step');
  }

  /* ------------------------------------------------------------------- timing */

  private isTyping(): boolean {
    return this.typing.hasText && this.deps.now() - this.typing.at < TYPING_SPAN;
  }

  private canShow(): boolean {
    return this.owner !== null && this.visible && !this.boardOpen && !this.shopOpen && !this.isTyping();
  }

  private armIdle(): void {
    this.clear('idle');
    if (this.phase !== 'waiting' || this.idleScenes >= MAX_IDLE_SCENES) return;
    this.handles.set(
      'idle',
      this.deps.timers.set(() => {
        // No idle scenes for a window in the background or a device that is gone. That also caps the cost.
        if (this.phase !== 'waiting' || !this.canShow()) return;
        this.idleScenes += 1;
        void this.direct({ type: 'idle', count: this.idleScenes });
      }, IDLE_AFTER),
    );
  }

  private armReaction(): void {
    this.clear('reaction');
    if (this.pendingReaction === null || this.phase !== 'waiting') return;
    this.handles.set(
      'reaction',
      this.deps.timers.set(() => {
        const reaction = this.pendingReaction;
        this.pendingReaction = null;
        if (reaction === null || this.phase !== 'waiting' || !this.canShow()) return;
        void this.direct({ type: 'reaction', ...reaction });
      }, REACTION_WAIT),
    );
  }

  /** Every sign of life of the child pushes the end of the session ten minutes ahead. */
  private touch(): void {
    this.lastSeenAt = this.deps.now();
    this.clear('silence');
    this.handles.set(
      'silence',
      this.deps.timers.set(() => this.end('silence'), SILENCE_END),
    );
  }

  private clear(name: TimerName): void {
    const handle = this.handles.get(name);
    if (handle !== undefined) this.deps.timers.clear(handle);
    this.handles.delete(name);
  }

  private setPhase(phase: RoomPhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.emit({ type: 'phase', phase });
  }

  private emit(event: RoomEvent): void {
    this.owner?.send(event);
  }

  private emitStage(): void {
    const { place, cast, board } = stageView(this.deps.content, this.stage, this.child.language, this.signpost);
    this.emit({ type: 'stage', place, cast, board });
  }
}

export type HubDeps = {
  db: Db;
  llm: LlmService;
  content: Content;
  timers: Timers;
  now: () => number;
  random?: () => number;
  /** A serious note was stored (section 11.4). */
  onSerious?: () => void;
  onError?: (error: unknown) => void;
};

/** All rooms that are open right now. Rooms live in memory; what they showed is in the database. */
export class RoomHub {
  private readonly deps: HubDeps;
  private readonly open = new Map<string, Room>();
  /** Writes the digest of every session that ends. */
  readonly digester: Digester;

  constructor(deps: HubDeps) {
    this.deps = deps;
    this.digester = new Digester({
      db: deps.db,
      llm: deps.llm,
      content: deps.content,
      now: deps.now,
      onError: deps.onError,
    });
  }

  /** The helpline the child view shows after a serious worry: the one of the country the parents set. */
  helpline(): Helpline | null {
    const country = rooms.helplineCountry(this.deps.db);
    const entry = country === null ? undefined : this.deps.content.helplines.get(country);
    return entry ? { name: entry.name, number: entry.number } : null;
  }

  /** What a child's room looks like while nobody is in it. Looking does not start a session. */
  snapshotOf(child: Child): RoomSnapshot {
    const open = this.open.get(child.id);
    if (open) return open.snapshot();
    const { db, content } = this.deps;
    return {
      child,
      language: child.language,
      ...stageView(content, loadStage(db, content, child.id), child.language, rooms.hasVisited(db, child.id)),
      history: rooms.history(db, child.id, SNAPSHOT_LENGTH),
      phase: 'waiting',
      helpline: null,
      stars: starsLeft(db, child.id),
      shop: shopView(db, content, child.id, child.language),
      readAloud: rooms.readAloud(db),
      asleep: this.asleep(child.id),
    };
  }

  /**
   * No room is open, and today's time of the child is used up (section 4.6) or the budget of the
   * period is (section 11.3): the characters sleep. Nobody enters such a room, so it starts no
   * session and asks no model. The budget comes first, because it does not end tomorrow.
   */
  asleep(childId: string): SleepReason | null {
    if (this.open.has(childId)) return null;
    if (this.budgetReached()) return 'budget';
    const left = rooms.timeLeftToday(this.deps.db, childId, this.deps.now());
    return left !== null && left <= 0 ? 'day' : null;
  }

  private budgetReached(): boolean {
    return stopped(this.deps.db, this.deps.content.prices, this.deps.now(), this.deps.llm.current());
  }

  /** Tells an open room that the parents changed the daily limit or gave more time for today. */
  dayChanged(childId: string): void {
    this.open.get(childId)?.limitsChanged();
  }

  /** Tells every open room that the parents changed the budget, the period or a price. */
  budgetChanged(): void {
    for (const room of [...this.open.values()]) room.limitsChanged();
  }

  /** Tells an open room that the parents changed whom the child may use. */
  restage(childId: string): void {
    this.open.get(childId)?.restage();
  }

  enter(child: Child): Room {
    const existing = this.open.get(child.id);
    if (existing) return existing;
    const room = new Room(child, {
      db: this.deps.db,
      llm: this.deps.llm,
      content: this.deps.content,
      timers: this.deps.timers,
      now: this.deps.now,
      random: this.deps.random ?? Math.random,
      onError: this.deps.onError,
      remember: (childId) => this.digester.run(childId),
      helpline: () => this.helpline(),
      budgetReached: () => this.budgetReached(),
      onSerious: this.deps.onSerious,
      onEnd: (childId, reason) => {
        if (this.open.get(childId) === room) this.open.delete(childId);
        // A server that is stopping writes no digest any more. The next start catches up.
        if (reason !== 'restart') this.digester.run(childId);
      },
    });
    this.open.set(child.id, room);
    return room;
  }

  find(childId: string): Room | null {
    return this.open.get(childId) ?? null;
  }

  /** Ends a room from the outside, for example because the profile was changed or removed. */
  close(childId: string): void {
    this.open.get(childId)?.end('left');
  }

  shutdown(): void {
    for (const room of [...this.open.values()]) room.end('restart');
  }
}
