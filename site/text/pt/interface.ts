import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'O guia',
  language: 'Idioma',
  chapters: 'Capítulos',
  chaptersTitle: 'Os capítulos deste guia',
  signpost: 'Placa: os capítulos deste guia',
  where: 'Para onde vamos?',
  whereNow: 'Para onde vamos agora?',
  here: 'Você está aqui',
  arrived: 'Chegamos! Aqui é: {place}.',
  toStart: 'Voltar à primeira página',
  firstPage: 'Primeira página',
  overview: 'Neste capítulo',
  next: 'A seguir: {title}',
  close: 'Fechar',
  question: 'Sua pergunta',
  placeholder: 'Pergunte alguma coisa…',
  ask: 'Perguntar',
  sound: 'Som',
  pick: '{name}, {role}: diga alguma coisa',
  hello: 'Olá! O que você quer saber?',
  unknown: 'Só sabemos o que está neste guia. Tente com uma palavra só ou olhe atrás da placa.',
  source: 'Código-fonte',
  operations: 'Manual de operação',
  specification: 'Especificação',
  problem: 'Relatar um problema',
  livesIn: 'A casa: {place}',
  atHome: 'Moram aqui: {names}',
  firstVisit: 'presente na primeira visita',
  firstVisitHere: 'Aqui acontece a primeira visita',
  openPlace: 'Aberto desde o começo.',
  price: '{count} estrelas.',
  quote: '“{text}”',
  country: 'País',
  helpline: 'Linha de ajuda',
  number: 'Número',
};

export const search: SearchRules = {
  ignore: `algo algum alguma alguns algumas ao aos aqui as assim até cada com como da das de dela dele deles do dos e ela
    elas ele eles em era essa esse esta está estão estar este eu faz fazem fazer faço foi há isso isto já lá lhe mais mas
    me meu meus minha minhas muito na nas nem no nos nós nossa nosso num numa não o onde os ou para pela pelo pode podem
    posso por porque pouco qual quais quando que quem quero se sem ser seu seus sim só sobre sua suas são também te tem
    tenho ter toda todas todo todos tu tudo um uma umas uns vai você vocês à às é criança crianças filho filha filhos
    filhas plauderkiste`,
  endings: '(amentos?|imentos?|acoes|acao|coes|cao|idades?|adas?|ados?|idas?|idos?|ar|er|ir|es|as|os|am|em|a|e|o|s)$',
  greetings: 'olá oi bom boa',
};
