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
