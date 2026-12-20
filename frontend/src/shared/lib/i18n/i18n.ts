import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SupportedLanguage, SUPPORTED_LANGUAGES } from './types.ts';
import { en } from './translations/en.ts';
import { ru } from './translations/ru.ts';
import { uz } from './translations/uz.ts';

export const APP_LANG_STORAGE_KEY = 'np_app_lang';
const LEGACY_PERSIST_KEY = 'np_language_preference_v1';

const translations: Record<SupportedLanguage, Record<string, string>> = {
  en,
  ru,
  uz,
};

export type TranslateFn = (
  key: string,
  paramsOrFallback?: Record<string, string | number> | string,
  fallback?: string
) => string;

function isValidLang(val: unknown): val is SupportedLanguage {
  return val === 'ru' || val === 'uz' || val === 'en';
}

function syncDocumentLang(lang: SupportedLanguage) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = lang;
  }
}

function detectInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined') {
    try {
      const urlParams = new URLSearchParams(window.location?.search || '');
      const urlLang = urlParams.get('lang');
      if (isValidLang(urlLang)) {
        localStorage.setItem(APP_LANG_STORAGE_KEY, urlLang);
        syncDocumentLang(urlLang);
        return urlLang;
      }

      const direct = localStorage.getItem(APP_LANG_STORAGE_KEY);
      if (isValidLang(direct)) {
        syncDocumentLang(direct);
        return direct;
      }

      // Check legacy Zustand persist envelope if present
      const legacyRaw = localStorage.getItem(LEGACY_PERSIST_KEY);
      if (legacyRaw) {
        try {
          const parsed = JSON.parse(legacyRaw);
          const legacyLang = parsed?.state?.language;
          if (isValidLang(legacyLang)) {
            localStorage.setItem(APP_LANG_STORAGE_KEY, legacyLang);
            syncDocumentLang(legacyLang);
            return legacyLang;
          }
        } catch {
          // ignore malformed legacy JSON
        }
      }

      const browserLang = (navigator?.language || '').toLowerCase();
      if (browserLang.startsWith('uz')) {
        syncDocumentLang('uz');
        return 'uz';
      }
      if (browserLang.startsWith('en')) {
        syncDocumentLang('en');
        return 'en';
      }
    } catch {
      // fallback to ru
    }
  }
  syncDocumentLang('ru');
  return 'ru';
}

export function createTranslator(lang: SupportedLanguage): TranslateFn {
  const safeLang: SupportedLanguage = isValidLang(lang) ? lang : 'ru';
  const currentDict = translations[safeLang] || translations.ru;

  return (
    key: string,
    paramsOrFallback?: Record<string, string | number> | string,
    explicitFallback?: string
  ): string => {
    const params =
      paramsOrFallback && typeof paramsOrFallback === 'object' ? paramsOrFallback : undefined;
    const fallbackText =
      typeof paramsOrFallback === 'string' ? paramsOrFallback : explicitFallback;

    let text =
      currentDict[key] ??
      translations.ru[key] ??
      translations.en[key] ??
      fallbackText ??
      key;

    if (params) {
      Object.entries(params).forEach(([paramKey, val]) => {
        text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(val));
      });
    }
    return text;
  };
}

interface I18nState {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: TranslateFn;
}

const initialLanguage = detectInitialLanguage();

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      language: initialLanguage,
      t: createTranslator(initialLanguage),

      setLanguage: (lang: SupportedLanguage) => {
        const nextLang: SupportedLanguage = isValidLang(lang) ? lang : 'ru';
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(APP_LANG_STORAGE_KEY, nextLang);
          }
        } catch {
          // ignore storage errors
        }
        syncDocumentLang(nextLang);
        set({
          language: nextLang,
          t: createTranslator(nextLang),
        });
      },
    }),
    {
      name: APP_LANG_STORAGE_KEY,
      version: 2,
      storage: {
        getItem: (name) => {
          if (typeof localStorage === 'undefined') return null;
          try {
            const raw = localStorage.getItem(name);
            if (!raw) return null;
            if (isValidLang(raw)) {
              return { state: { language: raw }, version: 2 };
            }
            const parsed = JSON.parse(raw);
            if (parsed && isValidLang(parsed?.state?.language)) {
              localStorage.setItem(name, parsed.state.language);
              return { state: { language: parsed.state.language }, version: 2 };
            }
          } catch {
            // ignore
          }
          return null;
        },
        setItem: (name, value) => {
          if (typeof localStorage === 'undefined') return;
          try {
            const lang = value?.state?.language;
            if (isValidLang(lang)) {
              localStorage.setItem(name, lang);
            }
          } catch {
            // ignore
          }
        },
        removeItem: (name) => {
          if (typeof localStorage === 'undefined') return;
          try {
            localStorage.removeItem(name);
          } catch {
            // ignore
          }
        },
      },
      partialize: (state) => ({ language: state.language }) as unknown as I18nState,
      onRehydrateStorage: () => (state) => {
        if (state && isValidLang(state.language)) {
          syncDocumentLang(state.language);
          state.t = createTranslator(state.language);
        }
      },
    }
  )
);

// Convenience hook — returns a reactive `t` closure that updates whenever `language` changes!
export function useTranslation() {
  const language = useI18nStore((s) => s.language);
  const setLanguage = useI18nStore((s) => s.setLanguage);
  const translator = useMemo(() => createTranslator(language), [language]);

  return { language, setLanguage, t: translator, languages: SUPPORTED_LANGUAGES };
}

// Standalone translation helper for non-hook contexts
export function t(
  key: string,
  paramsOrFallback?: Record<string, string | number> | string,
  fallback?: string
): string {
  const lang = useI18nStore.getState().language || 'ru';
  return createTranslator(lang)(key, paramsOrFallback, fallback);
}
