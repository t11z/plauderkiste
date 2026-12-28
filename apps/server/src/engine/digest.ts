import type { Content } from '../content.ts';
import type { Db } from '../db.ts';
import type { LlmService } from '../llm/service.ts';
import * as memories from '../memory-store.ts';
import * as quests from '../quest-store.ts';
import * as rooms from '../room-store.ts';
import * as store from '../store.ts';
import { buildDigestPrompt, cleanDigest, digestSchema, type FollowUp, type SessionDigest } from './memory.ts';
import { loadStage } from './stage.ts';

/**
 * Runs the digest at the end of a session (specification section 7.2): one model call that turns
 * what was said into an episode, facts, open threads, notes and the topics for the parents. It runs
 * beside the rooms and never holds one up, except that a child who comes straight back waits for
 * its own digest, so that the greeting already knows about the visit before.
 */

export type DigesterDeps = {
  db: Db;
  llm: LlmService;
  content: Content;
  now: () => number;
  /** Receives unexpected errors. Never conversation content. */
  onError?: (error: unknown) => void;
  /**
   * Receives every digest the model was asked for, with what it returned and what was kept. This
   * is conversation content: the server leaves it unset, and only the measurement script reads it.
   */
  onDigest?: (outcome: DigestOutcome) => void;
};

/**
 * The digest thinks about what is delicate before it writes, and a long visit leaves more to think
 * about. At the limit of a scene (2000) one of five German digests of a short visit was cut off, and
 * half a digest is none: the next visit began without the memory of the last one.
 */
export const DIGEST_MAX_OUTPUT_TOKENS = 6_000;
/** Time to write that much with a slow model. Nobody waits for it: a child that comes back is greeted earlier. */
export const DIGEST_TIMEOUT = 120_000;

export type DigestOutcome = {
  sessionId: string;
  ms: number;
  /** What the provider charged for, thinking included. */
  outputTokens: number;
  /** The answer ran into the output limit. */
  cutOff: boolean;
  /** What the model returned, if it was a digest at all. */
  raw: SessionDigest | null;
  /** What passed the checks, and whether it was stored. */
  kept: memories.CleanDigest | null;
  stored: boolean;
};

export class Digester {
  private readonly deps: DigesterDeps;
  /** One chain of work per child, so that sessions are summarised in order and never twice at once. */
  private readonly running = new Map<string, Promise<void>>();

  constructor(deps: DigesterDeps) {
    this.deps = deps;
  }

  /**
   * Summarises every ended session of the child that has no digest yet. Returns the work when
   * there is some, so that a caller can wait for it, and null when there is nothing to do.
   */
  run(childId: string): Promise<void> | null {
    const before = this.running.get(childId);
    if (!before && memories.sessionsToDigest(this.deps.db, childId).length === 0) return null;
    const work = (before ?? Promise.resolve())
      .then(() => this.digestAll(childId))
      .catch((error: unknown) => this.deps.onError?.(error))
      .finally(() => {
        if (this.running.get(childId) === work) this.running.delete(childId);
      });
    this.running.set(childId, work);
    return work;
  }

  /** After a start: sessions that ended without a digest, for example because the server was stopped. */
  catchUp(): Promise<void> {
    const work = memories.childrenToDigest(this.deps.db).map((childId) => this.run(childId));
    return Promise.all(work).then(() => undefined);
  }

  /** Resolves once nothing is being summarised any more. For shutdown and tests. */
  async idle(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running.values());
  }

  private async digestAll(childId: string): Promise<void> {
    for (const session of memories.sessionsToDigest(this.deps.db, childId)) {
      try {
        await this.digest(session);
      } catch (error) {
        // An error counts as an attempt, or the same session would be tried at every visit for ever.
        memories.failDigest(this.deps.db, session.id, this.deps.now());
        this.deps.onError?.(error);
      }
    }
    // Where parents keep no wording beyond a visit, it goes now that the digest has read it (section 16.2).
    rooms.purgeVerbatim(this.deps.db, this.deps.now());
  }

  private async digest(session: memories.EndedSession): Promise<void> {
    const { db, llm, content, now } = this.deps;
    const child = store.findChild(db, session.childId);
    if (!child) return;
    const messages = memories.sessionMessages(db, session.id);
    // A visit in which the child wrote nothing leaves nothing to remember, and costs no call.
    if (!messages.some((message) => message.author === 'child')) {
      memories.skipDigest(db, session.id, now());
      return;
    }
    // A session that a restart cut off did not note where it was. Then the room as it stands now is the best guess.
    const stage = loadStage(db, content, child.id);
    const backdrop = (session.backdrop && content.backdrops.get(session.backdrop)) || stage.backdrop;
    const named = (session.cast ?? []).flatMap((id) => content.personas.get(id) ?? []);
    // A note about a character the parents excluded since must not be written.
    const cast = (named.length > 0 ? named : stage.cast).filter((persona) => !stage.excluded.includes(persona.id));
    if (cast.length === 0) {
      memories.skipDigest(db, session.id, now());
      return;
    }
    const memory = memories.loadMemory(db, child.id, now());
    const castIds = cast.map((persona) => persona.id);
    // A letter that waits for its answer and a story that is to go on need the memory to carry them over.
    const followUps = quests.followUps(db, session.id).flatMap((run): FollowUp[] => {
      const kind = content.quests.get(run.quest)?.days;
      if (kind === 'bottle' && run.params.traveller) return [{ kind: 'letter', to: run.params.traveller }];
      return kind === 'chapters' ? [{ kind: 'story', chapter: run.params.chapter ?? 1 }] : [];
    });
    const { system, prompt, labels, hint } = buildDigestPrompt({
      child,
      cast,
      backdrop,
      memory,
      messages,
      personas: content.personas,
      followUps,
    });
    const schema = digestSchema(castIds);
    const result = await llm.generate('summary', child.id, {
      system,
      prompt,
      schema,
      hint,
      timeoutMs: DIGEST_TIMEOUT,
      maxOutputTokens: DIGEST_MAX_OUTPUT_TOKENS,
    });
    const call = {
      sessionId: session.id,
      ms: result.ms,
      outputTokens: result.usage.outputTokens,
      cutOff: !result.ok && result.cutOff === true,
    };
    // The answer is checked here once more: whatever a provider lets through, nothing unparsed is stored.
    const parsed = result.ok ? schema.safeParse(result.object) : null;
    if (!parsed?.success) {
      memories.failDigest(db, session.id, now());
      this.deps.onDigest?.({ ...call, raw: null, kept: null, stored: false });
      return;
    }
    const kept = cleanDigest(parsed.data, {
      labels,
      known: memory.facts.map((fact) => fact.text),
      castIds,
      concernsHome: memories.concernsHome(db, session.id),
    });
    const stored = memories.applyDigest(
      db,
      { id: session.id, childId: child.id, at: session.endedAt, backdrop: backdrop.id },
      kept,
      now(),
    );
    this.deps.onDigest?.({ ...call, raw: parsed.data, kept, stored });
  }
}
