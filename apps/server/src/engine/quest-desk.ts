import type { Child, Scene } from '@plauderkiste/shared';
import { type Content, offerBubbles, type Persona, personaName, type Quest } from '../content.ts';
import type { Db } from '../db.ts';
import * as memories from '../memory-store.ts';
import * as store from '../quest-store.ts';
import {
  countChars,
  drawQuest,
  FOLLOW_UP_WITHIN,
  hostFor,
  judgeMessage,
  judgeScene,
  MAX_CHAPTERS,
  MAX_OFFERS,
  MAX_REFUSALS,
  missed,
  OFFER_TRIES,
  OWN_LEVEL_OVER,
  offered,
  ownLevel,
  prepare,
  QUEST_FIRST_AFTER,
  QUEST_GAP,
  type QuestCue,
  type QuestRun,
  runTexts,
  starsForAmount,
  targetAccuracy,
  type Verdict,
} from './quests.ts';
import { longestLine } from './rules.ts';
import type { SceneEvent } from './types.ts';
import { recordTarget, weaknesses } from './typing.ts';

/**
 * The quests of one room while a session runs (specification section 8.1): when one is drawn,
 * where its run stands, what the director is told about it and what the room adds itself. The room
 * asks before every scene and reports after every scene; everything that is decided is decided here
 * and in the rules of quests.ts, never by the model.
 *
 * A child that starts typing holds the rest of a scene back, and sending drops it (section 5.4). So
 * an offer, the words to type, a question and the answer to a letter count only once the child has
 * seen them. The room reports that with lineShown(), and with shown() for the letter, which is the
 * only one of them that the model writes.
 */

export type QuestDeskDeps = {
  db: Db;
  content: Content;
  now: () => number;
  random: () => number;
  /** A quest was completed. The room shows the stars once the scene that celebrates it is through. */
  onStars: (earned: number) => void;
};

export class QuestDesk {
  private readonly child: Child;
  private readonly deps: QuestDeskDeps;
  private sessionId: string | null = null;
  private startedAt = 0;
  /** The run that is open: drawn, offered or active. At most one at a time. */
  private run: QuestRun | null = null;
  /** How many messages the child still writes before the next quest may be drawn. */
  private untilNext = QUEST_FIRST_AFTER;
  /** What the child typed since the last scene that answered it, counted as for stars. */
  private typed = 0;
  /** What the code found in the newest message, with the run as it stood then, until a scene has dealt with it. */
  private judged: { run: QuestRun; quest: Quest; verdict: Verdict } | null = null;
  /** The day's time is nearly used up: no quest is drawn or offered any more (section 4.6). */
  private winding = false;
  /**
   * A line the room adds after the next scene: the words to type, or the next question. It is owed
   * until the child has seen it. gate: the child cannot answer before it has seen this line, so its
   * messages are not measured against it until then.
   */
  private owed: { speaker: string; text: string; gate: boolean } | null = null;
  /** The letter in a bottle whose answer the scene that is being written gives. */
  private answering: QuestRun | null = null;
  /** The answer the scene that was just written gives to a letter. It counts once the child has seen it. */
  private answered: QuestRun | null = null;
  /** The offer of the drawn quest, in the words of the catalogue, while a scene is written that may leave room for it. */
  private invitation: string | null = null;
  /** The director found room for the offer: the room makes it right after the scene. */
  private inviting = false;

  constructor(child: Child, deps: QuestDeskDeps) {
    this.child = child;
    this.deps = deps;
  }

  stars(): number {
    return store.totalStars(this.deps.db, this.child.id);
  }

  /** A session begins. A run that an earlier one left open, because the server was stopped, is over. */
  start(sessionId: string, startedAt: number): void {
    this.sessionId = sessionId;
    this.startedAt = startedAt;
    store.dropOpenRuns(this.deps.db, this.child.id, startedAt);
    this.run = null;
    this.untilNext = QUEST_FIRST_AFTER;
  }

  /** The session ends. An unfinished quest ends with it, without resting: it can be drawn again. */
  /**
   * The characters begin to say goodbye, or the parents gave more time and they stop again. A quest
   * that is under way goes on; none begins.
   */
  windDown(on: boolean): void {
    this.winding = on;
  }

  end(): void {
    store.dropOpenRuns(this.deps.db, this.child.id, this.deps.now());
    this.run = null;
    this.judged = null;
    this.forget();
  }

  /** The child sent a message. Where the code can judge it, it does so at once. */
  wrote(text: string): void {
    this.untilNext = Math.max(0, this.untilNext - 1);
    this.typed += countChars(text);
    const run = this.run;
    const quest = run ? this.deps.content.quests.get(run.quest) : undefined;
    if (!run || !quest || run.state !== 'active' || quest.mechanic === 'free') return;
    // The child has not seen the words or the question yet that this message would be measured against.
    if (this.owed?.gate) return;
    const step = judgeMessage(run, quest, text);
    if (step.verdict === null) return;
    // The first try at words whose text is known is the calibrated measure of accuracy (section 9.1).
    if (step.verdict.kind === 'words' && step.verdict.attempt === 1 && step.verdict.result !== 'other') {
      const { chars, errors } = targetAccuracy(run.params.target ?? '', text);
      recordTarget(this.deps.db, this.child.id, chars, errors, this.deps.now());
    }
    this.judged = { run: step.run, quest, verdict: step.verdict };
    if (step.verdict.kind === 'words' && step.verdict.result === 'other') {
      const left = missed(step.run);
      if (left.ended) {
        // The child has moved on. The scene answers what it wrote and knows of no game any more.
        this.close(left.run, left.ended);
        this.judged = null;
      } else this.keep(left.run);
      return;
    }
    // The words once more are a help and no gate: the child knows them. A new question is one.
    this.owed =
      step.roomLine === null ? null : { speaker: run.host, text: step.roomLine, gate: quest.mechanic === 'rounds' };
    if (step.stars !== null) this.complete(step.run, quest, step.stars);
    else this.keep(step.run);
  }

  /**
   * What the director is to know about a quest for the scene that is about to be written. For a
   * scene that answers the child this is also where the next quest is drawn, when one is due.
   */
  cue(event: SceneEvent, cast: readonly Persona[], placeQuests: readonly string[]): QuestCue | null {
    // A new scene is being written: what the one before would have done and did not show is undone.
    this.answered = null;
    this.answering = null;
    this.invitation = null;
    this.inviting = false;
    const name = this.names(cast);
    if (event.type === 'session-start' && event.firstVisit) return null;
    // A scene about something new from the star shop is about that and nothing else.
    if (event.type === 'decorated') return null;
    if (event.type === 'session-start' || event.type === 'arrived') {
      const answer = this.answerCue(cast, name);
      if (answer || event.type === 'session-start') return answer;
    }
    const judges = event.type === 'child-wrote';
    const roomAdds = this.line(event) !== null;
    if (judges && this.judged) {
      const { run, quest, verdict } = this.judged;
      const { direction } = runTexts(quest.texts[this.child.language], run, name);
      const lead = { by: run.host, host: name(run.host), direction };
      return verdict.kind === 'words'
        ? { kind: 'words', ...lead, target: run.params.target ?? '', verdict, roomAdds: false }
        : { kind: 'round', ...lead, open: null, verdict, roomAdds: false };
    }
    const run = this.run ?? (judges ? this.draw(cast, placeQuests) : null);
    if (!run) return null;
    const quest = this.deps.content.quests.get(run.quest);
    if (!quest) return null;
    const { offer, direction } = runTexts(quest.texts[this.child.language], run, name);
    const lead = { by: run.host, host: name(run.host), direction };
    const adds = quest.mechanic === 'exact' ? 'words' : quest.mechanic === 'rounds' ? 'question' : null;
    switch (run.state) {
      case 'drawn':
        // An offer goes with an answer to the child, never with a quiet moment or an arrival,
        // and never with a goodbye.
        if (!judges || this.winding) return null;
        if (run.attempts >= OFFER_TRIES) {
          this.close(run, 'dropped');
          return null;
        }
        this.invitation = offer;
        return { kind: 'offer', ...lead, offer };
      case 'offered':
        return { kind: 'offered', ...lead, offer, adds, judged: judges };
      case 'active':
        if (quest.mechanic === 'exact') {
          return { kind: 'words', ...lead, target: run.params.target ?? '', verdict: null, roomAdds };
        }
        if (quest.mechanic === 'rounds') {
          const open = run.params.rounds?.[run.contributions]?.q ?? null;
          return { kind: 'round', ...lead, open, verdict: null, roomAdds };
        }
        return { kind: 'active', ...lead, done: run.contributions, of: quest.contributions, judged: judges };
      default:
        return null;
    }
  }

  /** A scene the model wrote is about to be shown. Moves the run on by what the director returned. */
  after(event: SceneEvent, scene: Scene): void {
    if (this.answering) {
      this.answered = this.answering;
      this.answering = null;
    }
    if (event.type !== 'child-wrote') return;
    const typed = this.typed;
    this.typed = 0;
    this.judged = null;
    const run = this.run;
    if (scene.assessment.level !== 'none') {
      // Nobody suggests a game right after a worry, and one that has not begun is not held open next to it.
      this.untilNext = Math.max(this.untilNext, QUEST_GAP);
      if (run && run.state !== 'active') {
        this.close(run, 'dropped');
        return;
      }
    }
    if (!run) return;
    const quest = this.deps.content.quests.get(run.quest);
    if (!quest) {
      this.close(run, 'dropped');
      return;
    }
    const turn = judgeScene(run, quest, scene.quest, typed);
    if (turn.ended) {
      this.close(turn.run, turn.ended);
      return;
    }
    if (turn.roomLine !== null) this.owed = { speaker: run.host, text: turn.roomLine, gate: true };
    this.inviting = turn.offering && this.invitation !== null;
    if (turn.completed) this.complete(turn.run, quest, this.amountStars(turn.run, quest));
    else this.keep(turn.run);
  }

  /** Whose last bubble in the scene that was just written answers a letter. null if none does. */
  shows(): string | null {
    return this.answered?.params.traveller ?? null;
  }

  /** The child has seen what shows() stood for. Only now is the letter answered. */
  shown(): void {
    if (this.answered) store.settleDue(this.deps.db, this.answered.id);
    this.answered = null;
  }

  /**
   * What the room says itself after a scene, through the character that leads the quest: the offer,
   * the words to type or the next question, exactly as the catalogue has them. The words are not left
   * to the model because it might change a letter, and the offer because it reported offers that no
   * character had made. An arrival is about the place and carries nothing of this, and neither does
   * a scene about something new from the star shop.
   */
  line(event: SceneEvent): { speaker: string; texts: string[] } | null {
    if (this.inviting && this.run && this.invitation !== null) {
      const offer = this.invitation;
      // A long offer takes two bubbles where one would be more than a beginner can take in.
      const texts = offer.length <= longestLine(this.child.readingLevel) ? [offer] : offerBubbles(offer);
      return { speaker: this.run.host, texts };
    }
    if (this.owed === null) return null;
    if (event.type === 'session-start' || event.type === 'arrived' || event.type === 'decorated') return null;
    return { speaker: this.owed.speaker, texts: [this.owed.text] };
  }

  /** The child has seen what line() returned. Only now is the quest offered. */
  lineShown(): void {
    if (this.inviting && this.run?.state === 'drawn') this.keep(offered(this.run));
    this.inviting = false;
    this.owed = null;
  }

  /** Place or cast changed. A quest whose host, or whose traveller, has left rests like a declined one (section 4.8). */
  castChanged(cast: readonly Persona[]): void {
    const run = this.run;
    if (!run) return;
    const present = new Set(cast.map((persona) => persona.id));
    const traveller = run.params.traveller;
    if (present.has(run.host) && (traveller === undefined || present.has(traveller))) return;
    // A quest that never reached the child cannot have been declined.
    this.close(run, run.state === 'drawn' ? 'dropped' : 'declined');
  }

  /** The parents switched kinds of quests off. One of such a kind that is open ends without resting. */
  typesChanged(): void {
    const run = this.run;
    const quest = run ? this.deps.content.quests.get(run.quest) : undefined;
    if (!run || !quest) return;
    if (store.questTypesOff(this.deps.db, this.child.id).includes(quest.type)) this.close(run, 'dropped');
  }

  /* -------------------------------------------------------------------- inside */

  private names(cast: readonly Persona[]): (id: string) => string {
    const names = new Map(cast.map((persona) => [persona.id, personaName(persona, this.child.language)]));
    return (id) => names.get(id) ?? id;
  }

  private draw(cast: readonly Persona[], placeQuests: readonly string[]): QuestRun | null {
    const { db, content, now, random } = this.deps;
    if (this.winding) return null;
    if (this.sessionId === null || this.untilNext > 0 || content.quests.size === 0) return null;
    const counts = store.sessionCounts(db, this.sessionId);
    if (counts.offered >= MAX_OFFERS || counts.refused >= MAX_REFUSALS) return null;
    const due = store.dueRuns(db, this.child.id, now() - FOLLOW_UP_WITHIN);
    const weak = weaknesses(db, this.child, now());
    const quest = drawQuest(
      content.quests.values(),
      {
        cast,
        typesOff: store.questTypesOff(db, this.child.id),
        placeQuests,
        now: now(),
        sessionAge: now() - this.startedAt,
        facts: memories.loadMemory(db, this.child.id, now()).facts.length,
        last: store.lastRuns(db, this.child.id),
        due: new Set(due.map((run) => run.quest)),
        practice: weak.trains,
      },
      random,
    );
    const host = quest ? hostFor(quest, cast, random) : null;
    if (!quest || host === null) return null;
    const language = this.child.language;
    const text = quest.texts[language];
    const earlier = due.find((run) => run.quest === quest.id);
    const chapter = (earlier?.params.chapter ?? 0) + 1;
    const params = prepare(quest, text, { cast, host, chapter, language, weakLetters: weak.letters }, random);
    if (quest.days === 'bottle' && params.traveller === undefined) return null;
    this.run = store.createRun(db, {
      childId: this.child.id,
      sessionId: this.sessionId,
      quest: quest.id,
      host,
      params,
      now: now(),
    });
    return this.run;
  }

  /** The answer to a letter in a bottle, if one is due and its addressee is in the room. */
  private answerCue(cast: readonly Persona[], name: (id: string) => string): QuestCue | null {
    const { db, content, now } = this.deps;
    const present = new Set(cast.map((persona) => persona.id));
    // A letter is answered at a later visit, never in the one in which it was written.
    const letter = store
      .dueRuns(db, this.child.id, now() - FOLLOW_UP_WITHIN)
      .find((run) => content.quests.get(run.quest)?.days === 'bottle' && run.sessionId !== this.sessionId);
    const traveller = letter?.params.traveller;
    if (!letter || traveller === undefined || !present.has(traveller)) return null;
    this.answering = letter;
    return { kind: 'answer', by: traveller, traveller: name(traveller) };
  }

  /** Stars for a quest the director judged: the amount typed against the child's own usual level. */
  private amountStars(run: QuestRun, quest: Quest): number {
    const { db, content } = this.deps;
    const ratios = store.completedRuns(db, this.child.id, OWN_LEVEL_OVER * 3).flatMap((earlier) => {
      const other = content.quests.get(earlier.quest);
      // Words to type and answers to questions have a length of their own. They say nothing about how much a child writes.
      return other && other.mechanic === 'free' ? [earlier.chars / other.expect] : [];
    });
    return starsForAmount(run.chars, quest.expect, ownLevel(ratios, this.child.readingLevel));
  }

  /** What was still to be said about the run that is over is not said any more. */
  private forget(): void {
    this.owed = null;
    this.invitation = null;
    this.inviting = false;
    this.answered = null;
  }

  private keep(run: QuestRun): void {
    store.saveRun(this.deps.db, run);
    this.run = run;
  }

  private close(run: QuestRun, how: 'declined' | 'ignored' | 'dropped'): void {
    store.saveRun(this.deps.db, { ...run, state: how, endedAt: this.deps.now() });
    this.run = null;
    this.forget();
    this.untilNext = QUEST_GAP;
  }

  private complete(run: QuestRun, quest: Quest, stars: number): void {
    const { db, now } = this.deps;
    // A chapter that was written settles the one before it. The new one is what is to be continued.
    if (quest.days === 'chapters') {
      for (const earlier of store.dueRuns(db, this.child.id, 0)) {
        if (earlier.quest === quest.id) store.settleDue(db, earlier.id);
      }
    }
    const due = quest.days === 'bottle' || (quest.days === 'chapters' && (run.params.chapter ?? 1) < MAX_CHAPTERS);
    store.saveRun(db, { ...run, state: 'completed', stars, due, endedAt: now() });
    this.run = null;
    this.owed = null;
    this.untilNext = QUEST_GAP;
    this.deps.onStars(stars);
  }
}
