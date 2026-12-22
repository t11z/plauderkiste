import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  type BabbleNote,
  BEEP_MS,
  BEEP_RATIOS,
  babble,
  type DeviceVoice,
  EMOTES,
  type ParentOverview,
  pickLocalVoice,
  type ReadingLevel,
  type RoomSnapshot,
  readAloudTone,
  revealDuration,
  SYLLABLE_MS,
  syllables,
  TIMBRES,
  type Voice,
  wordStarts,
} from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content.ts';
import * as rooms from '../src/room-store.ts';
import { CONTENT_DIR, type Harness, harness } from './helpers.ts';

const bolle: Voice = { pitch: 138, pace: 0.85, timbre: 'warm' };
const flora: Voice = { pitch: 350, pace: 1.15, timbre: 'bright' };
const mimi: Voice = { pitch: 520, pace: 0.8, timbre: 'soft' };
const pixel: Voice = { pitch: 720, pace: 1.1, timbre: 'beep' };

const LINES = [
  'Hallo Kim! Schön, dass du da bist.',
  'Weißt du, was ein Streuselkuchen und ein Regenbogen gemeinsam haben?',
  'Piep! Ich habe genau siebenundzwanzig Schrauben gezählt.',
  'Um ... I think that was very brave of you.',
  'Привет! Как тебя зовут?',
  'Çok güzel bir gün, değil mi?',
  '...',
  'Hm',
];

/** The plan of a line as the room would ask for it: the line fills in the time the server gives it. */
const plan = (text: string, voice: Voice, level: ReadingLevel = 2): BabbleNote[] =>
  babble(text, voice, level, revealDuration(text, level));

describe('syllables', () => {
  it('counts a run of vowels as one, in every alphabet the room speaks', () => {
    expect(syllables('Banane')).toBe(3);
    expect(syllables('Streuselkuchen')).toBe(4);
    expect(syllables("Käpt'n")).toBe(1);
    expect(syllables('Привет!')).toBe(2);
    expect(syllables('ıslak')).toBe(2);
    expect(syllables('ÜBER')).toBe(2);
  });

  it('gives a word without vowels one syllable and punctuation none', () => {
    expect(syllables('Hm')).toBe(1);
    expect(syllables('42')).toBe(1);
    expect(syllables('...')).toBe(0);
    expect(syllables('—')).toBe(0);
  });
});

describe('when the words of a bubble appear', () => {
  it('shares the time the line takes among its words, in order', () => {
    const starts = wordStarts('Hallo Kim! Schön, dass du da bist.', 2, 3000);
    expect(starts.map(({ word }) => word)).toEqual(['Hallo', 'Kim!', 'Schön,', 'dass', 'du', 'da', 'bist.']);
    expect(starts[0]?.start).toBe(0);
    for (let index = 1; index < starts.length; index += 1) {
      const before = starts[index - 1];
      expect(starts[index]?.start).toBeCloseTo((before?.start ?? 0) + (before?.ms ?? 0), 6);
    }
    const last = starts.at(-1);
    expect((last?.start ?? 0) + (last?.ms ?? 0)).toBeCloseTo(3000, 6);
  });
});

describe('a babble voice', () => {
  it('says the same for the same line', () => {
    for (const line of LINES) expect(plan(line, bolle)).toEqual(plan(line, bolle));
  });

  it('makes one sound after the other, inside the time of the line', () => {
    for (const voice of [bolle, flora, mimi, pixel]) {
      for (const level of [1, 2, 3] as const) {
        for (const line of LINES) {
          const notes = plan(line, voice, level);
          const total = revealDuration(line, level);
          for (let index = 0; index < notes.length; index += 1) {
            const note = notes[index] as BabbleNote;
            const next = notes[index + 1];
            expect(note.ms).toBeGreaterThan(0);
            if (next) expect(note.at + note.ms).toBeLessThanOrEqual(next.at);
            expect(note.at + note.ms).toBeLessThanOrEqual(total + 1);
          }
        }
      }
    }
  });

  it('is silent for a line without letters and speaks for every other', () => {
    expect(plan('...', bolle)).toEqual([]);
    expect(plan('Hm', bolle)).toHaveLength(1);
    expect(plan('Hallo Kim!', bolle).length).toBeGreaterThanOrEqual(3);
  });

  it('stays near the pitch of the character', () => {
    for (const voice of [bolle, mimi]) {
      for (const line of LINES) {
        for (const note of plan(line, voice)) {
          for (const hz of [note.hz, note.to]) {
            expect(hz).toBeGreaterThan(voice.pitch * 0.7);
            expect(hz).toBeLessThan(voice.pitch * 1.9);
          }
        }
      }
    }
  });

  it('ends a question higher than the same word without one', () => {
    const asked = plan('Wie heißt dein Hund', bolle).at(-1) as BabbleNote;
    const [low, high] = [bolle.pitch * 0.86, bolle.pitch * 1.2];
    expect(asked.hz).toBeGreaterThanOrEqual(low);
    expect(asked.hz).toBeLessThanOrEqual(high);
    const question = plan('Wie heißt dein Hund?', bolle).at(-1) as BabbleNote;
    expect(question.hz).toBeGreaterThanOrEqual(low * 1.22);
    expect(question.hz).toBeLessThanOrEqual(high * 1.22);
  });

  it('glides the way of its timbre: the bear down, the fox up', () => {
    for (const line of LINES) {
      for (const note of plan(line, bolle)) expect(note.to / note.hz).toBeCloseTo(0.9, 6);
      for (const note of plan(line, flora)) expect(note.to / note.hz).toBeCloseTo(1.16, 6);
    }
  });

  it('is short sounds and no speech, however slowly the line fills', () => {
    for (const voice of [bolle, flora, mimi]) {
      const longest = SYLLABLE_MS / voice.pace;
      for (const line of LINES) {
        for (const note of babble(line, voice, 1, 20_000)) expect(note.ms).toBeLessThanOrEqual(longest);
      }
    }
  });

  it('makes at most four sounds for a word, fewer when it fills fast, and at least one', () => {
    const word = 'Donaudampfschifffahrtsgesellschaft';
    expect(syllables(word)).toBeGreaterThan(4);
    expect(babble(word, bolle, 3, 4000)).toHaveLength(4);
    expect(babble(word, bolle, 3, 130)).toHaveLength(2);
    expect(babble(word, bolle, 3, 20)).toHaveLength(1);
  });
});

describe("the robot's beep as a babble voice", () => {
  const ratios = BEEP_RATIOS.map((ratio) => ratio * pixel.pitch);

  it('uses only the tones of its set', () => {
    for (const line of LINES) {
      for (const note of plan(line, pixel)) {
        expect(ratios.some((hz) => Math.abs(hz - note.hz) < 0.001)).toBe(true);
        expect(ratios.some((hz) => Math.abs(hz - note.to) < 0.001)).toBe(true);
      }
    }
  });

  it('keeps every beep short and leaves silence between two', () => {
    for (const level of [1, 2, 3] as const) {
      for (const line of LINES) {
        const notes = plan(line, pixel, level);
        notes.forEach((note, index) => {
          expect(note.ms).toBeGreaterThanOrEqual(BEEP_MS.min);
          expect(note.ms).toBeLessThanOrEqual(BEEP_MS.max);
          const next = notes[index + 1];
          if (next) expect(next.at - (note.at + note.ms)).toBeGreaterThanOrEqual(BEEP_MS.gap - 1);
        });
      }
    }
  });

  it('glides up from the fifth to the octave at the end of a question', () => {
    const last = plan('Wie viele Schrauben sind das?', pixel).at(-1) as BabbleNote;
    expect(last.hz).toBeCloseTo(pixel.pitch * 1.5, 6);
    expect(last.to).toBeCloseTo(pixel.pitch * 2, 6);
  });

  it('ends a statement on the base pitch or below, without a glide', () => {
    for (const line of ['Das sind sieben Schrauben.', 'Ich messe nach.', 'Fertig.']) {
      const last = plan(line, pixel).at(-1) as BabbleNote;
      expect(last.hz).toBeLessThanOrEqual(pixel.pitch);
      expect(last.to).toBe(last.hz);
    }
  });
});

describe('the voice that reads aloud', () => {
  const voices: DeviceVoice[] = [
    { lang: 'de-DE', localService: false, default: true },
    { lang: 'en-US', localService: true, default: false },
    { lang: 'de-AT', localService: true, default: false },
    { lang: 'de_DE', localService: true, default: false },
    { lang: 'fr-FR', localService: false, default: false },
  ];

  it('is never one that sends the text to a service', () => {
    expect(pickLocalVoice(voices, 'fr')).toBe(-1);
    expect(pickLocalVoice([{ lang: 'de-DE', localService: false, default: true }], 'de')).toBe(-1);
    expect(pickLocalVoice([], 'de')).toBe(-1);
  });

  it('speaks the play language and nothing that only starts like it', () => {
    expect(pickLocalVoice(voices, 'en')).toBe(1);
    expect(pickLocalVoice(voices, 'de')).toBe(2);
    expect(pickLocalVoice([{ lang: 'deu-x', localService: true, default: true }], 'de')).toBe(-1);
    expect(pickLocalVoice([{ lang: 'DE', localService: true, default: false }], 'de')).toBe(0);
  });

  it("prefers the device's own region, then what the browser calls its default", () => {
    expect(pickLocalVoice(voices, 'de', 'de-DE')).toBe(3);
    expect(pickLocalVoice(voices, 'de', 'de-CH')).toBe(2);
    const two: DeviceVoice[] = [
      { lang: 'en-GB', localService: true, default: false },
      { lang: 'en-US', localService: true, default: true },
    ];
    expect(pickLocalVoice(two, 'en')).toBe(1);
    expect(pickLocalVoice(two, 'en', 'en-GB')).toBe(0);
  });

  it('is bent towards the character within what a browser voice can take', () => {
    const low = readAloudTone(bolle);
    const high = readAloudTone(mimi);
    expect(low.pitch).toBeLessThan(high.pitch);
    for (const voice of [
      bolle,
      mimi,
      pixel,
      { pitch: 60, pace: 0.5, timbre: 'warm' },
      { pitch: 2000, pace: 2, timbre: 'bright' },
    ] as Voice[]) {
      const tone = readAloudTone(voice);
      expect(tone.pitch).toBeGreaterThanOrEqual(0.6);
      expect(tone.pitch).toBeLessThanOrEqual(1.8);
      expect(tone.rate).toBeGreaterThanOrEqual(0.7);
      expect(tone.rate).toBeLessThanOrEqual(1.05);
    }
  });
});

describe('the shipped voices', () => {
  const content = loadContent(CONTENT_DIR);
  const audio = join(import.meta.dirname, '../../web/src/room/audio');

  it('give every character a timbre the browser can make', () => {
    for (const persona of content.personas.values()) expect(TIMBRES).toContain(persona.voice.timbre);
  });

  it('let no two characters sound alike', () => {
    const personas = [...content.personas.values()];
    for (const one of personas) {
      for (const other of personas) {
        if (one.id >= other.id || one.voice.timbre !== other.voice.timbre) continue;
        // Same timbre: then the pitch has to differ by more than a whole tone.
        const apart = Math.abs(Math.log2(one.voice.pitch / other.voice.pitch)) * 12;
        expect(apart, `${one.id} and ${other.id}`).toBeGreaterThan(2);
      }
    }
  });

  it('have all six recorded sounds for a character, or none', () => {
    const recorded = readdirSync(audio, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    expect(recorded.length).toBeGreaterThan(0);
    for (const { name } of recorded) {
      expect(content.personas.has(name), name).toBe(true);
      for (const emote of EMOTES) expect(existsSync(join(audio, name, `${emote}.mp3`)), `${name}/${emote}`).toBe(true);
      expect(readdirSync(join(audio, name))).toHaveLength(EMOTES.length);
    }
  });
});

describe('the button that reads a bubble aloud', () => {
  let h: Harness;
  afterEach(async () => {
    await h?.app.close();
  });

  it('is there unless the parents take it away, in every room', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const parent = h.signIn(h.parentId);
    const room = async () =>
      ((await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json() as RoomSnapshot).readAloud;
    const shown = async () =>
      ((await h.request('GET', '/api/parent/overview', { cookie: parent })).json() as ParentOverview).readAloud;
    expect(await room()).toBe(true);
    expect(await shown()).toBe(true);

    for (const cookie of [undefined, device]) {
      const response = await h.request('PUT', '/api/parent/read-aloud', { cookie, body: { on: false } });
      expect(response.statusCode).toBe(401);
    }
    expect(await room()).toBe(true);

    expect((await h.request('PUT', '/api/parent/read-aloud', { cookie: parent, body: { on: false } })).statusCode).toBe(
      200,
    );
    expect(await room()).toBe(false);
    expect(await shown()).toBe(false);
    expect(rooms.readAloud(h.db)).toBe(false);

    await h.request('PUT', '/api/parent/read-aloud', { cookie: parent, body: { on: true } });
    expect(await room()).toBe(true);
    expect(await shown()).toBe(true);
    for (const body of [{}, { on: 'yes' }, { on: 1 }]) {
      expect((await h.request('PUT', '/api/parent/read-aloud', { cookie: parent, body })).statusCode).toBe(400);
    }
  });
});
