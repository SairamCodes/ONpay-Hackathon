import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslation from '../locales/en/translation.json';
import hiTranslation from '../locales/hi/translation.json';
import teTranslation from '../locales/te/translation.json';

export type SupportedLanguage = 'en' | 'te' | 'hi';

export const LANGUAGE_STORAGE_KEY = 'onpay_language';

export const SUPPORTED_LANGUAGES: Array<{
  code: SupportedLanguage;
  nativeLabel: string;
  speechLocale: string;
}> = [
  { code: 'en', nativeLabel: 'English', speechLocale: 'en-IN' },
  { code: 'te', nativeLabel: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'hi', nativeLabel: 'हिन्दी', speechLocale: 'hi-IN' },
];

export function getSavedLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (raw === 'te' || raw === 'hi' || raw === 'en') return raw;
  return 'en';
}

export function setAppLanguage(lang: SupportedLanguage): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }
  void i18n.changeLanguage(lang);
}

const initialLang = getSavedLanguage();
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enTranslation },
    te: { translation: teTranslation },
    hi: { translation: hiTranslation },
  },
  lng: initialLang,
  fallbackLng: false,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
