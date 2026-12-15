import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Interface texts. English is the source language; the remaining six languages follow with the
 * language phase. Keys are flat on purpose: translators get one list, and a missing key is a type error.
 */
const en = {
  'app.name': 'Plauderkiste',
  'app.loading': 'One moment…',
  'app.language': 'Language',
  'app.back': 'Back',
  'app.cancel': 'Cancel',
  'app.save': 'Save',
  'app.remove': 'Remove',
  'app.confirmRemove': 'Yes, remove',
  'app.keep': 'No, keep',
  'app.you': 'you',
  'app.never': 'never',

  'setup.title': 'Set up your Plauderkiste',
  'setup.intro':
    'This creates the first parent account. You sign in with a passkey: your device confirms it is you with fingerprint, face or PIN. There is no password.',
  'setup.recoveryIntro':
    'Enter a setup code to create a new parent account. Run "plauderkiste setup-code" in the container to get one; it is valid for 15 minutes.',
  'setup.code': 'Setup code',
  'setup.codeHint': 'You find it in the log of the container, for example with "docker compose logs".',
  'setup.name': 'Your name',
  'setup.nameHint': 'Shown to other parents and in your passkey manager.',
  'setup.submit': 'Create passkey',

  'landing.title': 'This device is not paired yet',
  'landing.intro':
    'A parent unlocks it for the children, either in the parent area or with a pairing code from another device.',
  'landing.code': 'Pairing code',
  'landing.redeem': 'Pair this device',
  'landing.parents': 'Parent area',

  'gate.title': 'Parent area',
  'gate.intro': 'The parent area opens with your passkey, every time.',
  'gate.submit': 'Continue with passkey',
  'gate.lost': 'Lost every passkey?',

  'invite.parentTitle': 'Join as a parent',
  'invite.parentIntro':
    'You were invited to this Plauderkiste. Create a passkey on this device to get your own parent account.',
  'invite.passkeyTitle': 'Add a passkey',
  'invite.passkeyIntro': 'Create a passkey on this device for your existing parent account.',

  'profiles.title': 'Who is chatting today?',
  'profiles.empty': 'No profile is unlocked on this device any more. A parent can pair it again.',
  'profiles.parents': 'Parents',

  'room.leave': 'Go out',
  'room.say': 'Your message',
  'room.placeholder': 'Write something …',
  'room.placeholderTo': 'Write to {name} …',
  'room.send': 'Send',
  'room.to': 'To {name}',
  'room.toClear': 'To {name}. Press to write to everyone again.',
  'room.pick': 'Write to {name} ({role})',
  'room.you': 'You',
  'room.history': 'History',
  'room.historyClose': 'Close the history',
  'room.historyEmpty': 'Nothing has been said yet.',
  'room.today': 'Today',
  'room.yesterday': 'Yesterday',
  'room.resting': 'Your friends need a short break. Try again in a moment.',
  'room.reconnecting': 'One moment …',
  'room.moved': 'You are playing on another device now.',
  'room.playHere': 'Play here',
  'room.asleep': 'It was quiet for a long time. Your friends are having a nap.',
  'room.wake': 'Wake them up',
  'room.slow': 'Not so fast! Wait a moment.',
  'room.failed': 'That did not arrive. Try again.',
  'stars.count': 'Your stars: {count}',
  'stars.earned.1': 'A star for you!',
  'stars.earned.2': 'Two stars for you!',
  'stars.earned.3': 'Three stars for you!',
  'help.title': 'You are not alone with this.',
  'help.trusted': 'Talk to a grown-up you trust.',
  'help.call': 'You can also call here:',
  'help.fold': 'Put the card away',
  'help.open': 'Show the help card',
  'board.open': 'Signpost: choose a place and friends',
  'board.where': 'Where do we play?',
  'board.who': 'Who comes along?',
  'board.here': 'You are here',
  'board.price': '{price} stars',
  'board.seat': '{name} ({role}): take a seat',
  'board.unseat': '{name}: get up again',
  'board.emptyChair': 'Empty chair',
  'board.few': 'Seat at least three friends.',
  'board.full': 'All seven chairs are taken.',
  'board.go': 'Off we go!',
  'board.close': 'Close without changing anything',
  'board.changed': 'Something has changed here. Look again and choose.',
  'board.failed': 'That did not work. Try again.',
  'shop.open': 'Star shop and album. Your stars: {count}',
  'shop.title': 'Star shop',
  'shop.close': 'Close the star shop',
  'shop.room': 'For the room',
  'shop.friends': 'For your friends',
  'shop.album': 'Your album',
  'shop.pick': 'Pick something you like.',
  'shop.costs.one': 'costs one star',
  'shop.costs.many': 'costs {price} stars',
  'shop.yours': 'yours',
  'shop.take': 'I will take it',
  'shop.tooFew': 'Your stars are not enough for this yet.',
  'shop.inRoom': 'It is out in the room.',
  'shop.stowed': 'It is put away.',
  'shop.putOut': 'Put it in the room',
  'shop.putAway': 'Put it away',
  'shop.whoWears': 'Who gets to wear it?',
  'shop.wear': '{name} puts it on',
  'shop.takeOff': '{name} takes it off',
  'shop.inAlbum': 'It is in your album.',
  'shop.changed': 'That is not possible right now. Look again.',
  'shop.failed': 'That did not work. Try again.',
  'emoji.like': 'Thumbs up',
  'emoji.love': 'Heart',
  'emoji.laugh': 'Laughing',
  'emoji.wow': 'Amazed',
  'emoji.sad': 'Sad',

  'parent.title': 'Parent area',
  'parent.leave': 'Leave parent area',

  'children.title': 'Children',
  'children.intro':
    'Each child gets a profile of its own. A profile holds a nickname and a picture, never a real name, birthday or photo.',
  'children.none': 'No child profile yet.',
  'children.add': 'Add a child',
  'children.edit': 'Edit',
  'children.nickname': 'Nickname',
  'children.nicknameHint': 'What the characters call the child. Please no full name.',
  'children.address': 'The characters talk about the child as',
  'children.address.feminine': 'she',
  'children.address.masculine': 'he',
  'children.address.neutral': 'neutral',
  'children.avatar': 'Picture',
  'avatar.star': 'Star',
  'avatar.rocket': 'Rocket',
  'avatar.sun': 'Sun',
  'avatar.moon': 'Moon',
  'avatar.leaf': 'Leaf',
  'avatar.fish': 'Fish',
  'avatar.kite': 'Kite',
  'avatar.cloud': 'Cloud',
  'children.language': 'Language in the room',
  'children.readingLevel': 'Reading',
  'children.readingLevel.1': 'just starting',
  'children.readingLevel.2': 'simple sentences',
  'children.readingLevel.3': 'fluent',
  'children.removeQuestion': 'Remove {name} for good? Everything that belongs to the profile is deleted.',
  'children.room': 'In the room: {cast}. Place: {place}.',
  'children.characters': 'Characters',
  'children.resetMemory': 'Reset memory',
  'children.resetMemoryQuestion':
    'Reset what the characters remember about {name}? They will know nothing of earlier visits any more. The history in the room stays. This cannot be undone.',
  'children.resetMemoryConfirm': 'Yes, reset',
  'children.resetMemoryDone': 'The characters no longer remember earlier visits of {name}.',
  'children.games': 'Small games',
  'children.gamesOff': 'Small games switched off: {kinds}.',
  'children.gamesNone': 'No small games: the room is conversation only.',
  'games.title': 'Small games for {name}',
  'games.intro':
    'Now and then a character suggests a small game: telling about the day, inventing a story, a riddle, a spell to type. Your child can always say no or simply go on talking. A finished game earns one to three stars. Untick a kind, and the characters stop suggesting it. With all six unticked, the room is conversation only.',
  'games.running': 'A game of a kind you untick that is under way ends quietly.',
  'games.kind.telling': 'Telling',
  'games.kind.telling.hint': 'About the school day, the weekend, a dream, an animal.',
  'games.kind.inventing': 'Inventing',
  'games.kind.inventing.hint': 'A story told in turns, a made-up creature, a "what if", a name for something new.',
  'games.kind.explaining': 'Explaining',
  'games.kind.explaining.hint': 'Your child explains something to a character: a thing, the rules of a game, a hobby.',
  'games.kind.word-games': 'Word and typing games',
  'games.kind.word-games.hint':
    'Riddles, rhymes, word chains, counting questions, and a magic spell or a tongue twister to type letter by letter.',
  'games.kind.together': 'Together',
  'games.kind.together.hint': 'Settling a small dispute between characters, kind words, three good things of the day.',
  'games.kind.planning': 'Planning and to be continued',
  'games.kind.planning.hint':
    'Planning a party, a letter in a bottle that is answered at a later visit, a story that goes on over several days.',
  'exclusions.title': 'Characters for {name}',
  'exclusions.intro':
    'Your child puts the room together: it picks the place and three to seven of these characters. Untick a character, and your child cannot choose it. You need not give a reason. At least three stay allowed.',
  'exclusions.leaving':
    'A character that is in the room when you exclude it has left before the next scene. For your child it is away travelling.',
  'exclusions.allowed': '{count} of {total} allowed',
  'exclusions.inRoom': 'in the room now',

  'helpline.title': 'Child helpline',
  'helpline.intro':
    'When a child writes about something serious, the room shows a calm card: it says to talk to a trusted grown-up and names a helpline for children. The characters point to the card and never say a number themselves. Choose your country so that the card shows the right number.',
  'helpline.country': 'Country',
  'helpline.none': 'No country chosen',
  'helpline.noneHint': 'Without a country the card only points to trusted grown-ups.',
  'helpline.entry': 'The card shows: {name}, {number}. Checked against the source on {date}.',
  'helpline.missing': 'Your country is not in the list? Then there is no checked entry for it yet.',

  'devices.title': 'Devices',
  'devices.intro':
    'A paired device shows only the child view and only the profiles you unlock for it. The parent area still asks for your passkey there.',
  'devices.none': 'No device is paired yet.',
  'devices.thisDevice': 'this device',
  'devices.lastUsed': 'last used {date}',
  'devices.unpair': 'Unpair',
  'devices.unpairQuestion': 'Unpair "{name}"? The children can no longer open the room there.',
  'devices.needChild': 'Create a child profile first.',
  'devices.label': 'Name of the device',
  'devices.labelDefault': 'Laptop',
  'devices.profiles': 'Profiles on the device',
  'devices.pairThis': 'Pair this device',
  'devices.pairOther': 'Pair another device',
  'devices.paired': 'This device is paired.',
  'devices.openChildView': 'Open the child view',
  'devices.codeTitle': 'Pairing code',
  'devices.codeHint':
    'Open Plauderkiste on the other device and enter this code, or scan the picture. Valid for 15 minutes, once.',

  'parents.title': 'Parents and passkeys',
  'parents.intro': 'All parents have the same rights. Each signs in with passkeys of their own.',
  'parents.passkeyCount': '{count} passkeys',
  'parents.passkeyCountOne': '1 passkey',
  'parents.removeQuestion': 'Remove the account of {name}? Their passkeys stop working at once.',
  'parents.removePasskeyQuestion': 'Remove this passkey? The device that holds it can no longer sign in with it.',
  'parents.invite': 'Invite another parent',
  'parents.inviteTitle': 'Invitation for another parent',
  'parents.addPasskey': 'Add a passkey on another device',
  'parents.addPasskeyTitle': 'Link for another device of yours',
  'parents.linkHint': 'Open this link on the other device or scan the picture. Valid for 15 minutes, once.',
  'parents.yourPasskeys': 'Your passkeys',
  'parents.passkeyCreated': 'created {date}',
  'parents.passkeyUsed': 'last used {date}',
  'parents.copy': 'Copy link',
  'parents.copied': 'Copied',

  'model.title': 'Language model',
  'model.intro':
    'A language model plays the characters. The server sends the conversation to the provider you choose and to nobody else. The browser never sees a key.',
  'model.demo': 'No model is chosen: the room runs in demo mode with prepared answers, and nothing leaves this server.',
  'model.current': 'In use: {provider}, model {model}',
  'model.toDemo': 'Back to demo mode',
  'model.providers': 'Providers',
  'model.provider.anthropic': 'Anthropic (Claude)',
  'model.provider.openai': 'OpenAI',
  'model.provider.google': 'Google (Gemini)',
  'model.provider.ollama': 'Ollama (local, on your own hardware)',
  'model.provider.fake': 'Demo mode',
  'model.keyFromEnvironment': 'The key comes from an environment variable of the container.',
  'model.keyStored': 'A key is stored, encrypted.',
  'model.keyMissing': 'No key yet.',
  'model.address': 'Address: {url}',
  'model.addressMissing': 'No address yet.',
  'model.setKey': 'Enter key',
  'model.replaceKey': 'Replace key',
  'model.removeKey': 'Remove key',
  'model.removeKeyQuestion': 'Remove the stored key for {provider}?',
  'model.key': 'API key',
  'model.keyHint': 'It is stored encrypted on this server and never shown again.',
  'model.setAddress': 'Enter address',
  'model.changeAddress': 'Change address',
  'model.removeAddress': 'Remove address',
  'model.removeAddressQuestion': 'Remove the address of the Ollama server?',
  'model.addressLabel': 'Address of the Ollama server',
  'model.addressHint': 'For example http://ollama:11434. The Plauderkiste server must be able to reach it.',
  'model.choose': 'Choose a model',
  'model.model': 'Model',
  'model.modelHint': 'The list comes live from the provider. Saving runs one short test call.',
  'model.recommended': '{name} (recommended: small and fast)',
  'model.loading': 'Loading the models …',
  'model.none': 'The provider offers no suitable model.',
  'model.use': 'Use this model',
  'model.testing': 'Testing …',
  'model.test.ok': 'Saved. The test call worked and took {seconds} seconds.',
  'model.test.format':
    'Saved, but the model did not answer in the scene format. The characters then fall back to prepared lines. Another model may do better.',
  'model.test.credentials': 'Saved, but the provider rejected the key during the test call.',
  'model.test.unreachable': 'Saved, but the provider could not be reached during the test call.',
  'model.test.other': 'Saved, but the test call failed. Try again in a moment.',
  'model.terms.anthropic':
    'Anthropic permits services for minors with safeguards and requires, among other things, that users are told they talk to an AI. The characters say so when asked.',
  'model.terms.openai':
    'OpenAI permits services for minors with safeguards and requires zero data retention for data of children under 13, which has to be arranged with OpenAI.',
  'model.terms.google':
    'The Gemini API terms prohibit services that are directed at, or likely to be accessed by, anyone under 18. Plauderkiste is made for children.',
  'model.terms.note': 'As of December 2026, without warranty, not legal advice.',
  'model.terms.link': 'Read the terms of the provider',
  'model.failing': 'On {date} the model failed several times in a row, and the characters took a break.',
  'model.failing.credentials': 'Reason: the provider rejected the key.',
  'model.failing.unreachable': 'Reason: the provider could not be reached.',
  'model.failing.format': 'Reason: the answers did not have the scene format.',
  'model.failing.other': 'Reason: the provider answered with errors.',
  'model.dismiss': 'Got it',

  'error.generic': 'That did not work. Please try again.',
  'error.network': 'The server does not answer. Check the connection and try again.',
  'error.invalid_code': 'This code is not valid or has expired.',
  'error.invalid_input': 'Something is missing or too long.',
  'error.flow_expired': 'That took too long. Please start again.',
  'error.verification_failed': 'This passkey could not be verified here.',
  'error.rate_limited': 'Too many attempts. Wait a minute and try again.',
  'error.limit_reached': 'The maximum number of child profiles is reached.',
  'error.last_passkey': 'This is your only passkey. Add another one first.',
  'error.passkey_cancelled': 'The passkey request was cancelled or timed out.',
  'error.passkey_exists': 'This device already holds a passkey for this account.',
  'error.provider_credentials': 'The provider rejected the key. Check that it is complete and still valid.',
  'error.provider_unreachable': 'The provider cannot be reached from the server. Check the address and the network.',
  'error.provider_error': 'The provider answered with an error. Try again in a moment.',
  'error.provider_not_ready': 'This provider has no key or address yet.',
  'error.too_few_characters': 'At least three characters must stay allowed.',
  'error.passkey_unsupported':
    'This browser cannot use passkeys here. It needs a current browser and an https address.',
} as const;

export type TextKey = keyof typeof en;

const de: Record<TextKey, string> = {
  'app.name': 'Plauderkiste',
  'app.loading': 'Einen Moment…',
  'app.language': 'Sprache',
  'app.back': 'Zurück',
  'app.cancel': 'Abbrechen',
  'app.save': 'Speichern',
  'app.remove': 'Entfernen',
  'app.confirmRemove': 'Ja, entfernen',
  'app.keep': 'Nein, behalten',
  'app.you': 'du',
  'app.never': 'nie',

  'setup.title': 'Plauderkiste einrichten',
  'setup.intro':
    'Hier entsteht das erste Elternkonto. Die Anmeldung läuft über einen Passkey: Dein Gerät bestätigt per Fingerabdruck, Gesicht oder PIN, dass du es bist. Ein Passwort gibt es nicht.',
  'setup.recoveryIntro':
    'Mit einem Einrichtungscode legst du ein neues Elternkonto an. Den Code liefert "plauderkiste setup-code" im Container; er gilt 15 Minuten.',
  'setup.code': 'Einrichtungscode',
  'setup.codeHint': 'Er steht im Log des Containers, zum Beispiel über "docker compose logs".',
  'setup.name': 'Dein Name',
  'setup.nameHint': 'Sehen andere Eltern und dein Passkey-Manager.',
  'setup.submit': 'Passkey erstellen',

  'landing.title': 'Dieses Gerät ist noch nicht gekoppelt',
  'landing.intro':
    'Ein Elternteil schaltet es für die Kinder frei, im Elternbereich oder mit einem Kopplungscode von einem anderen Gerät.',
  'landing.code': 'Kopplungscode',
  'landing.redeem': 'Dieses Gerät koppeln',
  'landing.parents': 'Elternbereich',

  'gate.title': 'Elternbereich',
  'gate.intro': 'Der Elternbereich öffnet sich mit deinem Passkey, jedes Mal.',
  'gate.submit': 'Weiter mit Passkey',
  'gate.lost': 'Alle Passkeys verloren?',

  'invite.parentTitle': 'Als Elternteil beitreten',
  'invite.parentIntro':
    'Du wurdest in diese Plauderkiste eingeladen. Erstelle auf diesem Gerät einen Passkey für dein eigenes Elternkonto.',
  'invite.passkeyTitle': 'Passkey hinzufügen',
  'invite.passkeyIntro': 'Erstelle auf diesem Gerät einen Passkey für dein bestehendes Elternkonto.',

  'profiles.title': 'Wer plaudert heute?',
  'profiles.empty': 'Auf diesem Gerät ist kein Profil mehr freigeschaltet. Ein Elternteil kann es neu koppeln.',
  'profiles.parents': 'Eltern',

  'room.leave': 'Rausgehen',
  'room.say': 'Deine Nachricht',
  'room.placeholder': 'Schreib etwas …',
  'room.placeholderTo': 'Schreib an {name} …',
  'room.send': 'Senden',
  'room.to': 'An {name}',
  'room.toClear': 'An {name}. Drücke hier, um wieder an alle zu schreiben.',
  'room.pick': 'An {name} schreiben ({role})',
  'room.you': 'Du',
  'room.history': 'Verlauf',
  'room.historyClose': 'Verlauf schließen',
  'room.historyEmpty': 'Noch hat niemand etwas gesagt.',
  'room.today': 'Heute',
  'room.yesterday': 'Gestern',
  'room.resting': 'Deine Freunde brauchen eine kurze Pause. Versuch es gleich noch einmal.',
  'room.reconnecting': 'Einen Moment …',
  'room.moved': 'Du spielst jetzt auf einem anderen Gerät.',
  'room.playHere': 'Hier spielen',
  'room.asleep': 'Es war lange still. Deine Freunde machen ein Nickerchen.',
  'room.wake': 'Aufwecken',
  'room.slow': 'Nicht so schnell! Warte kurz.',
  'room.failed': 'Das kam nicht an. Versuch es noch einmal.',
  'stars.count': 'Deine Sterne: {count}',
  'stars.earned.1': 'Ein Stern für dich!',
  'stars.earned.2': 'Zwei Sterne für dich!',
  'stars.earned.3': 'Drei Sterne für dich!',
  'help.title': 'Damit bist du nicht allein.',
  'help.trusted': 'Sprich mit einem Erwachsenen, dem du vertraust.',
  'help.call': 'Hier kannst du auch anrufen:',
  'help.fold': 'Karte weglegen',
  'help.open': 'Hilfekarte zeigen',
  'board.open': 'Wegweiser: Ort und Freunde aussuchen',
  'board.where': 'Wo spielen wir?',
  'board.who': 'Wer kommt mit?',
  'board.here': 'Hier seid ihr',
  'board.price': '{price} Sterne',
  'board.seat': '{name} ({role}): hinsetzen',
  'board.unseat': '{name}: wieder aufstehen',
  'board.emptyChair': 'Freier Stuhl',
  'board.few': 'Setz mindestens drei Freunde auf die Stühle.',
  'board.full': 'Alle sieben Stühle sind besetzt.',
  'board.go': 'Los geht’s!',
  'board.close': 'Schließen, ohne etwas zu ändern',
  'board.changed': 'Hier hat sich etwas geändert. Schau noch einmal und such aus.',
  'board.failed': 'Das hat nicht geklappt. Versuch es noch einmal.',
  'shop.open': 'Sternenladen und Album. Deine Sterne: {count}',
  'shop.title': 'Sternenladen',
  'shop.close': 'Sternenladen schließen',
  'shop.room': 'Fürs Zimmer',
  'shop.friends': 'Für deine Freunde',
  'shop.album': 'Dein Album',
  'shop.pick': 'Such dir etwas aus, das dir gefällt.',
  'shop.costs.one': 'kostet einen Stern',
  'shop.costs.many': 'kostet {price} Sterne',
  'shop.yours': 'gehört dir',
  'shop.take': 'Das nehme ich',
  'shop.tooFew': 'Dafür reichen deine Sterne noch nicht.',
  'shop.inRoom': 'Das ist jetzt im Zimmer.',
  'shop.stowed': 'Das ist weggeräumt.',
  'shop.putOut': 'Ins Zimmer damit',
  'shop.putAway': 'Wegräumen',
  'shop.whoWears': 'Wer soll das tragen?',
  'shop.wear': '{name} zieht es an',
  'shop.takeOff': '{name} legt es wieder ab',
  'shop.inAlbum': 'Das klebt in deinem Album.',
  'shop.changed': 'Das geht gerade nicht. Schau noch einmal.',
  'shop.failed': 'Das hat nicht geklappt. Versuch es noch einmal.',
  'emoji.like': 'Daumen hoch',
  'emoji.love': 'Herz',
  'emoji.laugh': 'Lachen',
  'emoji.wow': 'Staunen',
  'emoji.sad': 'Traurig',

  'parent.title': 'Elternbereich',
  'parent.leave': 'Elternbereich verlassen',

  'children.title': 'Kinder',
  'children.intro':
    'Jedes Kind bekommt ein eigenes Profil. Darin stehen ein Spitzname und ein Bild, nie Klarname, Geburtstag oder Foto.',
  'children.none': 'Noch kein Kinderprofil.',
  'children.add': 'Kind hinzufügen',
  'children.edit': 'Bearbeiten',
  'children.nickname': 'Spitzname',
  'children.nicknameHint': 'So nennen die Figuren das Kind. Bitte keinen vollen Namen.',
  'children.address': 'Die Figuren sprechen über das Kind als',
  'children.address.feminine': 'sie',
  'children.address.masculine': 'er',
  'children.address.neutral': 'neutral',
  'children.avatar': 'Bild',
  'avatar.star': 'Stern',
  'avatar.rocket': 'Rakete',
  'avatar.sun': 'Sonne',
  'avatar.moon': 'Mond',
  'avatar.leaf': 'Blatt',
  'avatar.fish': 'Fisch',
  'avatar.kite': 'Drachen',
  'avatar.cloud': 'Wolke',
  'children.language': 'Sprache im Zimmer',
  'children.readingLevel': 'Lesen',
  'children.readingLevel.1': 'fängt gerade an',
  'children.readingLevel.2': 'einfache Sätze',
  'children.readingLevel.3': 'flüssig',
  'children.removeQuestion': '{name} endgültig entfernen? Alles, was zum Profil gehört, wird gelöscht.',
  'children.room': 'Im Zimmer: {cast}. Ort: {place}.',
  'children.characters': 'Figuren',
  'children.resetMemory': 'Gedächtnis zurücksetzen',
  'children.resetMemoryQuestion':
    'Zurücksetzen, was die Figuren über {name} wissen? Sie wissen dann nichts mehr von früheren Besuchen. Der Verlauf im Raum bleibt. Das lässt sich nicht rückgängig machen.',
  'children.resetMemoryConfirm': 'Ja, zurücksetzen',
  'children.resetMemoryDone': 'Die Figuren erinnern sich nicht mehr an frühere Besuche von {name}.',
  'children.games': 'Kleine Spiele',
  'children.gamesOff': 'Abgeschaltete kleine Spiele: {kinds}.',
  'children.gamesNone': 'Keine kleinen Spiele: im Zimmer wird nur geplaudert.',
  'games.title': 'Kleine Spiele für {name}',
  'games.intro':
    'Ab und zu schlägt eine Figur ein kleines Spiel vor: vom Tag erzählen, eine Geschichte erfinden, ein Rätsel, ein Zauberspruch zum Abtippen. Dein Kind kann immer Nein sagen oder einfach weiterreden. Ein fertiges Spiel bringt einen bis drei Sterne. Nimm den Haken bei einer Art weg, und die Figuren schlagen sie nicht mehr vor. Ohne einen einzigen Haken wird im Zimmer nur geplaudert.',
  'games.running': 'Läuft gerade ein Spiel einer Art, die du abwählst, endet es still.',
  'games.kind.telling': 'Erzählen',
  'games.kind.telling.hint': 'Vom Schultag, vom Wochenende, von einem Traum, von einem Tier.',
  'games.kind.inventing': 'Erfinden',
  'games.kind.inventing.hint':
    'Eine Geschichte reihum, ein ausgedachtes Wesen, ein „Was wäre, wenn“, ein Name für etwas Neues.',
  'games.kind.explaining': 'Erklären',
  'games.kind.explaining.hint': 'Dein Kind erklärt einer Figur etwas: eine Sache, die Regeln eines Spiels, ein Hobby.',
  'games.kind.word-games': 'Wort- und Tippspiele',
  'games.kind.word-games.hint':
    'Rätsel, Reime, Wortketten, Zählfragen und ein Zauberspruch oder Zungenbrecher, der Buchstabe für Buchstabe abgetippt wird.',
  'games.kind.together': 'Miteinander',
  'games.kind.together.hint':
    'Einen kleinen Streit zwischen Figuren schlichten, nette Worte, drei gute Dinge des Tages.',
  'games.kind.planning': 'Planen und Fortsetzung',
  'games.kind.planning.hint':
    'Eine Party planen, eine Flaschenpost, die bei einem späteren Besuch beantwortet wird, eine Geschichte über mehrere Tage.',
  'exclusions.title': 'Figuren für {name}',
  'exclusions.intro':
    'Dein Kind stellt das Zimmer selbst zusammen: Es sucht den Ort aus und drei bis sieben dieser Figuren. Nimm den Haken bei einer Figur weg, und dein Kind kann sie nicht auswählen. Einen Grund musst du nicht angeben. Mindestens drei bleiben erlaubt.',
  'exclusions.leaving':
    'Ist eine Figur gerade im Zimmer, wenn du sie abwählst, ist sie vor der nächsten Szene gegangen. Für dein Kind ist sie verreist.',
  'exclusions.allowed': '{count} von {total} erlaubt',
  'exclusions.inRoom': 'gerade im Zimmer',

  'helpline.title': 'Hilfetelefon für Kinder',
  'helpline.intro':
    'Schreibt ein Kind von etwas Ernstem, zeigt der Raum eine ruhige Karte: Sie rät, mit einem vertrauten Erwachsenen zu sprechen, und nennt ein Hilfetelefon für Kinder. Die Figuren weisen auf die Karte hin und sagen selbst nie eine Nummer. Wählt euer Land, damit die Karte die richtige Nummer zeigt.',
  'helpline.country': 'Land',
  'helpline.none': 'Kein Land gewählt',
  'helpline.noneHint': 'Ohne Land weist die Karte nur auf vertraute Erwachsene hin.',
  'helpline.entry': 'Die Karte zeigt: {name}, {number}. Zuletzt mit der Quelle abgeglichen am {date}.',
  'helpline.missing': 'Euer Land fehlt in der Liste? Dann gibt es dafür noch keinen geprüften Eintrag.',

  'devices.title': 'Geräte',
  'devices.intro':
    'Ein gekoppeltes Gerät zeigt nur die Kinderansicht und nur die Profile, die du dafür freischaltest. Der Elternbereich verlangt auch dort deinen Passkey.',
  'devices.none': 'Noch kein Gerät gekoppelt.',
  'devices.thisDevice': 'dieses Gerät',
  'devices.lastUsed': 'zuletzt benutzt {date}',
  'devices.unpair': 'Entkoppeln',
  'devices.unpairQuestion': '„{name}“ entkoppeln? Die Kinder können das Zimmer dort nicht mehr öffnen.',
  'devices.needChild': 'Lege zuerst ein Kinderprofil an.',
  'devices.label': 'Name des Geräts',
  'devices.labelDefault': 'Laptop',
  'devices.profiles': 'Profile auf dem Gerät',
  'devices.pairThis': 'Dieses Gerät koppeln',
  'devices.pairOther': 'Anderes Gerät koppeln',
  'devices.paired': 'Dieses Gerät ist gekoppelt.',
  'devices.openChildView': 'Kinderansicht öffnen',
  'devices.codeTitle': 'Kopplungscode',
  'devices.codeHint':
    'Öffne die Plauderkiste auf dem anderen Gerät und gib diesen Code ein, oder scanne das Bild. Gilt 15 Minuten und nur einmal.',

  'parents.title': 'Eltern und Passkeys',
  'parents.intro': 'Alle Eltern haben dieselben Rechte. Jedes Elternteil meldet sich mit eigenen Passkeys an.',
  'parents.passkeyCount': '{count} Passkeys',
  'parents.passkeyCountOne': '1 Passkey',
  'parents.removeQuestion': 'Das Konto von {name} entfernen? Die Passkeys dazu funktionieren sofort nicht mehr.',
  'parents.removePasskeyQuestion':
    'Diesen Passkey entfernen? Das Gerät, auf dem er liegt, kann sich damit nicht mehr anmelden.',
  'parents.invite': 'Weiteres Elternteil einladen',
  'parents.inviteTitle': 'Einladung für ein weiteres Elternteil',
  'parents.addPasskey': 'Passkey auf anderem Gerät hinzufügen',
  'parents.addPasskeyTitle': 'Link für ein weiteres Gerät von dir',
  'parents.linkHint': 'Öffne diesen Link auf dem anderen Gerät oder scanne das Bild. Gilt 15 Minuten und nur einmal.',
  'parents.yourPasskeys': 'Deine Passkeys',
  'parents.passkeyCreated': 'erstellt {date}',
  'parents.passkeyUsed': 'zuletzt benutzt {date}',
  'parents.copy': 'Link kopieren',
  'parents.copied': 'Kopiert',

  'model.title': 'Sprachmodell',
  'model.intro':
    'Ein Sprachmodell spielt die Figuren. Der Server schickt das Gespräch an den Anbieter, den du wählst, und an niemanden sonst. Der Browser sieht nie einen Schlüssel.',
  'model.demo':
    'Es ist kein Modell gewählt: Das Zimmer läuft im Vorführmodus mit vorbereiteten Antworten, und nichts verlässt diesen Server.',
  'model.current': 'In Verwendung: {provider}, Modell {model}',
  'model.toDemo': 'Zurück zum Vorführmodus',
  'model.providers': 'Anbieter',
  'model.provider.anthropic': 'Anthropic (Claude)',
  'model.provider.openai': 'OpenAI',
  'model.provider.google': 'Google (Gemini)',
  'model.provider.ollama': 'Ollama (lokal, auf eigener Hardware)',
  'model.provider.fake': 'Vorführmodus',
  'model.keyFromEnvironment': 'Der Schlüssel kommt aus einer Umgebungsvariable des Containers.',
  'model.keyStored': 'Ein Schlüssel ist gespeichert, verschlüsselt.',
  'model.keyMissing': 'Noch kein Schlüssel.',
  'model.address': 'Adresse: {url}',
  'model.addressMissing': 'Noch keine Adresse.',
  'model.setKey': 'Schlüssel eintragen',
  'model.replaceKey': 'Schlüssel ersetzen',
  'model.removeKey': 'Schlüssel entfernen',
  'model.removeKeyQuestion': 'Den gespeicherten Schlüssel für {provider} entfernen?',
  'model.key': 'API-Schlüssel',
  'model.keyHint': 'Er wird verschlüsselt auf diesem Server gespeichert und nie wieder angezeigt.',
  'model.setAddress': 'Adresse eintragen',
  'model.changeAddress': 'Adresse ändern',
  'model.removeAddress': 'Adresse entfernen',
  'model.removeAddressQuestion': 'Die Adresse des Ollama-Servers entfernen?',
  'model.addressLabel': 'Adresse des Ollama-Servers',
  'model.addressHint': 'Zum Beispiel http://ollama:11434. Der Plauderkiste-Server muss sie erreichen können.',
  'model.choose': 'Modell wählen',
  'model.model': 'Modell',
  'model.modelHint': 'Die Liste kommt live vom Anbieter. Beim Speichern läuft ein kurzer Testaufruf.',
  'model.recommended': '{name} (empfohlen: klein und schnell)',
  'model.loading': 'Lade die Modelle …',
  'model.none': 'Der Anbieter bietet kein passendes Modell an.',
  'model.use': 'Dieses Modell verwenden',
  'model.testing': 'Teste …',
  'model.test.ok': 'Gespeichert. Der Testaufruf hat geklappt und {seconds} Sekunden gedauert.',
  'model.test.format':
    'Gespeichert, aber das Modell hat nicht im Szenenformat geantwortet. Die Figuren weichen dann auf vorbereitete Sätze aus. Ein anderes Modell kann das besser.',
  'model.test.credentials': 'Gespeichert, aber der Anbieter hat den Schlüssel beim Testaufruf abgelehnt.',
  'model.test.unreachable': 'Gespeichert, aber der Anbieter war beim Testaufruf nicht erreichbar.',
  'model.test.other': 'Gespeichert, aber der Testaufruf ist fehlgeschlagen. Versuch es gleich noch einmal.',
  'model.terms.anthropic':
    'Anthropic erlaubt Angebote für Minderjährige mit Schutzmaßnahmen und verlangt unter anderem den Hinweis, dass man mit einer KI spricht. Die Figuren sagen das auf Nachfrage.',
  'model.terms.openai':
    'OpenAI erlaubt Angebote für Minderjährige mit Schutzmaßnahmen und verlangt für Daten von Kindern unter 13 Jahren Zero Data Retention (keine Speicherung beim Anbieter), die mit OpenAI zu vereinbaren ist.',
  'model.terms.google':
    'Die Bedingungen der Gemini API verbieten Dienste, die sich an unter 18-Jährige richten oder wahrscheinlich von ihnen genutzt werden. Die Plauderkiste ist für Kinder gemacht.',
  'model.terms.note': 'Stand Dezember 2026, ohne Gewähr, keine Rechtsberatung.',
  'model.terms.link': 'Bedingungen des Anbieters lesen',
  'model.failing':
    'Am {date} ist das Modell mehrmals hintereinander ausgefallen, und die Figuren haben eine Pause gemacht.',
  'model.failing.credentials': 'Grund: Der Anbieter hat den Schlüssel abgelehnt.',
  'model.failing.unreachable': 'Grund: Der Anbieter war nicht erreichbar.',
  'model.failing.format': 'Grund: Die Antworten hatten nicht das Szenenformat.',
  'model.failing.other': 'Grund: Der Anbieter hat mit Fehlern geantwortet.',
  'model.dismiss': 'Verstanden',

  'error.generic': 'Das hat nicht geklappt. Bitte versuch es noch einmal.',
  'error.network': 'Der Server antwortet nicht. Prüfe die Verbindung und versuch es noch einmal.',
  'error.invalid_code': 'Dieser Code ist ungültig oder abgelaufen.',
  'error.invalid_input': 'Etwas fehlt oder ist zu lang.',
  'error.flow_expired': 'Das hat zu lange gedauert. Bitte fang noch einmal an.',
  'error.verification_failed': 'Dieser Passkey ließ sich hier nicht bestätigen.',
  'error.rate_limited': 'Zu viele Versuche. Warte eine Minute und versuch es dann noch einmal.',
  'error.limit_reached': 'Die Höchstzahl an Kinderprofilen ist erreicht.',
  'error.last_passkey': 'Das ist dein einziger Passkey. Füge zuerst einen weiteren hinzu.',
  'error.passkey_cancelled': 'Die Passkey-Abfrage wurde abgebrochen oder ist abgelaufen.',
  'error.passkey_exists': 'Auf diesem Gerät liegt schon ein Passkey für dieses Konto.',
  'error.provider_credentials':
    'Der Anbieter hat den Schlüssel abgelehnt. Prüfe, ob er vollständig und noch gültig ist.',
  'error.provider_unreachable': 'Der Anbieter ist vom Server aus nicht erreichbar. Prüfe die Adresse und das Netzwerk.',
  'error.provider_error': 'Der Anbieter hat mit einem Fehler geantwortet. Versuch es gleich noch einmal.',
  'error.provider_not_ready': 'Für diesen Anbieter fehlt noch der Schlüssel oder die Adresse.',
  'error.too_few_characters': 'Mindestens drei Figuren müssen erlaubt bleiben.',
  'error.passkey_unsupported':
    'Dieser Browser kann hier keine Passkeys nutzen. Nötig sind ein aktueller Browser und eine https-Adresse.',
};

const TEXTS = { en, de } as const;
export type UiLanguage = keyof typeof TEXTS;
export const UI_LANGUAGES = Object.keys(TEXTS) as UiLanguage[];
export const UI_LANGUAGE_NAMES: Record<UiLanguage, string> = { en: 'English', de: 'Deutsch' };

/** Names of the play languages, each in its own language. */
export const PLAY_LANGUAGE_NAMES = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  ru: 'Русский',
  tr: 'Türkçe',
  it: 'Italiano',
} as const;

export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;

export function translator(language: UiLanguage): Translate {
  return (key, values) => {
    const text: string = TEXTS[language][key];
    return values ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match)) : text;
  };
}

export const isUiLanguage = (value: string | null | undefined): value is UiLanguage => value != null && value in TEXTS;

const STORAGE_KEY = 'plauderkiste.language';

function initialLanguage(): UiLanguage {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isUiLanguage(stored)) return stored;
  } catch {
    // Storage can be blocked; the browser language is a fine fallback.
  }
  const preferred = navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find(isUiLanguage);
  return preferred ?? 'en';
}

type I18n = {
  language: UiLanguage;
  setLanguage: (language: UiLanguage) => void;
  t: Translate;
  formatDate: (time: number) => string;
};

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<UiLanguage>(initialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: UiLanguage) => {
    setLanguageState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered then; the choice still holds for this visit.
    }
  }, []);

  const value = useMemo<I18n>(() => {
    const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
    return { language, setLanguage, t: translator(language), formatDate: (time) => dates.format(time) };
  }, [language, setLanguage]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n needs an I18nProvider above it.');
  return value;
}
