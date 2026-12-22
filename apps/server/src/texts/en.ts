import type { ServerTexts } from './types.ts';

export const en: ServerTexts = {
  parentsNotice: 'If we ever worry a lot about you, we tell your parents. Because we like you.',
  goodnight: [
    'We are getting sleepy now, {child}. See you tomorrow!',
    'Now our eyes are closing, {child}. See you tomorrow!',
    'We are going to sleep now, {child}. Tomorrow we are back!',
  ],
  goodbye: [
    'We are getting sleepy now, {child}. See you next time!',
    'Now our eyes are closing, {child}. See you next time!',
    'We are going to sleep now, {child}. Until next time!',
  ],
  webhook: 'Plauderkiste: a new note is waiting in the parent area.',
  demo: {
    first: [
      { by: 0, to: 'child', text: 'Hello {child}! I am {a}. Nice to meet you!' },
      { by: 1, to: 'child', text: 'And I am {b}. We are glad you are here.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hello {child}! Good to see you again. We are here: {place}.' },
      { by: 1, to: 'child', text: 'What shall we talk about today?' },
    ],
    remembered: { by: 0, to: 'child', text: 'Hello {child}! Last time we met here: {last}. Now we are here: {place}.' },
    episode: '{child} was here ({place}) and wrote {lines} messages. Prepared note: no model summarised this visit.',
    parentTopic: 'Demo mode without a model',
    signpost: { by: 1, to: 'child', text: 'Look, a signpost! Tap it and choose a place and friends.' },
    arrived: [
      { by: 0, to: 'child', text: 'Here we are, {child}! This is: {place}.' },
      { by: 1, to: 'other', text: 'I like it here, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Hello {child}! I am {b}, and I am new in the room.' },
    decorated: [
      { by: 0, to: 'child', text: 'Oh, look at that, {child}! That is new here.' },
      { by: 1, to: 'other', text: 'It looks lovely, {a}.' },
    ],
    worn: [
      { by: 0, to: 'child', text: 'Oh! Is that for me? Thank you, {child}!' },
      { by: 1, to: 'other', text: 'It suits you, {a}.' },
    ],
    wrote: [
      [
        { by: 0, to: 'child', text: 'Thank you, {child}! I only know a few prepared sentences so far.' },
        { by: 1, to: 'other', text: 'Me too, {a}. But I like it here.' },
      ],
      [
        { by: 0, to: 'child', text: 'That sounds interesting. Tell us more!' },
        { by: 1, to: 'child', text: 'Yes, please! What happened next?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, did you read that too?' },
        { by: 1, to: 'child', text: 'I did! What do you like best about it, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'I read every word, {child}. What else is on your mind?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, what is your favourite colour?' },
        { by: 1, to: 'child', text: 'Blue, like the sky. And yours, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'It is so quiet. Shall we count to three, {b}?' },
        { by: 1, to: 'other', text: 'Good idea. One, two, three ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, a {emoji}! Thank you, {child}.' }],
    winding: { by: 1, to: 'child', text: 'I am getting sleepy, {child}. See you next time!' },
    quest: {
      taken: "Lovely, {child}! Then let's begin.",
      next: 'Good! And what comes next?',
      done: 'Done! That was fun, {child}.',
      wordsDone: 'Exactly right, {child}! It worked!',
      wordsOpen: 'It works all the same. Hooray, {child}!',
      wordsAgain: 'Nearly! Have one more go.',
      right: 'Right, {child}!',
      again: 'Not quite. Guess once more!',
      told: 'That was a tricky one. It was: {answer}.',
      roundsDone: 'That was the last one. Well played, {child}!',
      answer: 'I am back, {child}! I read your letter on the way. Thank you!',
    },
  },
};
