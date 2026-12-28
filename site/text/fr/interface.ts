import type { SearchRules } from '../../src/guide.ts';
import type { InterfaceTexts } from '../en/interface.ts';

export const texts: InterfaceTexts = {
  sign: 'Le guide',
  language: 'Langue',
  chapters: 'Chapitres',
  chaptersTitle: 'Les chapitres de ce guide',
  signpost: 'Panneau : les chapitres de ce guide',
  where: 'Où va-t-on ?',
  whereNow: 'Où va-t-on maintenant ?',
  here: 'Vous êtes ici',
  arrived: 'Nous y voilà ! C’est ici : {place}.',
  toStart: 'Retour à la première page',
  firstPage: 'Première page',
  overview: 'Dans ce chapitre',
  next: 'Suite : {title}',
  close: 'Fermer',
  question: 'Votre question',
  placeholder: 'Posez-nous une question…',
  ask: 'Demander',
  sound: 'Son',
  pick: '{name}, {role} : dis quelque chose',
  hello: 'Bonjour ! Que voulez-vous savoir ?',
  unknown: 'Nous ne savons que ce qui est dans ce guide. Essayez avec un seul mot, ou regardez derrière le panneau.',
  source: 'Code source',
  operations: 'Manuel d’exploitation',
  specification: 'Spécification',
  problem: 'Signaler un problème',
  livesIn: 'Sa maison : {place}',
  atHome: 'Y habitent : {names}',
  firstVisit: 'présent à la première visite',
  firstVisitHere: 'Lieu de la première visite',
  openPlace: 'Ouvert dès le début.',
  price: '{count} étoiles.',
  quote: '« {text} »',
  country: 'Pays',
  helpline: 'Ligne d’écoute',
  number: 'Numéro',
};

export const search: SearchRules = {
  ignore: `ai ait alors as au aucun aussi autre aux avec avoir avons bien ça car ce ceci cela celle celui ces cet cette
    chaque combien comme comment dans de des dois doit donc du elle elles en encore est et eu faire fait faut il ils je la là le
    les leur leurs lui ma mais me même mes moi mon ne nos notre nous on ont ou où par pas peut peuvent peux plus pour
    pouvez puis quand que quel quelle quelles quels qui quoi sa sans se sera ses si son sont sur ta te tes toi ton tous
    tout toute toutes très tu un une va veut veux voir vos votre vous vraiment enfant enfants fils fille plauderkiste`,
  endings: '(ements?|ations?|antes?|ants?|ees?|ers?|ez|ent|es|e|s|x)$',
  greetings: 'bonjour salut coucou bonsoir hello',
};
