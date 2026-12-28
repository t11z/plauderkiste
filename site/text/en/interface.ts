import type { SearchRules } from '../../src/guide.ts';

/** What the guide says beside its chapters. A name in braces is filled in. */
export const texts = {
  sign: 'The user guide',
  language: 'Language',
  chapters: 'Chapters',
  chaptersTitle: 'The chapters of this guide',
  signpost: 'Signpost: the chapters of this guide',
  where: 'Where do we go?',
  whereNow: 'Where do we go now?',
  here: 'You are here',
  arrived: 'Here we are! This is: {place}.',
  toStart: 'Back to the first page',
  firstPage: 'First page',
  overview: 'In this chapter',
  next: 'Next: {title}',
  close: 'Close',
  question: 'Your question',
  placeholder: 'Ask us something …',
  ask: 'Ask',
  sound: 'Sound',
  pick: '{name}, {role}: say something',
  hello: 'Hello! What would you like to know?',
  unknown: 'We only know what is in this guide. Try one word, or look behind the signpost.',
  source: 'Source code',
  operations: 'Operations manual',
  specification: 'Specification',
  problem: 'Report a problem',
  livesIn: 'At home: {place}',
  atHome: 'At home: {names}',
  firstVisit: 'there on the first visit',
  firstVisitHere: 'Where the first visit plays',
  openPlace: 'Open from the start.',
  price: '{count} stars.',
  quote: '“{text}”',
  country: 'Country',
  helpline: 'Helpline',
  number: 'Number',
};

export type InterfaceTexts = Record<keyof typeof texts, string>;

export const search: SearchRules = {
  ignore: `a about am an and any are as at be been being but by can could did do does for from get go has have how i if in
    is it its just like long made many may me mean much my no not of on one or our should so some than that the their them
    then there these they this to too us use was we what when where which who why will with work works would you your
    child children kid kids son daughter plauderkiste`,
  endings: '(es|s|ing|ed|er|ly|e)$',
  greetings: 'hi hello hey morning evening',
};
