import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'La guida',
  language: 'Lingua',
  chapters: 'Capitoli',
  chaptersTitle: 'I capitoli di questa guida',
  signpost: 'Cartello: i capitoli di questa guida',
  where: 'Dove andiamo?',
  whereNow: 'Dove andiamo adesso?',
  here: 'Sei qui',
  arrived: 'Eccoci! Questo è: {place}.',
  toStart: 'Torna alla prima pagina',
  firstPage: 'Prima pagina',
  overview: 'In questo capitolo',
  next: 'Continua: {title}',
  close: 'Chiudi',
  question: 'La tua domanda',
  placeholder: 'Chiedici qualcosa…',
  ask: 'Chiedi',
  sound: 'Suono',
  pick: '{name}, {role}: di’ qualcosa',
  hello: 'Ciao! Che cosa vuoi sapere?',
  unknown: 'Sappiamo solo quello che c’è in questa guida. Prova con una parola sola o guarda dietro il cartello.',
  source: 'Codice sorgente',
  operations: 'Manuale operativo',
  specification: 'Specifica',
  problem: 'Segnala un problema',
  livesIn: 'La sua casa: {place}',
  atHome: 'Ci abitano: {names}',
  firstVisit: 'c’è alla prima visita',
  firstVisitHere: 'Qui si svolge la prima visita',
  openPlace: 'Aperto dall’inizio.',
  price: '{count} stelle.',
  quote: '“{text}”',
  country: 'Paese',
  helpline: 'Linea di ascolto',
  number: 'Numero',
};

export const search: SearchRules = {
  ignore: `agli ai al alla alle allo anche ancora avere che chi ci ciò col come con cosa così cui da dai dal dalla dalle
    degli dei del della delle dello di dopo dove due ed essere fa fanno fare faccio gli ha hanno ho il in io la le lei li
    lo loro lui ma me mi mia mie miei mio molto ne negli nei nel nella nelle no noi non nostra nostro o ogni per perché
    però più poco poi posso può possono puoi quale quali quando quanti quanto quella quello questa queste questi questo
    qui se sei senza si sì sia solo sono sta stare su sua sue sui sul sulla suo suoi te ti tu tua tue tuo tuoi tutta
    tutte tutti tutto un una uno va vi voglio voi vuoi vuole bambina bambino bambini bambine figlia figlio figli
    plauderkiste`,
  endings: '(amenti?o?|imenti?o?|azioni|azione|ioni|ione|ate|ati|ata|ato|ite|iti|ita|ito|are|ere|ire|a|e|i|o)$',
  greetings: 'ciao salve buongiorno buonasera',
};
