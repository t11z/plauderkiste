import type { ServerTexts } from './types.ts';

export const fr: ServerTexts = {
  parentsNotice: 'Si on s’inquiète fort pour toi, on le dit à tes parents. Parce qu’on t’aime.',
  goodnight: [
    'On commence à avoir sommeil, {child}. À demain\u00a0!',
    'Nos yeux se ferment, {child}. À demain\u00a0!',
    'On va dormir maintenant, {child}. Demain, on est de retour\u00a0!',
  ],
  goodbye: [
    'On commence à avoir sommeil, {child}. À la prochaine\u00a0!',
    'Nos yeux se ferment, {child}. À la prochaine\u00a0!',
    'On va dormir maintenant, {child}. À la prochaine fois\u00a0!',
  ],
  webhook: 'Plauderkiste\u00a0: une nouvelle remarque attend dans l’espace parents.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Bonjour {child}\u00a0! Moi, c’est {a}. Quel plaisir de te rencontrer\u00a0!' },
      { by: 1, to: 'child', text: 'Et moi, c’est {b}. Quelle joie que tu sois là.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Bonjour {child}\u00a0! Quel plaisir de te revoir. Nous sommes ici\u00a0: {place}.' },
      { by: 1, to: 'child', text: 'De quoi parlons-nous aujourd’hui\u00a0?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Bonjour {child}\u00a0! La dernière fois, on était ici\u00a0: {last}. Maintenant\u00a0: {place}.',
    },
    episode:
      '{child} était là ({place}) et a écrit {lines} messages. Note préparée\u00a0: aucun modèle n’a résumé cette visite.',
    parentTopic: 'Mode démo sans modèle',
    signpost: { by: 1, to: 'child', text: 'Regarde, un panneau\u00a0! Touche-le et choisis un lieu et des amis.' },
    arrived: [
      { by: 0, to: 'child', text: 'Nous voilà, {child}\u00a0! Ici, c’est\u00a0: {place}.' },
      { by: 1, to: 'other', text: 'Je me plais bien ici, {a}.' },
    ],
    newcomer: {
      by: 1,
      to: 'child',
      text: 'Bonjour {child}\u00a0! Moi, c’est {b}. Je viens ici pour la première fois.',
    },
    decorated: [
      { by: 0, to: 'child', text: 'Oh, regarde ça, {child}\u00a0! C’est nouveau ici.' },
      { by: 1, to: 'other', text: 'C’est très joli, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'Oh\u00a0! C’est pour moi\u00a0? Merci, {child}\u00a0!' },
      { by: 1, to: 'other', text: 'Ça te va bien, {a}.' },
    ],
    wrote: [
      [
        {
          by: 0,
          to: 'child',
          text: 'Merci, {child}\u00a0! Pour l’instant, je ne connais que quelques phrases préparées.',
        },
        { by: 1, to: 'other', text: 'Moi aussi, {a}. Mais je me plais bien ici.' },
      ],
      [
        { by: 0, to: 'child', text: 'Ça a l’air intéressant. Raconte-nous la suite\u00a0!' },
        { by: 1, to: 'child', text: 'Oui, s’il te plaît\u00a0! Que s’est-il passé ensuite\u00a0?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, tu as lu ça aussi\u00a0?' },
        { by: 1, to: 'child', text: 'Oui\u00a0! Qu’est-ce que tu préfères là-dedans, {child}\u00a0?' },
      ],
      [{ by: 0, to: 'child', text: 'J’ai lu chaque mot, {child}. À quoi d’autre penses-tu\u00a0?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, quelle est ta couleur préférée\u00a0?' },
        { by: 1, to: 'child', text: 'Le bleu, comme le ciel. Et la tienne, {child}\u00a0?' },
      ],
      [
        { by: 0, to: 'other', text: 'C’est si calme. On compte jusqu’à trois, {b}\u00a0?' },
        { by: 1, to: 'other', text: 'Bonne idée. Un, deux, trois ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, un {emoji}\u00a0! Merci, {child}.' }],
    winding: { by: 1, to: 'child', text: 'J’ai sommeil, {child}. À la prochaine\u00a0!' },
    quest: {
      taken: 'Super, {child}\u00a0! Alors on commence.',
      next: 'Bien\u00a0! Et qu’est-ce qui vient ensuite\u00a0?',
      done: 'Fini\u00a0! C’était amusant, {child}.',
      wordsDone: 'Exactement, {child}\u00a0! Ça a marché\u00a0!',
      wordsOpen: 'Ça marche quand même. Hourra, {child}\u00a0!',
      wordsAgain: 'Presque\u00a0! Essaie encore une fois.',
      right: 'Exact, {child}\u00a0!',
      again: 'Pas tout à fait. Devine encore une fois\u00a0!',
      told: 'Celle-là était difficile. C’était\u00a0: {answer}.',
      roundsDone: 'C’était la dernière. Bien joué, {child}\u00a0!',
      answer: 'Me revoilà, {child}\u00a0! J’ai lu ta lettre en chemin. Merci\u00a0!',
    },
  },
};
