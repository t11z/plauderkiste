import type { ServerTexts } from './types.ts';

export const pt: ServerTexts = {
  parentsNotice: 'Se algo nos preocupar muito, contamos aos seus pais. Porque gostamos de você.',
  goodnight: [
    'Estamos ficando com sono, {child}. Até amanhã!',
    'Nossos olhos estão fechando, {child}. Até amanhã!',
    'Agora vamos dormir, {child}. Amanhã a gente volta!',
  ],
  goodbye: [
    'Estamos ficando com sono, {child}. Até a próxima!',
    'Nossos olhos estão fechando, {child}. Até a próxima!',
    'Agora vamos dormir, {child}. Até a próxima vez!',
  ],
  webhook: 'Plauderkiste: há um aviso novo na área dos responsáveis.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Olá, {child}! Eu sou {a}. Que bom conhecer você!' },
      { by: 1, to: 'child', text: 'E eu sou {b}. Que bom que você está aqui.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Olá, {child}! Que bom ver você de novo. Estamos aqui: {place}.' },
      { by: 1, to: 'child', text: 'Sobre o que vamos conversar hoje?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Olá, {child}! Da última vez a gente se viu aqui: {last}. Agora estamos aqui: {place}.',
    },
    episode:
      '{child} esteve aqui ({place}) e escreveu {lines} mensagens. Nota preparada: nenhum modelo resumiu esta visita.',
    parentTopic: 'Modo de demonstração sem modelo',
    signpost: { by: 1, to: 'child', text: 'Olha, uma placa! Toque nela e escolha um lugar e amigos.' },
    arrived: [
      { by: 0, to: 'child', text: 'Chegamos, {child}! Este lugar é: {place}.' },
      { by: 1, to: 'other', text: 'Gosto daqui, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Olá, {child}! Eu sou {b} e acabei de chegar na sala.' },
    decorated: [
      { by: 0, to: 'child', text: 'Ah, olha só, {child}! Isso é novidade aqui.' },
      { by: 1, to: 'other', text: 'Ficou uma graça, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'Ah! É para mim? Valeu, {child}!' },
      { by: 1, to: 'other', text: 'Ficou ótimo em você, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: 'Valeu, {child}! Por enquanto eu só sei umas poucas frases preparadas.' },
        { by: 1, to: 'other', text: 'Eu também, {a}. Mas gosto daqui.' },
      ],
      [
        { by: 0, to: 'child', text: 'Isso parece interessante. Conte mais!' },
        { by: 1, to: 'child', text: 'Sim, por favor! O que aconteceu depois?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, você também leu isso?' },
        { by: 1, to: 'child', text: 'Li! Do que você mais gosta nisso, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Li cada palavra, {child}. No que mais você está pensando?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, qual é a sua cor favorita?' },
        { by: 1, to: 'child', text: 'Azul, como o céu. E a sua, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Que silêncio. Vamos contar até três, {b}?' },
        { by: 1, to: 'other', text: 'Boa ideia. Um, dois, três…' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Ah, um {emoji}! Valeu, {child}.' }],
    winding: { by: 1, to: 'child', text: 'Estou ficando com sono, {child}. Até a próxima!' },
    quest: {
      taken: 'Que legal, {child}! Então vamos começar.',
      next: 'Boa! E o que vem depois?',
      done: 'Pronto! Foi divertido, {child}.',
      wordsDone: 'Certinho, {child}! Funcionou!',
      wordsOpen: 'Funciona mesmo assim. Viva, {child}!',
      wordsAgain: 'Quase! Tente mais uma vez.',
      right: 'Certo, {child}!',
      again: 'Ainda não. Tente adivinhar de novo!',
      told: 'Essa era difícil. Era: {answer}.',
      roundsDone: 'Essa foi a última. Mandou bem, {child}!',
      answer: 'Voltei, {child}! Li a sua carta no caminho. Valeu!',
    },
  },
};
