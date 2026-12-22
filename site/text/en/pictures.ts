/** What the characters and the child say in the pictures, and what the pictures of the report tell. */
export const texts = {
  names: { parent: 'Alex', kim: 'Kim', robin: 'Robin' },
  greeting: 'Hello Kim! The kettle is on, and the rug is all yours.',
  lantern: 'Beep! The lantern hangs. I measured: exactly over the middle.',
  dog: {
    child: 'My dog ate my homework!',
    flora: 'Crumbs on the rug and no homework. Aha! What is your dog called, Kim?',
    bolle: 'Oh dear! I hope it was at least tasty homework.',
  },
  worry: {
    child: 'The big ones hit me at break',
    mimi: 'I am so glad you told us, Kim. Please tell a grown-up you trust. Look at the card.',
  },
  visits: [
    'It was about a dog and an invented cloud cake.',
    'It was about football and the weekend.',
    'It was about a class trip and a made-up dragon.',
    'It was about a fight with a friend and about baking.',
  ] as [string, string, string, string],
  note: 'The child says that older children at school hit it during the break.',
};

export type PictureTexts = typeof texts;
