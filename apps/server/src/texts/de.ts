import type { ServerTexts } from './types.ts';

export const de: ServerTexts = {
  parentsNotice: 'Bei großen Sorgen um dich sagen wir es deinen Eltern. Weil wir dich mögen.',
  goodnight: [
    'Wir werden jetzt müde, {child}. Bis morgen!',
    'Jetzt fallen uns die Augen zu, {child}. Bis morgen!',
    'Wir schlafen jetzt, {child}. Morgen sind wir wieder da!',
  ],
  goodbye: [
    'Wir werden jetzt müde, {child}. Bis zum nächsten Mal!',
    'Jetzt fallen uns die Augen zu, {child}. Bis zum nächsten Mal!',
    'Wir schlafen jetzt, {child}. Bis zum nächsten Mal!',
  ],
  webhook: 'Plauderkiste: Im Elternbereich wartet ein neuer Hinweis.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Hallo {child}! Ich bin {a}. Schön, dich kennenzulernen!' },
      { by: 1, to: 'child', text: 'Und ich bin {b}. Schön, dass du da bist.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hallo {child}! Schön, dass du wieder da bist. Wir sind hier: {place}.' },
      { by: 1, to: 'child', text: 'Worüber wollen wir heute reden?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Hallo {child}! Letztes Mal waren wir hier: {last}. Jetzt sind wir hier: {place}.',
    },
    episode:
      '{child} war hier ({place}) und hat {lines} Nachrichten geschrieben. Vorbereitete Notiz: Kein Modell hat diesen Besuch zusammengefasst.',
    parentTopic: 'Vorführmodus ohne Modell',
    signpost: { by: 1, to: 'child', text: 'Schau, ein Wegweiser! Tipp ihn an und such dir Ort und Freunde aus.' },
    arrived: [
      { by: 0, to: 'child', text: 'Da sind wir, {child}! Hier ist: {place}.' },
      { by: 1, to: 'other', text: 'Hier gefällt es mir, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Hallo {child}! Ich bin {b} und neu im Zimmer.' },
    decorated: [
      { by: 0, to: 'child', text: 'Oh, schau mal, {child}! Das ist neu hier.' },
      { by: 1, to: 'other', text: 'Das sieht schön aus, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'Oh! Ist das für mich? Danke, {child}!' },
      { by: 1, to: 'other', text: 'Das steht dir gut, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: 'Danke, {child}! Ich kenne bisher nur ein paar vorbereitete Sätze.' },
        { by: 1, to: 'other', text: 'Ich auch, {a}. Aber mir gefällt es hier.' },
      ],
      [
        { by: 0, to: 'child', text: 'Das klingt spannend. Erzähl uns mehr!' },
        { by: 1, to: 'child', text: 'Ja, bitte! Was ist dann passiert?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, hast du das auch gelesen?' },
        { by: 1, to: 'child', text: 'Habe ich! Was gefällt dir daran am besten, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Ich habe jedes Wort gelesen, {child}. Was geht dir noch durch den Kopf?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, was ist deine Lieblingsfarbe?' },
        { by: 1, to: 'child', text: 'Blau, wie der Himmel. Und deine, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Es ist so still. Wollen wir bis drei zählen, {b}?' },
        { by: 1, to: 'other', text: 'Gute Idee. Eins, zwei, drei ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, ein {emoji}! Danke, {child}.' }],
    winding: { by: 1, to: 'child', text: 'Ich werde langsam müde, {child}. Bis zum nächsten Mal!' },
    quest: {
      taken: 'Schön, {child}! Dann fangen wir an.',
      next: 'Gut! Und was kommt dann?',
      done: 'Geschafft! Das hat Spaß gemacht, {child}.',
      wordsDone: 'Ganz genau, {child}! Es hat geklappt!',
      wordsOpen: 'Es klappt trotzdem. Hurra, {child}!',
      wordsAgain: 'Fast! Versuch es noch einmal.',
      right: 'Richtig, {child}!',
      again: 'Nicht ganz. Rate noch einmal!',
      told: 'Das war knifflig. Es war: {answer}.',
      roundsDone: 'Das war die letzte. Gut gespielt, {child}!',
      answer: 'Ich bin wieder da, {child}! Deinen Brief habe ich unterwegs gelesen. Danke!',
    },
  },
};
