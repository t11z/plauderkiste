import { fillText, type Language, PROOFREAD_LANGUAGES } from '@plauderkiste/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TEXTS, type TextKey } from './i18n/index.ts';

export type { TextKey };

export type UiLanguage = keyof typeof TEXTS;
export const UI_LANGUAGES = Object.keys(TEXTS) as UiLanguage[];

/** The languages by their own names. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  ru: 'Русский',
  tr: 'Türkçe',
  it: 'Italiano',
};

export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;

/** A language as a parent reads it in a list: by its own name, with a mark while nobody has proofread its texts. */
export function languageLabel(language: Language, t: Translate): string {
  const name = LANGUAGE_NAMES[language];
  return PROOFREAD_LANGUAGES.includes(language) ? name : t('language.unverified', { name });
}

export function translator(language: UiLanguage): Translate {
  return (key, values) => {
    const text: string = TEXTS[language][key];
    return values ? fillText(text, values, language) : text;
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
