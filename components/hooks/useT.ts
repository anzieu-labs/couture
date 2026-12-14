"use client";

import { setCurrentLanguage, type Language, type Messages } from "@/lib/i18n";
import { useSettings } from "./useSettings";

/**
 * The language of the app, as the settings have it (hooks/useSettings.ts) — the same through a
 * render, hydration included (French then, as on the server). Code outside React that writes
 * words (lib/i18n currentLanguage) is told it here, before it is called in the render.
 */
export function useLanguage(): Language {
  const { language } = useSettings();
  setCurrentLanguage(language);
  return language;
}

/** A part of the app's words (lib/i18n `messages`) in the language of the settings. */
export function useT<T>(m: Messages<T>): T {
  return m[useLanguage()];
}
