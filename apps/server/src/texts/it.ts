import type { ServerTexts } from './types.ts';

export const it: ServerTexts = {
  parentsNotice: 'Se siamo in pensiero per te, lo diciamo ai tuoi genitori. Ti vogliamo bene.',
  goodnight: [
    'Ci sta venendo sonno, {child}. A domani!',
    'Ci si chiudono gli occhi, {child}. A domani!',
    'Adesso andiamo a dormire, {child}. Domani torniamo!',
  ],
  goodbye: [
    'Ci sta venendo sonno, {child}. Alla prossima!',
    'Ci si chiudono gli occhi, {child}. Alla prossima!',
    'Adesso andiamo a dormire, {child}. A presto!',
  ],
  webhook: 'Plauderkiste: c’è una nuova segnalazione nell’area genitori.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Ciao {child}! Io sono {a}. Piacere di conoscerti!' },
      { by: 1, to: 'child', text: 'E io sono {b}. Che bello che sei qui.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Ciao {child}! Che bello rivederti. Siamo qui: {place}.' },
      { by: 1, to: 'child', text: 'Di che cosa parliamo oggi?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Ciao {child}! L’ultima volta ci siamo visti qui: {last}. Adesso siamo qui: {place}.',
    },
    episode:
      '{child} ha fatto visita qui ({place}) e ha scritto {lines} messaggi. Nota preparata: nessun modello ha riassunto questa visita.',
    parentTopic: 'Modalità demo senza modello',
    signpost: { by: 1, to: 'child', text: 'Guarda, un cartello! Toccalo e scegli un posto e gli amici.' },
    arrived: [
      { by: 0, to: 'child', text: 'Eccoci, {child}! Questo posto è: {place}.' },
      { by: 1, to: 'other', text: 'Mi piace qui, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Ciao {child}! Io sono {b}, e per me la stanza è tutta nuova.' },
    decorated: [
      { by: 0, to: 'child', text: 'Oh, guarda un po’, {child}! Questa è una novità.' },
      { by: 1, to: 'other', text: 'Sta proprio bene, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'Oh! È per me? Grazie, {child}!' },
      { by: 1, to: 'other', text: 'Ti sta bene, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: 'Grazie, {child}! Per ora conosco solo poche frasi preparate.' },
        { by: 1, to: 'other', text: 'Anch’io, {a}. Ma qui mi piace.' },
      ],
      [
        { by: 0, to: 'child', text: 'Sembra interessante. Raccontaci di più!' },
        { by: 1, to: 'child', text: 'Sì, dai! Che cosa è successo dopo?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, l’hai letto anche tu?' },
        { by: 1, to: 'child', text: 'Sì! Che cosa ti piace di più, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Ho letto ogni parola, {child}. A che cos’altro stai pensando?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, qual è il tuo colore preferito?' },
        { by: 1, to: 'child', text: 'Il blu, come il cielo. E il tuo, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Che silenzio. Contiamo fino a tre, {b}?' },
        { by: 1, to: 'other', text: 'Buona idea. Uno, due, tre…' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, un {emoji}! Grazie, {child}.' }],
    winding: { by: 1, to: 'child', text: 'Mi sta venendo sonno, {child}. Alla prossima!' },
    quest: {
      taken: 'Che bello, {child}! Allora cominciamo.',
      next: 'Bene! E poi che cosa viene?',
      done: 'Fatto! È stato divertente, {child}.',
      wordsDone: 'Giustissimo, {child}! Ha funzionato!',
      wordsOpen: 'Funziona lo stesso. Evviva, {child}!',
      wordsAgain: 'Quasi! Prova ancora una volta.',
      right: 'Giusto, {child}!',
      again: 'Non proprio. Prova a indovinare ancora!',
      told: 'Questa era difficile. Era: {answer}.',
      roundsDone: 'Questa era l’ultima. Che partita, {child}!',
      answer: 'Rieccomi, {child}! Ho letto la tua lettera durante il viaggio. Grazie!',
    },
  },
};
