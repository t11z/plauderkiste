import {
  type Character,
  type Child,
  type Emoji,
  type PersonaId,
  type RoomEvent,
  type RoomMessage,
  type RoomPhase,
  type RoomSnapshot,
  readingPause,
  revealDuration,
  type Scene,
} from '@plauderkiste/shared';
import { type Content, characterOf, type Persona } from '../content.ts';
import type { Db } from '../db.ts';
import type { LlmService } from '../llm/service.ts';
import type { LlmProblem } from '../llm/types.ts';
import * as rooms from '../room-store.ts';
import { type DirectorResult, direct, isProviderFailure } from './director.ts';
import { parentsNotice } from './notice.ts';
import { HISTORY_LENGTH } from './prompt.ts';
import type { SceneEvent } from './types.ts';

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
  cast: readonly Persona[];
  timers: Timers;
  now: () => number;
  random: () => number;
  onEnd: (childId: string) => void;
  /** Receives unexpected errors. Never conversation content. */
  onError?: (error: unknown) => void;
};

type TimerName = 'idle' | 'reaction' | 'silence' | 'step' | 'typing';

export class Room {
  readonly child: Child;
  private readonly deps: RoomDeps;
  private readonly cast: Character[];
  private phase: RoomPhase = 'waiting';
  private sessionId: string | null = null;
  private ended = false;
  private owner: Subscriber | null = null;
  private visible = true;
  private typing = { hasText: false, at: 0 };
  /** Grows whenever a director call or a scene is superseded. Whatever still carries an older number is dropped. */
  private run = 0;
  private call: AbortController | null = null;
  private queue: Scene['bubbles'] = [];
  private paused = false;
  /** The scene being shown is the introduction of the first visit, written by the model, plus the fixed notice. */
  private introducing = false;
  private idleScenes = 0;
  private failures = 0;
  private restUntil = 0;
  private pendingReaction: { emoji: Emoji; author: PersonaId; text: string } | null = null;
  private lastChildMessageId: string | null = null;
  private readonly handles = new Map<TimerName, unknown>();

  constructor(child: Child, deps: RoomDeps) {
    this.child = child;
    this.deps = deps;
    this.cast = deps.cast.map((persona) => characterOf(persona, child.language));
  }

  /* ------------------------------------------------------------- connections */

  snapshot(): RoomSnapshot {
    return {
      child: this.child,
      language: this.child.language,
      cast: this.cast,
      history: rooms.history(this.deps.db, this.child.id, SNAPSHOT_LENGTH),
      phase: this.phase,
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

  /** A lost connection does not end the session: the page may just be reloading. Silence ends it. */
  detach(subscriber: Subscriber): void {
    if (this.owner === subscriber) this.owner = null;
  }

  isOwner(connection: string): boolean {
    return !this.ended && this.owner?.id === connection;
  }

  /* ------------------------------------------------------- what the child does */

  message(text: string, to: string | null): RoomMessage | null {
    if (this.ended || this.sessionId === null) return null;
    const clean = text
      .replace(/\p{Cc}+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return null;
    const target = this.cast.some((character) => character.id === to) ? to : null;
    const message = rooms.addMessage(this.deps.db, {
      childId: this.child.id,
      sessionId: this.sessionId,
      at: this.deps.now(),
      author: 'child',
      text: clean,
      to: target,
    });
    this.lastChildMessageId = message.id;
    this.emit({ type: 'message', message, revealMs: 0 });
    this.typing = { hasText: false, at: this.deps.now() };
    this.idleScenes = 0;
    this.pendingReaction = null;
    this.clear('reaction');
    this.clear('typing');
    this.touch();
    // Sending has right of way: a running call is aborted and bubbles not yet shown are dropped.
    this.supersede();
    if (this.phase === 'resting' && this.deps.now() < this.restUntil) return message;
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

  /** The child leaves through the door, or the session ends for another reason. */
  end(reason: rooms.EndReason): void {
    if (this.ended) return;
    this.ended = true;
    this.supersede();
    for (const name of [...this.handles.keys()]) this.clear(name);
    if (this.sessionId !== null) rooms.endPlaySession(this.deps.db, this.sessionId, reason, this.deps.now());
    // A restart is not something the room tells the child: the page reconnects by itself.
    if (reason !== 'restart') this.emit({ type: 'closed', reason });
    this.owner?.close();
    this.owner = null;
    this.deps.onEnd(this.child.id);
  }

  /* ------------------------------------------------------------------- scenes */

  private startSession(): void {
    const { db, now } = this.deps;
    this.sessionId = rooms.startPlaySession(db, this.child.id, now());
    const previous = rooms.previousSessionEnd(db, this.child.id, this.sessionId);
    void this.direct({
      type: 'session-start',
      firstVisit: !rooms.isIntroduced(db, this.child.id),
      awayMs: previous === null ? null : now() - previous,
    });
  }

  private async direct(event: SceneEvent): Promise<void> {
    this.supersede();
    const run = this.run;
    this.clear('idle');
    this.setPhase('thinking');
    const controller = new AbortController();
    this.call = controller;
    let result: DirectorResult | null = null;
    try {
      result = await direct(this.deps.llm, {
        cast: this.deps.cast,
        child: this.child,
        now: this.deps.now(),
        history: rooms.history(this.deps.db, this.child.id, HISTORY_LENGTH),
        event,
        turn: rooms.countMessages(this.deps.db, this.child.id),
        signal: controller.signal,
        random: this.deps.random,
      });
    } catch (error) {
      this.deps.onError?.(error);
    }
    if (run !== this.run || this.ended) return;
    this.call = null;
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
    this.play(result.scene, event, result.source === 'model');
  }

  private play(scene: Scene, event: SceneEvent, fromModel: boolean): void {
    this.setPhase('playing');
    if (event.type === 'child-wrote' && this.lastChildMessageId !== null) {
      for (const reaction of scene.reactions) {
        rooms.setReaction(this.deps.db, this.lastChildMessageId, reaction.by, reaction.emoji, this.deps.now());
        this.emit({ type: 'reaction', messageId: this.lastChildMessageId, by: reaction.by, emoji: reaction.emoji });
      }
    }
    this.introducing = fromModel && event.type === 'session-start' && event.firstVisit;
    this.queue = this.introducing
      ? [
          ...scene.bubbles,
          parentsNotice(
            scene.bubbles,
            this.cast.map((character) => character.id),
            this.child.language,
          ),
        ]
      : [...scene.bubbles];
    this.step(this.run);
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
    // The introduction ends with the sentence about the parents. Only once that was shown does it count.
    if (this.introducing && this.queue.length === 0) {
      rooms.markIntroduced(db, this.child.id, now());
      this.introducing = false;
    }
    const pause = this.queue.length > 0 ? readingPause(next.text, this.child.readingLevel) : 0;
    this.handles.set(
      'step',
      timers.set(() => this.step(run), revealMs + pause),
    );
  }

  /** Continues a scene that was waiting for the child to stop typing or to come back. */
  private poke(): void {
    if (this.phase === 'playing' && this.paused) this.step(this.run);
  }

  private settle(): void {
    this.setPhase('waiting');
    this.armIdle();
    this.armReaction();
  }

  private rest(problem: LlmProblem | null): void {
    this.restUntil = this.deps.now() + REST_SPAN;
    rooms.putNotice(this.deps.db, 'provider-failing', problem ?? 'other', this.deps.now());
    this.setPhase('resting');
  }

  private supersede(): void {
    this.run += 1;
    this.call?.abort();
    this.call = null;
    this.queue = [];
    this.paused = false;
    this.introducing = false;
    this.clear('step');
  }

  /* ------------------------------------------------------------------- timing */

  private isTyping(): boolean {
    return this.typing.hasText && this.deps.now() - this.typing.at < TYPING_SPAN;
  }

  private canShow(): boolean {
    return this.owner !== null && this.visible && !this.isTyping();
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
}

export type HubDeps = {
  db: Db;
  llm: LlmService;
  content: Content;
  timers: Timers;
  now: () => number;
  random?: () => number;
  onError?: (error: unknown) => void;
};

/** All rooms that are open right now. Rooms live in memory; what they showed is in the database. */
export class RoomHub {
  private readonly deps: HubDeps;
  private readonly open = new Map<string, Room>();

  constructor(deps: HubDeps) {
    this.deps = deps;
  }

  /** The cast of a child's room. Until parents can choose, every room has the starter cast. */
  castOf(_child: Child): Persona[] {
    const { personas, starterCast } = this.deps.content;
    return starterCast.flatMap((id) => personas.get(id) ?? []);
  }

  enter(child: Child): Room {
    const existing = this.open.get(child.id);
    if (existing) return existing;
    const room = new Room(child, {
      db: this.deps.db,
      llm: this.deps.llm,
      cast: this.castOf(child),
      timers: this.deps.timers,
      now: this.deps.now,
      random: this.deps.random ?? Math.random,
      onError: this.deps.onError,
      onEnd: (childId) => {
        if (this.open.get(childId) === room) this.open.delete(childId);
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
