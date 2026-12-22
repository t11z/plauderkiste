import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'Das Handbuch',
  language: 'Sprache',
  chapters: 'Kapitel',
  chaptersTitle: 'Die Kapitel dieses Handbuchs',
  signpost: 'Wegweiser: die Kapitel dieses Handbuchs',
  where: 'Wohin gehen wir?',
  whereNow: 'Wohin gehen wir jetzt?',
  here: 'Hier bist du',
  arrived: 'Da sind wir! Das ist: {place}.',
  toStart: 'Zurück zur ersten Seite',
  firstPage: 'Erste Seite',
  overview: 'In diesem Kapitel',
  next: 'Weiter: {title}',
  close: 'Schließen',
  question: 'Deine Frage',
  placeholder: 'Frag uns etwas …',
  ask: 'Fragen',
  sound: 'Ton',
  pick: '{name}, {role}: sag etwas',
  hello: 'Hallo! Was möchtest du wissen?',
  unknown: 'Wir kennen nur, was in diesem Handbuch steht. Versuch es mit einem Wort oder schau am Wegweiser nach.',
  source: 'Quellcode',
  operations: 'Betriebshandbuch',
  specification: 'Spezifikation',
  problem: 'Problem melden',
  livesIn: 'Zu Hause: {place}',
  atHome: 'Zu Hause: {names}',
  firstVisit: 'beim ersten Besuch dabei',
  firstVisitHere: 'Hier spielt der erste Besuch',
  openPlace: 'Von Anfang an offen.',
  price: '{count} Sterne.',
  quote: '„{text}“',
  country: 'Land',
  helpline: 'Hilfetelefon',
  number: 'Nummer',
};

export const search: SearchRules = {
  ignore: `aber alle allem allen aller alles als also am an auch auf aus bei beim bin bis bist da damit dann das dass dein
    deine deinem deinen deiner dem den denn der des die dies diese diesem diesen dieser dieses dir doch du durch ein eine
    einem einen einer eines er es etwas für geht gibt haben habe hat hier ich ihm ihn ihr ihre im in ist ja jede jeder
    jetzt kann kannst können man mein meine meinem meinen meiner mich mir mit muss müssen nach nicht noch nur ob oder
    sein sich sie sind so soll über um und uns unser unsere vom von vor was welche welcher welches wenn wer werden wie
    wir wird wo wofür womit wozu zu zum zur kind kinder kinds kindes sohn tochter plauderkiste`,
  endings: '(erinnen|ungen|ung|ern|en|er|es|em|st|t|e|n|s)$',
  greetings: 'hallo hi hey servus moin guten grüß',
};
