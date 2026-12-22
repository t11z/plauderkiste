import {
  type BabbleNote,
  babble,
  type Character,
  type Emoji,
  type Emote,
  type ReadingLevel,
  type Timbre,
  type Vowel,
} from '@plauderkiste/shared';

/**
 * Everything the room sounds like (specification section 15.4). Interface sounds and babble
 * voices are made here from code. The voice emotes are the only audio files: six per character,
 * for the characters that have a recorded voice. Nothing is loaded from elsewhere.
 */

/** What happened in the room that can be heard. The room says what happened, this module decides what it sounds like. */
export type Cue =
  /** A character's bubble starts to fill. first: its first line since the child came in. */
  | { kind: 'line'; character: Character; text: string; level: ReadingLevel; revealMs: number; first: boolean }
  /** The child's message is in the room. */
  | { kind: 'sent' }
  /** Somebody marked a line. moved is the character it does something to, if there is one. */
  | { kind: 'reaction'; emoji: Emoji; moved: Character | null }
  /** The director works, or has stopped working. */
  | { kind: 'thinking'; cast: readonly Character[] }
  | { kind: 'answered' }
  /** A quest was completed. */
  | { kind: 'stars'; earned: number; cast: readonly Character[] }
  /** The child got itself something in the star shop. */
  | { kind: 'bought' }
  /** Nobody is in the room any more, or everybody sleeps. */
  | { kind: 'hush' };

const FILES = import.meta.glob<string>('./audio/*/*.mp3', { query: '?url', import: 'default', eager: true });

/** The audio files by character and emote: "./audio/bolle/greet.mp3" is Bolle's greeting. */
const EMOTE_FILES = new Map<string, string>();
for (const [path, url] of Object.entries(FILES)) {
  const [, character, emote] = /\/([a-z0-9-]+)\/([a-z]+)\.mp3$/.exec(path) ?? [];
  if (character && emote) EMOTE_FILES.set(`${character}/${emote}`, url);
}

export const hasEmote = (character: string, emote: Emote): boolean => EMOTE_FILES.has(`${character}/${emote}`);

/** How loud things are, as the peak of full scale. The voices of the emotes are the loudest thing in the room. */
const LEVEL = { emote: 0.85, babble: 0.13, beep: 0.045, ui: 0.13 } as const;

/** The emote a reaction draws from the character it moves. A thumb or a heart draws none. */
const EMOTE_OF: Partial<Record<Emoji, Emote>> = { '😂': 'laugh', '😮': 'wonder', '😢': 'comfort' };

/** A character hums to itself only when the answer takes this long, and then not again for a while. */
const THINK_AFTER = 2600;
const THINK_PAUSE = 40_000;

const STORE_KEY = 'plauderkiste.sound';

/** Whether this device plays the sounds of the room. On, unless the child switched them off here. */
export function soundWanted(): boolean {
  try {
    return window.localStorage.getItem(STORE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/* ------------------------------------------------------------------ timbres */

/**
 * The source of each babble voice, as the weights of its harmonics: how much breath, edge and
 * body the voice has. The robot's row is fixed by Appendix B.
 */
const HARMONICS: Record<Timbre, readonly number[]> = {
  warm: [1, 0.5, 0.3, 0.18, 0.11, 0.07, 0.045, 0.03, 0.02, 0.014],
  bright: [1, 0.7, 0.55, 0.42, 0.33, 0.26, 0.2, 0.16, 0.12, 0.09, 0.07, 0.05],
  gruff: [1, 0.85, 0.6, 0.5, 0.36, 0.3, 0.22, 0.18, 0.13, 0.1, 0.08, 0.06, 0.05, 0.04],
  soft: [1, 0.3, 0.12, 0.05, 0.02],
  reedy: [1, 0.2, 0.62, 0.14, 0.4, 0.09, 0.26, 0.06, 0.16, 0.04, 0.1],
  round: [1, 0.62, 0.2, 0.16, 0.06, 0.04, 0.02],
  beep: [1, 0, 0.28, 0, 0.12, 0, 0.05],
};

/**
 * What evens the voices out: a timbre with few harmonics carries more of its level through the
 * vowel filters than one with many, and would be louder than the others without this.
 */
const TRIM: Record<Timbre, number> = { warm: 1, bright: 1, gruff: 1.15, soft: 0.6, reedy: 1, round: 0.9, beep: 1 };

/** The two resonances that make a vowel, in hertz, for a voice of middle size. */
const FORMANTS: Record<Vowel, readonly [number, number]> = {
  a: [800, 1250],
  e: [520, 1900],
  i: [320, 2350],
  o: [460, 880],
  u: [340, 760],
};

const waves = new WeakMap<BaseAudioContext, Map<Timbre, PeriodicWave>>();

function waveOf(ctx: BaseAudioContext, timbre: Timbre): PeriodicWave {
  let known = waves.get(ctx);
  if (!known) {
    known = new Map();
    waves.set(ctx, known);
  }
  let wave = known.get(timbre);
  if (!wave) {
    const weights = HARMONICS[timbre];
    const real = new Float32Array(weights.length + 1);
    const imag = new Float32Array(weights.length + 1);
    weights.forEach((weight, index) => {
      imag[index + 1] = weight;
    });
    // Normalised: the wave peaks at 1, so the gain after it is the peak level.
    wave = ctx.createPeriodicWave(real, imag);
    known.set(timbre, wave);
  }
  return wave;
}

/** A raised cosine from one level to another: the robot's beep fades in and out with it (Appendix B). */
function fade(from: number, to: number) {
  const curve = new Float32Array(32);
  for (let index = 0; index < curve.length; index += 1) {
    const x = 0.5 - 0.5 * Math.cos((Math.PI * index) / (curve.length - 1));
    curve[index] = from + (to - from) * x;
  }
  return curve;
}

const BEEP_FADE = { in: 0.006, out: 0.035 } as const;

/**
 * Schedules a babble voice: one oscillator for the whole line, whose pitch, vowel and loudness
 * move from syllable to syllable. Returns what has to be stopped to silence it.
 */
export function scheduleBabble(
  ctx: BaseAudioContext,
  out: AudioNode,
  notes: readonly BabbleNote[],
  voice: Character['voice'],
  startAt: number,
): AudioScheduledSourceNode | null {
  const first = notes[0];
  const last = notes.at(-1);
  if (!first || !last) return null;

  const source = ctx.createOscillator();
  source.setPeriodicWave(waveOf(ctx, voice.timbre));
  source.frequency.setValueAtTime(first.hz, startAt);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, startAt);

  if (voice.timbre === 'beep') {
    source.connect(amp).connect(out);
    for (const note of notes) {
      const at = startAt + note.at / 1000;
      const length = Math.max(note.ms / 1000, BEEP_FADE.in + BEEP_FADE.out + 0.004);
      source.frequency.setValueAtTime(note.hz, at);
      if (note.to !== note.hz) source.frequency.exponentialRampToValueAtTime(note.to, at + length);
      amp.gain.setValueCurveAtTime(fade(0, LEVEL.beep * note.level), at, BEEP_FADE.in);
      amp.gain.setValueCurveAtTime(fade(LEVEL.beep * note.level, 0), at + length - BEEP_FADE.out, BEEP_FADE.out);
    }
  } else {
    // A small character has a small mouth: its vowels sit higher.
    const size = Math.min(1.45, Math.max(0.82, (voice.pitch / 220) ** 0.3));
    const low = ctx.createBiquadFilter();
    const high = ctx.createBiquadFilter();
    low.type = 'bandpass';
    high.type = 'bandpass';
    low.Q.value = 4.5;
    high.Q.value = 7;
    const [f1, f2] = FORMANTS[first.vowel];
    low.frequency.setValueAtTime(f1 * size, startAt);
    high.frequency.setValueAtTime(f2 * size, startAt);
    const highShare = ctx.createGain();
    highShare.gain.value = 0.55;
    const body = ctx.createGain();
    body.gain.value = 0.22;
    source.connect(low).connect(amp);
    source.connect(high).connect(highShare).connect(amp);
    source.connect(body).connect(amp);
    amp.connect(out);

    for (const note of notes) {
      const at = startAt + note.at / 1000;
      const length = note.ms / 1000;
      const attack = Math.min(0.018, length * 0.3);
      const release = Math.min(0.05, length * 0.45);
      const peak = LEVEL.babble * TRIM[voice.timbre] * note.level;
      const [a, b] = FORMANTS[note.vowel];
      source.frequency.setValueAtTime(note.hz, at);
      if (note.to !== note.hz) source.frequency.exponentialRampToValueAtTime(note.to, at + length);
      low.frequency.setTargetAtTime(a * size, at, 0.012);
      high.frequency.setTargetAtTime(b * size, at, 0.012);
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(peak, at + attack);
      amp.gain.setValueAtTime(peak, at + length - release);
      amp.gain.linearRampToValueAtTime(0, at + length);
    }
  }

  source.start(startAt);
  source.stop(startAt + (last.at + last.ms) / 1000 + 0.06);
  return source;
}

/* ------------------------------------------------------------------ interface sounds */

type Tone = {
  type?: OscillatorType;
  /** Pitch at the start and at the end, in hertz. */
  from: number;
  to?: number;
  /** Seconds after the start of the sound. */
  at?: number;
  seconds: number;
  level?: number;
};

/** One short tone that starts at once and dies away. */
function tone(ctx: BaseAudioContext, out: AudioNode, startAt: number, { type, from, to, at, seconds, level }: Tone) {
  const start = startAt + (at ?? 0);
  const source = ctx.createOscillator();
  source.type = type ?? 'sine';
  source.frequency.setValueAtTime(from, start);
  if (to && to !== from) source.frequency.exponentialRampToValueAtTime(to, start + seconds);
  const amp = ctx.createGain();
  const peak = (level ?? 1) * LEVEL.ui;
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(peak, start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  source.connect(amp).connect(out);
  source.start(start);
  source.stop(start + seconds + 0.02);
}

/** A small bell: a tone with two partials above it that ring out. */
function bell(ctx: BaseAudioContext, out: AudioNode, startAt: number, hz: number, at: number, level = 1) {
  tone(ctx, out, startAt, { from: hz, at, seconds: 0.7, level });
  tone(ctx, out, startAt, { from: hz * 2, at, seconds: 0.45, level: level * 0.32 });
  tone(ctx, out, startAt, { from: hz * 3.01, at, seconds: 0.25, level: level * 0.14 });
}

const NOTE = { c5: 523.25, e5: 659.25, g5: 783.99, c6: 1046.5, e6: 1318.5, g6: 1568, a6: 1760 } as const;
/** When the stars of a completed quest pop up, one after the other, in seconds after the fanfare starts. */
const STAR_POPS = [0.42, 0.62, 0.82] as const;

export type Jingle = 'send' | 'bubble' | 'reaction' | 'stars' | 'bought';

/** The interface sounds. count is the number of stars for "stars". */
export function scheduleJingle(
  ctx: BaseAudioContext,
  out: AudioNode,
  jingle: Jingle,
  startAt: number,
  count = 1,
): void {
  switch (jingle) {
    case 'send':
      tone(ctx, out, startAt, { from: 420, to: 880, seconds: 0.13 });
      break;
    case 'bubble':
      tone(ctx, out, startAt, { from: 640, to: 360, seconds: 0.08, level: 0.6 });
      break;
    case 'reaction':
      tone(ctx, out, startAt, { type: 'triangle', from: 880, seconds: 0.07 });
      tone(ctx, out, startAt, { type: 'triangle', from: 1320, at: 0.07, seconds: 0.1 });
      break;
    case 'stars': {
      tone(ctx, out, startAt, { type: 'triangle', from: NOTE.c5, seconds: 0.14 });
      tone(ctx, out, startAt, { type: 'triangle', from: NOTE.e5, at: 0.11, seconds: 0.14 });
      tone(ctx, out, startAt, { type: 'triangle', from: NOTE.g5, at: 0.22, seconds: 0.22 });
      const bells = [NOTE.c6, NOTE.e6, NOTE.g6];
      for (let star = 0; star < Math.min(Math.max(count, 1), 3); star += 1) {
        bell(ctx, out, startAt, bells[star] ?? NOTE.c6, STAR_POPS[star] ?? 0.42);
      }
      break;
    }
    case 'bought':
      bell(ctx, out, startAt, NOTE.e6, 0, 0.9);
      bell(ctx, out, startAt, NOTE.a6, 0.12, 0.9);
      break;
  }
}

/* ------------------------------------------------------------------ the room's sound */

export class RoomSound {
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private on = soundWanted();
  private voice: AudioScheduledSourceNode | null = null;
  private emoteSource: AudioBufferSourceNode | null = null;
  private emoteUntil = 0;
  private thinkTimer = 0;
  private thoughtAt = 0;
  private timers = new Set<number>();
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private closed = false;

  get enabled(): boolean {
    return this.on;
  }

  /** The child switches the sound of this device on or off. The choice stays on the device. */
  setEnabled(on: boolean): void {
    this.on = on;
    try {
      if (on) window.localStorage.removeItem(STORE_KEY);
      else window.localStorage.setItem(STORE_KEY, 'off');
    } catch {
      // Without storage the choice holds until the page is left.
    }
    if (on) this.unlock();
    else this.hush();
  }

  /**
   * A browser plays nothing before the person has touched the page. This is called on the first
   * key or tap in the room, and again whenever the browser has put the sound to sleep.
   */
  unlock(): void {
    if (this.closed || !this.on) return;
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      // Several things can sound at once. The limiter keeps their sum from clipping.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 6;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      limiter.connect(ctx.destination);
      this.ctx = ctx;
      this.out = limiter;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  /** The audio context, if something can be heard right now. */
  private live(): { ctx: AudioContext; out: AudioNode } | null {
    if (!this.on || this.closed || !this.ctx || !this.out || this.ctx.state !== 'running') return null;
    // While the browser reads a bubble aloud, the room keeps quiet around it.
    if ('speechSynthesis' in window && window.speechSynthesis.speaking) return null;
    return { ctx: this.ctx, out: this.out };
  }

  cue(cue: Cue): void {
    switch (cue.kind) {
      case 'line': {
        this.settle();
        this.play('bubble');
        // The greeting is said with the character's own voice where it has one.
        if (cue.first && this.emote(cue.character, 'greet')) return;
        this.babble(cue.character, cue.text, cue.level, cue.revealMs);
        return;
      }
      case 'sent':
        this.play('send');
        return;
      case 'reaction': {
        this.play('reaction');
        const emote = EMOTE_OF[cue.emoji];
        const moved = cue.moved;
        if (emote && moved) this.later(() => void this.emote(moved, emote), 180);
        return;
      }
      case 'thinking': {
        this.settle();
        const now = Date.now();
        if (now - this.thoughtAt < THINK_PAUSE) return;
        const thinkers = cue.cast.filter((character) => hasEmote(character.id, 'think'));
        const thinker = thinkers[Math.floor(Math.random() * thinkers.length)];
        if (!thinker) return;
        this.thinkTimer = window.setTimeout(() => {
          this.thinkTimer = 0;
          if (this.emote(thinker, 'think')) this.thoughtAt = Date.now();
        }, THINK_AFTER);
        return;
      }
      case 'answered':
        this.settle();
        return;
      case 'stars': {
        this.play('stars', cue.earned);
        const glad = cue.cast.filter((character) => hasEmote(character.id, 'cheer'));
        const one = glad[Math.floor(Math.random() * glad.length)];
        if (one) this.later(() => void this.emote(one, 'cheer'), 1100);
        return;
      }
      case 'bought':
        this.play('bought');
        return;
      case 'hush':
        this.hush();
        return;
    }
  }

  /** An interface sound. */
  play(jingle: Jingle, count = 1): void {
    const live = this.live();
    if (live) scheduleJingle(live.ctx, live.out, jingle, live.ctx.currentTime + 0.01, count);
  }

  private babble(character: Character, text: string, level: ReadingLevel, revealMs: number): void {
    this.silenceVoice();
    const live = this.live();
    if (!live) return;
    const notes = babble(text, character.voice, level, revealMs);
    this.voice = scheduleBabble(live.ctx, live.out, notes, character.voice, live.ctx.currentTime + 0.05);
  }

  /**
   * Plays one of the six recorded sounds of a character. True if the character has that sound and
   * it may be heard now: one voice at a time, and a new one does not cut into another.
   */
  private emote(character: Character, emote: Emote): boolean {
    const url = EMOTE_FILES.get(`${character.id}/${emote}`);
    const live = this.live();
    if (!url || !live) return false;
    if (live.ctx.currentTime < this.emoteUntil) return false;
    // Claimed before the file is there, so that two requests in a row do not both get through.
    this.emoteUntil = live.ctx.currentTime + 1.5;
    this.silenceVoice();
    void this.buffer(live.ctx, url).then((buffer) => {
      const now = this.live();
      if (!buffer || !now) return;
      const source = now.ctx.createBufferSource();
      source.buffer = buffer;
      const amp = now.ctx.createGain();
      amp.gain.value = LEVEL.emote;
      source.connect(amp).connect(now.out);
      source.start();
      this.emoteSource = source;
      this.emoteUntil = now.ctx.currentTime + buffer.duration;
      source.onended = () => {
        if (this.emoteSource === source) this.emoteSource = null;
      };
    });
    return true;
  }

  private buffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    let loading = this.buffers.get(url);
    if (!loading) {
      loading = fetch(url)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('no audio'))))
        .then((bytes) => ctx.decodeAudioData(bytes))
        .catch(() => null);
      this.buffers.set(url, loading);
    }
    return loading;
  }

  private later(task: () => void, ms: number): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      task();
    }, ms);
    this.timers.add(timer);
  }

  /** The answer is there, or nobody waits for one: no character starts humming to itself now. */
  private settle(): void {
    window.clearTimeout(this.thinkTimer);
    this.thinkTimer = 0;
  }

  private silenceVoice(): void {
    try {
      this.voice?.stop();
    } catch {
      // It had ended by itself.
    }
    this.voice = null;
  }

  /** Everything is quiet at once. */
  hush(): void {
    this.settle();
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    this.silenceVoice();
    try {
      this.emoteSource?.stop();
    } catch {
      // It had ended by itself.
    }
    this.emoteSource = null;
    this.emoteUntil = 0;
  }

  /** The room is left: the sound goes with it. */
  close(): void {
    this.hush();
    this.closed = true;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.out = null;
  }
}
