"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { LocalizedText, SupportedLocale } from "@tan-party/contracts";
import en from "../../messages/en.json";
import th from "../../messages/th.json";

export type Messages = typeof th;
const MESSAGES: Record<SupportedLocale, Messages> = { th, en };
const STORAGE_KEY = "tan-party-locale";

interface I18n {
  locale: SupportedLocale;
  toggleLocale: () => void;
  t: Messages;
  loc: (text: LocalizedText) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<SupportedLocale>("th");

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === "en") setLocale("en");
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const toggleLocale = () => {
    const next = locale === "th" ? "en" : "th";
    localStorage.setItem(STORAGE_KEY, next);
    setLocale(next);
  };

  return (
    <I18nContext.Provider
      value={{ locale, toggleLocale, t: MESSAGES[locale], loc: (text) => text[locale] }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}

/** fill("{n} guests", { n: 3 }) */
export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
