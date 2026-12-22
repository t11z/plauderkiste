import type { ServerTexts } from './types.ts';

export const es: ServerTexts = {
  parentsNotice: 'Si algo nos preocupa mucho, se lo decimos a tus padres. Porque te queremos.',
  goodnight: [
    'Ya nos está dando sueño, {child}. ¡Hasta mañana!',
    'Se nos cierran los ojos, {child}. ¡Hasta mañana!',
    'Ahora nos vamos a dormir, {child}. ¡Mañana volvemos!',
  ],
  goodbye: [
    'Ya nos está dando sueño, {child}. ¡Hasta la próxima!',
    'Se nos cierran los ojos, {child}. ¡Hasta la próxima!',
    'Ahora nos vamos a dormir, {child}. ¡Nos vemos pronto!',
  ],
  webhook: 'Plauderkiste: hay un aviso nuevo en la zona de padres.',
  demo: {
    first: [
      { by: 0, to: 'child', text: '¡Hola, {child}! Soy {a}. ¡Qué gusto conocerte!' },
      { by: 1, to: 'child', text: 'Y yo soy {b}. Nos alegra que estés aquí.' },
    ],
    back: [
      { by: 0, to: 'child', text: '¡Hola, {child}! Qué bueno verte otra vez. Estamos aquí: {place}.' },
      { by: 1, to: 'child', text: '¿De qué hablamos hoy?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: '¡Hola, {child}! La última vez nos vimos aquí: {last}. Ahora estamos aquí: {place}.',
    },
    episode:
      '{child} estuvo aquí ({place}) y escribió {lines} mensajes. Nota preparada: ningún modelo resumió esta visita.',
    parentTopic: 'Modo de demostración sin modelo',
    signpost: { by: 1, to: 'child', text: '¡Mira, un letrero! Tócalo y elige un lugar y amigos.' },
    arrived: [
      { by: 0, to: 'child', text: '¡Ya llegamos, {child}! Esto es: {place}.' },
      { by: 1, to: 'other', text: 'Me gusta este lugar, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: '¡Hola, {child}! Soy {b} y acabo de llegar a la sala.' },
    decorated: [
      { by: 0, to: 'child', text: '¡Oh, mira eso, {child}! Eso es nuevo aquí.' },
      { by: 1, to: 'other', text: 'Se ve precioso, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: '¡Oh! ¿Es para mí? ¡Gracias, {child}!' },
      { by: 1, to: 'other', text: 'Te queda muy bien, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: '¡Gracias, {child}! Por ahora solo me sé unas pocas frases preparadas.' },
        { by: 1, to: 'other', text: 'Yo también, {a}. Pero me gusta estar aquí.' },
      ],
      [
        { by: 0, to: 'child', text: 'Eso suena interesante. ¡Cuéntanos más!' },
        { by: 1, to: 'child', text: '¡Sí, por favor! ¿Qué pasó después?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, ¿tú también leíste eso?' },
        { by: 1, to: 'child', text: '¡Sí! ¿Qué es lo que más te gusta de eso, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Leí cada palabra, {child}. ¿Qué más tienes en mente?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, ¿cuál es tu color favorito?' },
        { by: 1, to: 'child', text: 'El azul, como el cielo. ¿Y el tuyo, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Qué silencio. ¿Contamos hasta tres, {b}?' },
        { by: 1, to: 'other', text: 'Buena idea. Uno, dos, tres…' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: '¡Oh, un {emoji}! Gracias, {child}.' }],
    winding: { by: 1, to: 'child', text: 'Me está dando sueño, {child}. ¡Hasta la próxima!' },
    quest: {
      taken: '¡Qué bien, {child}! Entonces empecemos.',
      next: '¡Bien! ¿Y qué sigue?',
      done: '¡Listo! Fue divertido, {child}.',
      wordsDone: '¡Exacto, {child}! ¡Funcionó!',
      wordsOpen: 'Funciona de todos modos. ¡Hurra, {child}!',
      wordsAgain: '¡Casi! Inténtalo una vez más.',
      right: '¡Correcto, {child}!',
      again: 'No del todo. ¡Adivina otra vez!',
      told: 'Esa era difícil. Era: {answer}.',
      roundsDone: 'Esa fue la última. ¡Bien jugado, {child}!',
      answer: '¡Ya volví, {child}! Leí tu carta en el camino. ¡Gracias!',
    },
  },
};
