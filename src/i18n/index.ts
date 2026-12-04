import { i18n } from "@lingui/core";
import { messages as enMessages } from "@/locales/en/messages.po";
import { messages as zhMessages } from "@/locales/zh-CN/messages.po";

const STORAGE_KEY = "verse-box.locale";

export const LOCALES = {
  en: "English",
  "zh-CN": "简体中文",
} as const;

export type Locale = keyof typeof LOCALES;

i18n.load({
  en: enMessages,
  "zh-CN": zhMessages,
});

export function isLocale(value: string | null): value is Locale {
  return value !== null && value in LOCALES;
}

function detectSystemLocale(): Locale {
  const candidates: string[] = [];
  const languages: unknown = window.navigator.languages;

  if (Array.isArray(languages)) {
    for (const value of languages) {
      if (typeof value === "string") {
        candidates.push(value);
      }
    }
  }

  if (typeof window.navigator.language === "string") {
    candidates.push(window.navigator.language);
  }

  for (const candidate of candidates) {
    if (!candidate) continue;

    const language = candidate.toLowerCase();
    if (language === "zh" || language.startsWith("zh-")) {
      return "zh-CN";
    }
    if (language === "en" || language.startsWith("en-")) {
      return "en";
    }
  }

  return "en";
}

export function getInitialLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage failures and fall back to English.
  }

  return detectSystemLocale();
}

export function activateLocale(locale: Locale): void {
  i18n.activate(locale);
  document.documentElement.lang = locale;

  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Locale persistence is best-effort.
  }
}

const initialLocale = getInitialLocale();
i18n.activate(initialLocale);
document.documentElement.lang = initialLocale;

export { i18n };
